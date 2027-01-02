// The floor plan to change by hand: whatever is on it can be dragged, and nothing counts until it is saved. What is dragged and asked for is
// up to its modes (mode.ts). Here are the plan itself, how closely it is looked at, and the way back from each step.

import { PLAN_DEFAULTS } from '../../../home/settings.ts';
import { say } from '../../../core/say.ts';
import type { Floor, Home } from '../../../home/home.ts';
import type { Point } from '../../../home/plan.ts';
import type { Settings } from '../../../home/settings.ts';
import { pictureHtml } from '../preview.ts';
import { guard, html, svg } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { floorName } from '../fields/words.ts';
import { draftHome } from '../draft-home.ts';
import { DraftForm } from '../form.ts';
import type { FormField, Keep } from '../form.ts';
import type { SetupHass } from '../inventory.ts';
import { FirstFloor, FloorMode } from './floor-mode.ts';
import { FurnitureMode } from './furniture-mode.ts';
import { PlanDrags } from './handle.ts';
import type { Dragged, Handle } from './handle.ts';
import { markIconsHtml } from './marks.ts';
import type { Mode, PlanPictures, PlanWork } from './mode.ts';
import { RoomsMode } from './rooms-mode.ts';
import { ThingsMode } from './things-mode.ts';
import { WallsMode } from './walls-mode.ts';

/** How closely the plan can be looked at, and how many steps back there are. */
const ZOOMS = [1, 1.5, 2.2, 3.2], STEPS = 60;
/** How high an enlarged drawing is for its width, where it has the place of what can be set. */
const HIGH = 1.1;

export class PlanForm extends DraftForm implements PlanWork, Dragged {
  readonly title = say('Floor plan');
  readonly pictures: PlanPictures | undefined;
  readonly drags = new PlanDrags(this);
  floor = 0;
  /** The settings before each step, the last one at the end. */
  private past: Settings[] = [];
  /** What Undo took back, for Redo. */
  private future: Settings[] = [];
  /** The settings before what is going on now: it is one step, however long somebody drags. */
  private begun: Settings | undefined;
  private zoom = 0;
  private hand = false;
  /** On a phone: the drawing is higher, and of what is below it only the list to pick from is left. */
  private roomy = false;
  private centre: Point | undefined;
  private readonly modes: readonly Mode[];
  private mode: Mode;
  private readonly first = new FirstFloor();
  /** The home of these settings, or as it was before a mistake that is still being typed. */
  private read: { of: Settings; home: Home | undefined } | undefined;

  constructor(source: Settings, hass: SetupHass, pictures?: PlanPictures) {
    super(source, hass);
    this.pictures = pictures;
    this.modes = [ThingsMode, FurnitureMode, RoomsMode, WallsMode, FloorMode].map((Kind) => new Kind(this));
    this.mode = this.modes[0]!;
    // With no room on the plan there is nothing to put a lamp in.
    if (this.draft.plan && !this.draft.plan.floors.some(({ rooms }) => Object.keys(rooms).length)) this.open('rooms');
  }

  get unitsPerMetre() { return this.draft.plan?.units_per_metre ?? PLAN_DEFAULTS.units_per_metre; }
  get shown() { return this.viewOf(this.home.floors[this.floor] ?? this.home.floors[0]!); }
  /** As large on a phone as on a wide screen, seen from the finger, and however closely somebody looks. */
  get markSize() { return Math.max(this.shown.w, this.shown.h) / 24; }
  get moving() { return this.drags.moving; }
  private get homeNow(): Home | undefined {
    if (this.read?.of !== this.draft) this.read = { of: this.draft, home: draftHome(this.draft, { areas: this.hass.areas }) ?? this.read?.home };
    return this.read.home;
  }
  get home() { return this.homeNow!; }

  /** Each change is a step back for Undo, and all of a drag is one. */
  change(settings: Settings) {
    if (settings === this.draft) return;
    this.future = [];
    const before = this.begun ?? this.draft;
    if (this.past.slice(-1)[0] !== before) this.past = [...this.past, before].slice(-STEPS);
    this.draft = settings;
  }

  // What is dragged

  get enlarged() { return this.zoom > 0; }
  handles() { return this.mode.handles(); }
  begin(handle: Handle) {
    this.begun = this.draft;
    this.mode.begin(handle);
  }
  pan([dx, dy]: Point) {
    const [x, y] = this.middleOf(this.home.floors[this.floor]!);
    this.centre = [x - dx, y - dy];
  }
  nudge(handle: Handle, way: Point) { this.drags.nudge(handle, way); }

  /** Another choice may not bring back the settings from before that, and a lamp may have another number. */
  protected override restarted() {
    for (const mode of this.modes) mode.clear();
    this.past = [];
    this.future = [];
    if (!this.draft.plan?.floors[this.floor]) this.floor = 0;
  }
  override startFrom(source: Settings, keep?: Keep) {
    this.begun = undefined;
    return super.startFrom(source, keep);
  }

