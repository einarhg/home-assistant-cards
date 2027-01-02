// The floor plan is changed a part at a time: lamps and devices, furniture, rooms, walls, or the floor itself. Each part is a mode, with
// what can be dragged in it and what is asked below the plan. plan-form.ts has the plan that they share.

import type { Word } from '../../../core/languages.ts';
import { say } from '../../../core/say.ts';
import type { Home } from '../../../home/home.ts';
import type { Box, Point } from '../../../home/plan.ts';
import type { FloorSettings, Settings } from '../../../home/settings.ts';
import { html, svg } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { optionHtml } from '../../../ui/option.ts';
import type { Fields } from '../fields/fields.ts';
import type { FormField } from '../form.ts';
import type { SetupHass } from '../inventory.ts';
import type { Handle } from './handle.ts';

/** How furniture is drawn. The floor plan's own feature knows, and the card brings the two together. */
export interface PlanPictures {
  /** Each symbol: how wide and deep it usually is, in metres, and what it looks like then, as the inside of an <svg>. */
  symbols: Readonly<Record<string, { size: readonly [w: number, h: number]; draw(unitsPerMetre: number): string }>>;
}

/** What every mode works on. */
export interface PlanWork {
  readonly hass: SetupHass;
  readonly fields: Fields;
  readonly pictures: PlanPictures | undefined;
  readonly draft: Settings;
  readonly home: Home;
  /** The number of the floor that shows, from the lowest. */
  floor: number;
  readonly unitsPerMetre: number;
  /** The part of the plan that shows now, and how large a mark is on it. */
  readonly shown: Box;
  readonly markSize: number;
  /** Something is being dragged. */
  readonly moving: boolean;
  change(settings: Settings): void;
  /** One step with a button that has an arrow. */
  nudge(handle: Handle, way: Point): void;
}

export abstract class Mode {
  protected readonly plan: PlanWork;
  abstract readonly id: string;
  abstract readonly name: Word;
  /** What to do here, while nothing is picked. */
  abstract readonly about: Word;
  /** What is picked, by the key of its handle. */
  picked = '';

  constructor(plan: PlanWork) {
    this.plan = plan;
  }

  /** The room that what is picked is about, or that is picked itself. */
  get room() { return ''; }
  /** The settings of the floor that shows, and their path. */
  protected get floor() { return this.plan.draft.plan!.floors[this.plan.floor]!; }
  protected get path() { return `plan/floors/${this.plan.floor}`; }
  protected put(floor: FloorSettings) { this.plan.change(withFloor(this.plan.draft, this.plan.floor, floor)); }

  /** Something else is shown: another floor, or other settings. */
  clear() { this.picked = ''; }
  /** Something is about to be dragged. */
  begin(handle: Handle) { this.picked = handle.key; }
  /** Everything that a finger can move now. */
  handles(): readonly Handle[] { return []; }
  /** What is drawn over the plan. `size`: how large a mark is. */
  svg(_size: number): Html | '' { return ''; }
  /** What was picked is still there: something else may have been changed meanwhile. */
  get isPicked() { return this.handles().some(({ key }) => key === this.picked); }

  /** Everything of this kind in a list, for what is too small for a finger or lies below something else. `options`: the key and the name of each. */
  protected listHtml(options: readonly (readonly [key: string, name: string])[], picked = this.picked) {
    const names = options.map(([, name]) => name);
    // Two of a name are told apart by their number, as they are in the list.
    const nameOf = (name: string, i: number) => (names.indexOf(name) === names.lastIndexOf(name) ? name
      : `${name} (${names.slice(0, i + 1).filter((one) => one === name).length})`);
    return options.length ? html`<div class="room"><label>${say('Or pick it from the list')}<select name="pick">${
      optionHtml('', say('Choose one'), !options.some(([key]) => key === picked))}${
      options.map(([key, name], i) => optionHtml(key, nameOf(name, i), key === picked))}</select></label></div>` : '';
  }
  /** What can be picked here, as a list, for a drawing that has all the room. */
  list(): Html | '' { return ''; }
  /** What is asked below the plan. */
  abstract html(size: number): Html;
  act(_data: DOMStringMap): boolean { return false; }
  input(_field: FormField): boolean { return false; }

  /** Buttons with an arrow, for whoever can't drag that exactly. */
  protected nudgeHtml(key: string) {
    const one = (way: string, icon: string, name: string) => html`<button class="btn round" data-do="nudge" data-way=${way} data-key=${key} aria-label=${
      name} title=${name}>${
      haIcon(`mdi:arrow-${icon}`)}</button>`;
    return html`<div class="nudge" role="group" aria-label=${say('Move it a little')}>${one('-1,0', 'left', say('To the left'))}${one('0,-1', 'up',
      say('Up'))}${
      one('0,1', 'down', say('Down'))}${one('1,0', 'right', say('To the right'))}<span>${say('6 cm with each tap')}</span></div>`;
  }
}

/** The settings with another floor in the place of one. */
export const withFloor = (settings: Settings, n: number, floor: FloorSettings): Settings =>
  ({ ...settings, plan: { ...settings.plan!, floors: settings.plan!.floors.map((one, i) => (i === n ? floor : one)) } });
/** A change of one floor, as a handle wants it. */
export const onFloor = (n: number, change: (floor: FloorSettings, to: Point, exact: boolean) => FloorSettings) =>
  (settings: Settings, to: Point, exact: boolean) => withFloor(settings, n, change(settings.plan!.floors[n]!, to, exact));

/** A corner or an end to drag, as a small circle with a wide reach. */
export const gripSvg = ({ key, at: [x, y] }: Pick<Handle, 'key' | 'at'>, size: number, name: string, { on = false, look = '', tap = 'grip' } = {}) => svg`<g
  class="grip ${look}${on ? ' on' : ''}" role="button" tabindex="0" aria-label=${name} aria-pressed=${on} data-do=${tap} data-key=${key} data-handle=${key}>
  <circle class="reach" cx=${x} cy=${y} r=${size * 0.8}></circle><circle cx=${x} cy=${y} r=${size * 0.3}></circle></g>`;
