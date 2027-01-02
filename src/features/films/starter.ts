// Starts something from the shelf on the TV. That may take a while: the TV wakes up and opens the app, and the app starts up. A script of the home
// sees to it where there is one: a wall panel goes dark some seconds after the tap, and the page stops with it. Without one the page does the same
// itself. It goes on when the menu closes, so there is one for the whole page.

import { stateObj, stateOf, tryService } from '../../core/ha.ts';
import type { HassConnection, HassState } from '../../core/ha.ts';
import { LiveStates } from '../../core/live-states.ts';
import type { Call } from '../../devices/facts.ts';
import { filmModule, filmPlayers, scriptStart } from '../../devices/player/film.ts';
import { runs } from '../../devices/player/player.ts';
import type { FilmSetup, LibraryHass, ShelfItem } from '../../devices/player/types.ts';
import { homeStore } from '../../home/store.ts';
import { isSame } from './same-film.ts';

/** How often it looks how far the TV is, when it asks for the same again, and when it gives up. A TV that was off took 26 s, once. */
const LOOK = 500, AGAIN = 3000, PATIENCE = 90_000;
/** So long after the start the film may need to show. On a real TV it took 4 s in its app, and 12 s through Cast. */
const SHOWS = 20_000;
/** The script gives up by itself, a little later than the page does. */
const SCRIPT_ENDS = 130_000;

type StartHass = LibraryHass & { connection?: HassConnection };
/** `starts`: the call is the start itself, and not what comes before it. `again`: it is no failure when it is refused. No call: something takes its time. */
interface Step { call?: Call; starts?: boolean; again?: boolean }

function nextStep(hass: LibraryHass | undefined, setup: FilmSetup, item: ShelfItem): Step | undefined {
  try {
    const module = filmModule(setup), app = module.open?.(hass, setup);
    if (app === 'waits') return {};
    if (app && app !== 'ready') return { call: app };
    const call = module.play?.(hass, setup, item);
    return call && { call, starts: true, again: app === 'ready' };
  } catch { return undefined; } // the home's own module: Home settings says why
}
function isWaking(setup: FilmSetup, why: string) {
  try { return filmModule(setup).isWaking?.(why) === true; } catch { return false; }
}
/** What a player says of what it plays, and not of how far it is. */
const WHAT = ['media_content_id', 'media_title', 'media_series_title', 'media_season', 'media_episode'];
/** Whether it can be started from here at all. */
export const canStart = (hass: LibraryHass | undefined, setup: FilmSetup, item: ShelfItem) => !!nextStep(hass, setup, item);

class Starter {
  private id: string | undefined;
  private home: unknown;
  /** What the players said when it was tapped. */
  private before: Record<string, HassState | undefined> = {};
  private run = 0;
  /** What was sent to the TV and has no answer yet, also once its poster no longer waits, and whether a player shows it already. */
  private sent: { item: ShelfItem; setup: FilmSetup } | undefined;
  private there = false;
  private release: (() => void) | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();

  /** `changed` runs when another one starts, or none any more. Returns what ends that. */
  listen(changed: () => void) {
    this.listeners.add(changed);
    return () => { this.listeners.delete(changed); };
  }

  /** The ID of what was tapped and isn't on the TV yet. */
  starting(hass: StartHass | undefined) { return this.home === hass?.connection ? this.id : undefined; }

  /**
   * What this player says is from before the tap, so it isn't what was started. Home Assistant may say for minutes that a film plays after
   * its TV was turned off.
   */
  isOld(hass: StartHass | undefined, player: string) {
    return this.starting(hass) !== undefined && stateObj(hass, player) === this.before[player];
  }

  /** `home`: the connection to it, which is another one in a home that was opened anew. */
  private begins(id: string | undefined, home = this.home) {
    clearTimeout(this.timer);
    if (id === this.id && home === this.home) return;
    this.id = id;
    this.home = home;
    for (const changed of [...this.listeners]) changed();
  }

  /**
   * A player shows something since the tap. The TV may have what was started before Home Assistant says that it accepted it: then the poster
   * no longer waits, and the start goes on to its end. Anything else takes its place.
   */
  shows(hass: StartHass | undefined, player: string) {
    if (!this.id && !this.sent) return;
    if (!hass || !this.sent || !isSame(hass, this.sent.setup, player, this.sent.item)) return this.done();
    this.there = true;
    this.begins(undefined);
  }

  /** It has ended, or somebody wants something else. */
  done() {
    if (!this.id && !this.release) return;
    this.run++;
    this.sent = undefined;
    this.release?.();
    this.release = undefined;
    this.before = {};
    this.begins(undefined);
  }

