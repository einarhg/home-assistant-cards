// What a command will change shows at once. Lamps need up to a second or more to say what they do, and until then a button looks as if
// nobody had pressed it. What Home Assistant says next counts again, and so does what it said before when it refuses.

import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { modeAfter } from '../../devices/climate/thermostat.ts';
import type { Call } from '../../devices/facts.ts';
import { lightsAfter } from '../../devices/light/lights.ts';
import { sceneOf } from '../../devices/light/scenes.ts';

/** How long to believe in what was sent, in milliseconds, and how long a scene's button says that it was pressed. */
const BELIEVED = 3000, PRESSED = 1500;
interface Card { readonly isConnected: boolean; redraw(): void }

export class AtOnce {
  private readonly card: Card;
  private pending = new Pending(BELIEVED);
  /** How bright each lamp was when it was turned off here. It will most likely be so again. */
  private readonly levels = new Map<string, unknown>();

  constructor(card: Card) { this.card = card; }

  /** Goes with each command. `request` says whether Home Assistant took it. */
  sent(hass: HassStates | undefined, call: Call, request: PromiseLike<boolean>) {
    const scene = sceneOf(call);
    const changes = [...lightsAfter(hass, call), ...modeAfter(call)].filter(({ id }) => !['unavailable', undefined].includes(stateObj(hass, id)?.state));
    if (!scene && !changes.length) return;
    const { pending, levels } = this;
    if (scene) pending.set(scene, 'pressed', PRESSED);
    for (const { id, state, attributes } of changes) {
      const now = stateObj(hass, id)!, { brightness } = now.attributes ?? {};
      if (state === 'off' && brightness != null) levels.set(id, brightness);
      const before = state === 'on' && brightness == null && levels.has(id) ? { brightness: levels.get(id) } : {};
      pending.expect(hass, id, state, { ...before, ...attributes });
    }
    const mine = [...changes.map(({ id }) => id), ...(scene ? [scene] : [])].map((id) => [id, pending.items[id]] as const);
    const over = () => {
      const left = mine.filter(([id, item]) => pending.items[id] === item); // not what a later command says
      for (const [id] of left) pending.drop(id);
      if (left.length) this.draw();
    };
    this.draw();
    setTimeout(over, scene ? PRESSED : BELIEVED);
    void request.then((took) => { if (!took) over(); });
  }

  private draw() { if (this.card.isConnected) this.card.redraw(); }

  /** The states as they will be in a moment. The same object while nothing is on its way. */
  over<H extends HassStates>(hass: H | undefined) { return this.pending.over(hass); }

  /** This scene or light was tapped a moment ago, and hasn't answered yet. */
  readonly fresh = (id: string) => this.pending.get(id) !== undefined;

  /** Another home, or other options. */
  forget() {
    this.pending = new Pending(BELIEVED);
    this.levels.clear();
  }
}
