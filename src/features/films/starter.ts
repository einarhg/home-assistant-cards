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
/** Whether it can be started from here at all. */
export const canStart = (hass: LibraryHass | undefined, setup: FilmSetup, item: ShelfItem) => !!nextStep(hass, setup, item);

class Starter {
  private id: string | undefined;
  private home: unknown;
  /** What the players said when it was tapped. */
  private before: Record<string, HassState | undefined> = {};
  private run = 0;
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

  /** The TV shows it, or something else. */
  done() {
    if (!this.id) return;
    this.run++;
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
    if (signal?.aborted) return;
    this.release?.();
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
      started = calls ? await this.byScript(hass, setup, calls, live, run) : await this.byPage(hass, setup, item, live, run);
    } catch (error) {
      cancel();
      throw error;
    } finally {
      live.close();
    }
    if (run !== this.run) return undefined;
    if (started) this.timer = setTimeout(cancel, SHOWS);
    else cancel();
    return started;
  }

  private async byScript(hass: StartHass, { script, player }: FilmSetup, calls: readonly Call[], live: LiveStates, run: number) {
    for (const call of calls) if (run !== this.run || !await tryService(hass, ...call)) return false;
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
        const accepted = await tryService(hass, ...call);
        if (starts && (accepted || !again)) {
          started = accepted;
          break;
        }
      }
      await new Promise((go) => { setTimeout(go, LOOK); });
    }
    return started;
  }
}
export const starter = new Starter();
