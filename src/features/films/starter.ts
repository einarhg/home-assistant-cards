// Starts something from the shelf on the TV. That may take a while: the TV wakes up and opens the app, and the app finds its server. It goes on
// when the menu closes, so there is one for the whole page.

import { tryService } from '../../core/ha.ts';
import type { HassConnection } from '../../core/ha.ts';
import { LiveStates } from '../../core/live-states.ts';
import type { Call } from '../../devices/facts.ts';
import { filmModule, filmPlayers } from '../../devices/player/film.ts';
import type { FilmSetup, LibraryHass, ShelfItem } from '../../devices/player/types.ts';

/** How often it looks how far the TV is, when it asks for the same again, and when it gives up. A TV that was off took 26 s, once. */
const LOOK = 500, AGAIN = 3000, PATIENCE = 90_000;
/** So long after the start the film may need to show. On a real TV it took 4 s in its app, and 12 s through Cast. */
const SHOWS = 20_000;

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
  private run = 0;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private listeners = new Set<() => void>();

  /** `changed` runs when another one starts, or none any more. Returns what ends that. */
  listen(changed: () => void) {
    this.listeners.add(changed);
    return () => { this.listeners.delete(changed); };
  }

  /** The ID of what was tapped and isn't on the TV yet. */
  starting(hass: StartHass | undefined) { return this.home === hass?.connection ? this.id : undefined; }

  private begins(id: string | undefined) {
    clearTimeout(this.timer);
    if (id === this.id) return;
    this.id = id;
    for (const changed of [...this.listeners]) changed();
  }

  /** The TV shows it, or something else. */
  done() {
    if (!this.id) return;
    this.run++;
    this.begins(undefined);
  }

  /** Whether Home Assistant has started it, or nothing when something else was tapped meanwhile. */
  async start(hass: StartHass, setup: FilmSetup, item: ShelfItem): Promise<boolean | undefined> {
    const run = ++this.run, ids = filmPlayers(setup).filter((id) => !!id) as string[];
    const live = new LiveStates(hass, ids), until = Date.now() + PATIENCE, told = new Set<string>();
    this.home = hass.connection;
    this.begins(item.media_content_id);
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
    live.close();
    if (run !== this.run) return undefined;
    if (started) this.timer = setTimeout(() => this.begins(undefined), SHOWS);
    else this.begins(undefined);
    return started;
  }
}
export const starter = new Starter();