  /**
   * Whether Home Assistant has started it, or nothing when something else was tapped meanwhile, or it shows already. `lights`: the script that
   * the home's own script for starting runs then (`scriptStart`).
   */
  async start(hass: StartHass, setup: FilmSetup, item: ShelfItem, lights?: string, signal?: AbortSignal): Promise<boolean | undefined> {
    // A card that still has a connection that is gone starts nothing, and ends nobody else's start.
    if (signal?.aborted || homeStore.isRetired(hass)) return;
    this.release?.();
    this.sent = undefined;
    this.there = false;
    const run = ++this.run, ids = [...filmPlayers(setup), setup.script].filter((id) => !!id) as string[];
    const live = new LiveStates(hass, ids);
    const cancel = () => { if (run === this.run) this.done(); };
    signal?.addEventListener('abort', cancel, { once: true });
    this.release = () => {
      signal?.removeEventListener('abort', cancel);
      live.close();
    };
    let started: boolean;
    try {
      this.before = { ...live.states };
      this.begins(item.media_content_id, hass.connection);
      if (run !== this.run) return;
      const calls = scriptStart(hass, setup, item, lights);
      const another = () => this.playing(setup, live).some((id) => !isSame(live, setup, id, item));
      started = calls ? await this.byScript(hass, setup, calls, live, run) : await this.byPage(hass, setup, item, live, run);
      // No card may have been there to see that somebody chose something else meanwhile.
      if (!calls && started && run === this.run && another()) this.done();
    } catch (error) {
      cancel();
      throw error;
    } finally {
      live.close();
    }
    if (run !== this.run) return undefined;
    this.sent = undefined;
    if (started && !this.there) this.timer = setTimeout(cancel, SHOWS);
    else cancel();
    return started;
  }

  private async byScript(hass: StartHass, { script, player }: FilmSetup, calls: readonly Call[], live: LiveStates, run: number) {
    for (const call of calls) if (run !== this.run || (await tryService(hass, ...call)).is !== 'accepted') return false;
    const until = Date.now() + SCRIPT_ENDS;
    // It says that it runs before Home Assistant answers the call, so one that is off is through.
    for (let n = 0; n * LOOK < SCRIPT_ENDS && Date.now() < until && run === this.run && (!n || stateOf(live, script) === 'on'); n++) {
      await new Promise((go) => { setTimeout(go, LOOK); });
    }
    return runs(stateOf(live, player));
  }

  private async byPage(hass: StartHass, setup: FilmSetup, item: ShelfItem, live: LiveStates, run: number) {
    const until = Date.now() + PATIENCE, told = new Set<string>();
    let started = false, last = '';
    for (let n = 0, next = 0; n * LOOK < PATIENCE && Date.now() < until && run === this.run; n++) {
      const step = nextStep({ ...hass, states: Object.assign(Object.create(hass.states ?? null) as object, live.states) }, setup, item);
      if (!step) break;
      const { call, starts, again } = step;
      const key = JSON.stringify(call) ?? '';
      if (call && (key !== last || n >= next)) {
        // Somebody switched the TV off or to something else meanwhile. That is what they want now.
        if (call[2].entity_id === setup.tv && told.has(key) && key !== last) break;
        told.add(last = key);
        next = n + AGAIN / LOOK;
        if (starts) this.sent = { item, setup };
        const { is, why } = await tryService(hass, ...call);
        if (run !== this.run || is === 'forbidden') break;
        if (starts) {
          started = is === 'accepted' || this.there;
          const wakes = again && is === 'unknown' && isWaking(setup, why);
          // Nobody knows whether it came through. The TV says so in a while, and a second one could start it over.
          if (!started && is === 'unknown' && !wakes) started = await this.appears(setup, item, live, run);
          if (started || !wakes) break;
          this.sent = undefined;
        }
      }
      await new Promise((go) => { setTimeout(go, LOOK); });
    }
    return started;
  }

  /** The players on which something runs that wasn't there before. The TV itself only says which app it shows. */
  private playing(setup: FilmSetup, live: LiveStates) {
    const what = (state: HassState | undefined) => JSON.stringify(WHAT.map((name) => state?.attributes?.[name]));
    const before = { states: this.before };
    return filmPlayers(setup).filter((id): id is string => !!id && id !== setup.tv && runs(stateOf(live, id))
      && !(runs(stateOf(before, id)) && what(before.states[id]) === what(live.states[id])));
  }

  /** Waits for a player to show it. */
  private async appears(setup: FilmSetup, item: ShelfItem, live: LiveStates, run: number) {
    for (let n = 0; n * LOOK < SHOWS && run === this.run; n++) {
      if (this.there || this.playing(setup, live).some((id) => isSame(live, setup, id, item))) return true;
      await new Promise((go) => { setTimeout(go, LOOK); });
    }
    return false;
  }
}
export const starter = new Starter();
