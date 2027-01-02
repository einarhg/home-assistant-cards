// The floors of the home: their names, their symbols, how they look, and which way is north. And the first floor of a home without a plan.

import { PLAN_DEFAULTS } from '../../../home/settings.ts';
import { decimalNumber } from '../../../core/num.ts';
import { say } from '../../../core/say.ts';
import type { FloorSettings, Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { idFrom } from '../draft.ts';
import type { FormField } from '../form.ts';
import { floorName } from '../fields/words.ts';
import { sorted, sortHandle } from '../sorting.ts';
import { withoutLostDoors } from '../take-out.ts';
import { Mode } from './mode.ts';
import { fitView } from './shapes.ts';

/** Outer corners start here, so that the walls have room to be drawn. */
const CORNER = 40;

/** An empty floor of so many metres, with a wall round it. */
export function newFloor(id: string, name: string, [w, h]: readonly [number, number], unitsPerMetre: number): FloorSettings {
  const [right, bottom] = [CORNER + Math.round(w * unitsPerMetre), CORNER + Math.round(h * unitsPerMetre)];
  const outer = [[[CORNER, CORNER], [right, CORNER], [right, bottom], [CORNER, bottom], [CORNER, CORNER]]] as [number, number][][];
  return fitView({ id, name, view: [0, 0, 1, 1], walls: { outer }, rooms: {} });
}

/** Asks how large the home is, and draws the walls round it. */
export class FirstFloor {
  private readonly defaults = { wide: 10, deep: 8 };
  private wide = '';
  private deep = '';

  input({ name, value }: FormField) {
    if (name !== 'wide' && name !== 'deep') return false;
    this[name] = value;
    return true;
  }
  /** The metres, once both are numbers that a home can have. */
  private get size() {
    const side = (name: 'wide' | 'deep') => this[name].trim() ? decimalNumber(this[name]) ?? 0 : this.defaults[name];
    const wide = side('wide'), deep = side('deep');
    return Math.min(wide, deep) >= 1 && Math.max(wide, deep) <= 100 ? [wide, deep] as const : undefined;
  }
  /** Nothing while the size makes no sense. */
  make(settings: Settings): Settings | undefined {
    const { size } = this, { floors = [], units_per_metre: units = PLAN_DEFAULTS.units_per_metre } = settings.plan ?? {};
    if (!size) return undefined;
    const name = say(floors.length ? 'Upper floor' : 'Ground floor'), id = idFrom(name, new Set(floors.map((floor) => floor.id)), 'floor');
    return { ...settings, plan: { ...settings.plan, floors: [...floors, newFloor(id, name, size, units)] } };
  }
  html(what: string) {
    const side = (name: 'wide' | 'deep', label: string) => html`<label>${label}<span class="unit"><input name=${name} inputmode="decimal" autocomplete="off"
      placeholder=${this.defaults[name]} .value=${this[name]}><span>m</span></span></label>`;
    return html`<div class="room"><div class="two">${side('wide', say('Width'))}${side('deep', say('Depth'))}</div>
      <nav class="btns"><button class="btn go" data-do="new-floor" ?disabled=${!this.size}>${what}</button></nav></div>`;
  }
}

/** The floors as a list to sort. */
const FLOORS = 'plan/floors';

export class FloorMode extends Mode {
  readonly id = 'floor';
  readonly name = 'Floors';
  readonly about = 'Names and look of the floors.';
  private adding = false;
  private readonly first = new FirstFloor();

  override input(field: FormField) { return this.first.input(field); }

  override act({ do: what, at, n: from, to }: DOMStringMap) {
    const { plan, plan: { draft: settings, floor: n } } = this, { floors } = settings.plan!;
    const set = (next: FloorSettings[], floor: number) => {
      plan.change(withoutLostDoors({ ...settings, plan: { ...settings.plan!, floors: next } }));
      plan.floor = floor;
      plan.fields.clear();
    };
    switch (what) {
      case 'add-floor': this.adding = !this.adding; break;
      case 'new-floor': {
        const next = this.first.make(settings);
        if (next) set(next.plan!.floors, floors.length);
        this.adding = false;
        break;
      }
      case 'sort': {
        if (at !== FLOORS) return false;
        // The list has the highest first, as in the house.
        const last = floors.length - 1, next = sorted(floors, last - Number(from), last - Number(to));
        set(next, next.indexOf(floors[n]!));
        break;
      }
      case 'drop-floor': set(floors.filter((_, i) => i !== n), 0); break;
      case 'fit': this.put(fitView(this.floor)); break;
      default: return false;
    }
    return true;
  }

  html() {
    const { draft: settings, fields } = this.plan, { floors } = settings.plan!, rooms = Object.keys(this.floor.rooms).length;
    return html`<p>${say(this.about)}</p><div class="room">${fields.html(this.path)}
        <button class="btn" data-do="fit">${say('Show just as much as the walls need')}</button>
        ${floors.length > 1 ? html`<button class="btn" data-do="drop-floor" ?disabled=${rooms > 0}>${say('Delete this floor')}</button>${
          rooms ? html`<p class="hint">${say('It can go once no room is on it.')}</p>` : ''}` : ''}</div>
      <h3>${say('The whole plan')}</h3><div class="room">${fields.html('plan')}
        ${floors.length > 1 ? html`<p class="hint">${say('The floors, the highest first:')}</p><div class="rows order">${floors.map((_, i) => {
          const at = floors.length - 1 - i, name = floorName(floors[at]!);
          return html`<div data-sorts=${FLOORS}><span>${name}</span>${sortHandle(FLOORS, i, floors.length, name)}</div>`;
        })}</div>` : ''}
        <button class="btn" data-do="add-floor" aria-expanded=${this.adding}>${say('Add a floor')}</button>${this.adding ? this.first.html(say('Draw it'))
          : ''}</div>`;
  }
}