  get lacks() {
    return this.draft.plan?.floors.some(({ rooms }) => Object.values(rooms).some(({ lamps = [] }) => lamps.some(({ name }) => !name?.trim())))
      ? say('A lamp needs a name.') : '';
  }

  /** Another part of the plan. What was picked there before is still picked, if it is still there. */
  private open(id: string) {
    this.fields.clear();
    this.mode = this.modes.find((mode) => mode.id === id) ?? this.mode;
    if (this.mode.picked && !this.mode.isPicked) this.mode.clear();
  }

  override input(field: FormField) {
    this.begun = undefined;
    if (!this.homeNow?.floors.length) this.first.input(field);
    else if (!this.mode.input(field)) super.input(field);
    else if (field.name === 'pick' && (this.mode.picked || this.mode.room)) {
      const { mode } = this, item = this.handles().find(({ key }) => key === mode.picked || key === `label ${mode.room}`);
      if (item) {
        this.centre = item.at;
        if (typeof window !== 'undefined' && window.innerWidth < 480) this.zoom ||= 1;
      }
    }
  }

  override act(data: DOMStringMap) {
    const { do: what, floor, way = '', key } = data;
    this.begun = undefined;
    switch (what) {
      case 'floor':
        this.floor = Number(floor);
        this.centre = undefined;
        this.mode.clear();
        return this.fields.clear();
      case 'mode': return this.open(data.mode!);
      case 'closer': {
        const { mode } = this, picked = this.handles().find((one) => one.key === mode.picked || one.key === `label ${mode.room}`);
        this.zoom = Math.min(ZOOMS.length - 1, this.zoom + 1);
        // Whoever has picked something looks at that.
        if (picked) this.centre = picked.at;
        return;
      }
      case 'further':
        this.zoom = Math.max(0, this.zoom - 1);
        if (!this.zoom) this.fit();
        return;
      case 'undo': return this.undo();
      case 'redo': return this.undo(true);
      case 'fit': return this.fit();
      case 'pan': this.hand = !this.hand; return;
      case 'roomy':
        this.roomy = !this.roomy;
        // All of the plan is as wide as the screen already: more height only helps whoever looks closer.
        if (this.roomy && !this.zoom) this.act({ do: 'closer' });
        return;
      case 'nudge': {
        const handle = this.handles().find((one) => one.key === key), [x = 0, y = 0] = way.split(',').map(Number);
        return handle && this.nudge(handle, [x, y]);
      }
      default:
    }
    if (!this.homeNow?.floors.length) {
      const made = what === 'new-floor' && this.first.make(this.draft);
      if (!made) return;
      this.change(made);
      return this.open('rooms');
    }
    if (!this.mode.act(data)) super.act(data);
  }

  private undo(redo = false) {
    const last = (redo ? this.future : this.past).pop();
    if (!last) return;
    (redo ? this.past : this.future).push(this.draft);
    this.draft = last;
    if (!last.plan?.floors[this.floor]) this.floor = 0;
    this.mode.clear();
    this.fields.clear();
  }

  // The plan

  private fit() {
    this.zoom = 0;
    this.centre = undefined;
    this.hand = false;
  }

  /** Two-finger scrolling on a trackpad moves the enlarged drawing. At the edge, let the page scroll. */
  private wheel = (event: WheelEvent) => {
    if (!this.enlarged || event.ctrlKey || event.metaKey || this.moving) return;
    const svg = event.currentTarget as SVGSVGElement;
    const floor = this.home.floors[this.floor]!, before = this.middleOf(floor);
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? svg.clientHeight : 1;
    const scale = unit * svg.viewBox.baseVal.width / svg.clientWidth;
    const dx = event.shiftKey && !event.deltaX ? event.deltaY : event.deltaX;
    this.pan([-dx * scale, event.shiftKey ? 0 : -event.deltaY * scale]);
    const after = this.middleOf(floor);
    if (before[0] === after[0] && before[1] === after[1]) return;
    event.preventDefault();
    this.refresh?.();
  };

  private middleOf({ view }: Floor): Point {
    const { x, y, w, h } = view, { w: across, h: down } = this.sizeOf(view), wide = across / 2, high = Math.min(h, down) / 2;
    const [cx, cy] = this.centre ?? [x + w / 2, y + h / 2];
    return [Math.max(x + wide, Math.min(x + w - wide, cx)), Math.max(y + high, Math.min(y + h - high, cy))];
  }
  private sizeOf({ w, h }: Floor['view']) {
    const across = w / ZOOMS[this.zoom]!;
    return { w: across, h: across * (this.roomy && this.enlarged ? Math.max(HIGH, h / w) : h / w) };
  }
  /** The part of the plan that shows now. */
  private viewOf(floor: Floor) {
    const { w, h } = this.sizeOf(floor.view), [cx, cy] = this.middleOf(floor);
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  private drawing(floor: Floor, size: number) {
    const { mode, unitsPerMetre: metre } = this, view = this.viewOf(floor), { x, y, w, h } = view;
    const things = mode instanceof ThingsMode ? mode : undefined, marks = things?.marks.filter((mark) => mark.floor === this.floor) ?? [];
    const rooms = floor.rooms.map((room) => svg`<path class="floor${room.id === mode.room ? ' on' : ''}" d=${
      `M${room.outline.map((at) => at.join(' ')).join('L')}Z`}
        data-do=${mode instanceof RoomsMode ? 'room' : ''} data-key=${room.id}></path>
      ${mode instanceof RoomsMode ? '' : svg`<text x=${room.label[0]} y=${room.label[1]} font-size=${size * 0.72}>${room.name.replace(/\u00ad/g,
        '')}</text>`}`);
    const full = floor.view, { moving } = this;
    const position = `left:${100 * (full.x - x) / w}%;top:${100 * (full.y - y) / h}%;width:${100 * full.w / w}%`;
    // A metre for each square, where somebody measures.
    const grid = !things && svg`<defs><pattern id="metres" width=${metre} height=${metre} patternUnits="userSpaceOnUse"><path class="metre" d=${
      `M${metre} 0H0V${metre}`}></path></pattern></defs>
      <rect x=${floor.view.x} y=${floor.view.y} width=${floor.view.w} height=${floor.view.h} fill="url(#metres)"></rect>`;
    const look = this.hand ? ' closer pan' : this.enlarged ? ' closer' : '';
    return html`<div class="plan-box${look}" style=${`--shape:${(w / h).toFixed(4)}`}>
      <div class="underlay" style=${position}>${guard([floor, moving], () => pictureHtml({ home: this.home, floor, hass: this.hass, moving }))}</div>
      <svg class="plan" @wheel=${this.wheel} viewBox=${[x, y, w, h].join(' ')} role="group" aria-label=${say('Floor plan')}>
      ${grid || ''}${rooms}${mode.svg(size)}</svg>
      ${things ? markIconsHtml(marks, size, view) : ''}</div>`;
  }

  private barHtml() {
    const tool = (what: string, icon: string, name: string, off: boolean) =>
      html`<button class="btn round" data-do=${what} aria-label=${name} title=${name} ?disabled=${off}>${haIcon(icon)}</button>`;
    return html`<div class="plan-tools">${tool('undo', 'mdi:undo', say('Undo the last step'), !this.past.length)}
      ${tool('redo', 'mdi:redo', say('Redo the last step'), !this.future.length)}
      ${this.enlarged ? html`<button class="btn round" data-do="pan" aria-pressed=${this.hand}
        title=${say('Pan floor plan')} aria-label=${say('Pan floor plan')}>${haIcon('mdi:hand-back-right-outline')}</button>` : ''}
      ${tool('further', 'mdi:magnify-minus-outline', say('Look from further away'), !this.zoom)}
      <button class="btn quiet" data-do="fit" aria-label=${say('Fit floor plan')}>${ZOOMS[this.zoom]}×</button>
      ${tool('closer', 'mdi:magnify-plus-outline', say('Look closer'), this.zoom === ZOOMS.length - 1)}</div>`;
  }

  html() {
    const { homeNow: home, mode, modes } = this;
    if (!home) return html`<p>${say('First mend the mistakes in the settings.')}</p>`;
    if (!home.floors.length) {
      return html`<p>${say('No floor plan yet. An LLM can draw one from a picture.')}</p>
        <p>${say('Or draw it yourself. How large is the home, wall to wall?')}</p>${this.first.html(say('Draw the outer walls'))}`;
    }
    const floor = home.floors[this.floor] ?? home.floors[0]!, size = this.markSize;
    const floors = this.draft.plan!.floors.map((one, n) => html`<button data-do="floor" data-floor=${n} aria-pressed=${n === this.floor}>${
      floorName(one)}</button>`);
    return html`<div class="plan-top">${floors.length > 1 ? html`<nav class="pick">${floors}</nav>` : ''}${this.barHtml()}</div>
      <div class=${`workbench${this.roomy ? ' roomy' : ''}`}>${this.drawing(floor, size)}<div>
        <button class="btn quiet fold" data-do="roomy" aria-expanded=${!this.roomy}>${haIcon(`mdi:chevron-${this.roomy ? 'down' : 'up'}`)}${
          say(this.roomy ? 'Show what can be set' : 'Larger drawing')}</button>
        ${this.roomy ? html`<div class="only-list">${mode.list()}</div>` : ''}<div class="inspector"><nav class="pick modes"
          aria-label=${say('What to change')}>${
          modes.map(({ id, name }) => html`<button data-do="mode" data-mode=${id} aria-pressed=${id === mode.id}>${say(name)}</button>`)}</nav>
        ${mode.html(size)}</div></div></div>`;
  }
}
