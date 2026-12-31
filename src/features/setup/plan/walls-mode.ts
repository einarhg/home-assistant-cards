// Walls, doors and windows on the plan. A door or a window stays on a wall, wherever it is dragged.

import { decimalNumber } from '../../../core/num.ts';
import { say } from '../../../core/say.ts';
import type { Word } from '../../../core/languages.ts';
import type { Line, Point } from '../../../home/plan.ts';
import type { FloorSettings } from '../../../home/settings.ts';
import { html, live, svg } from '../../../ui/html.ts';
import { optionHtml } from '../../../ui/option.ts';
import { idFrom } from '../draft.ts';
import { deviceName, metresText, roomName } from '../fields/words.ts';
import type { FormField } from '../form.ts';
import { withoutLostDoors } from '../take-out.ts';
import type { Handle } from './handle.ts';
import { gripSvg, Mode, onFloor, withFloor } from './mode.ts';
import { cornersOf, growView, lengthOf, middle, moveCorner, postsOf, roomAt, slide, snap, widen } from './shapes.ts';
import type { Opening } from './shapes.ts';

type Kind = 'outer' | 'inner' | 'railing';
const WALLS: Readonly<Record<Kind, Word>> = { outer: 'Outer wall', inner: 'Wall between rooms', railing: 'Railing' };
const OPENINGS: Readonly<Record<Opening['type'], Word>> = { door: 'Door', window: 'Window', gap: 'Doorway without a door' };
/** How wide a new one is, in metres. */
const WIDE: Readonly<Record<Opening['type'], number>> = { door: 0.85, window: 1.2, gap: 0.9 };
/** A new wall, in metres, and the most panes that a window has. */
const LONG = 2, PANES = 8;
/** So far from a wall is a place in the room beside it, in plan units. */
const ASIDE = 24;
const rounded = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

export class WallsMode extends Mode {
  readonly id = 'walls';
  readonly name = 'Walls and doors';
  readonly about = 'Drag a corner of a wall, or a door or window along its wall. Tap one for more.';
  private typed: string | undefined;

  override clear() {
    super.clear();
    this.typed = undefined;
  }
  override begin(handle: Handle) {
    super.begin(handle);
    this.typed = undefined;
  }

  private linesOf(kind: Kind, { walls } = this.floor) { return walls[kind] ?? []; }
  /** "corner outer 0 2" is the third corner of the first outer wall, and "opening 3" the fourth door or window. */
  private get at() {
    const [what, one, line, n] = this.picked.split(' ');
    return what === 'corner' ? { kind: one as Kind, line: Number(line), n: Number(n) } : what === 'opening' ? { opening: Number(one) } : undefined;
  }
  private putLines(kind: Kind, lines: readonly (readonly Point[])[]) {
    const { [kind]: _, ...others } = this.floor.walls;
    this.put(growView({ ...this.floor, walls: (lines.length || kind === 'outer' ? { ...this.floor.walls, [kind]: lines }
      : others) as FloorSettings['walls'] }));
  }
  private editOpening(n: number, change: (one: Opening) => Opening) {
    this.put({ ...this.floor, openings: this.floor.openings!.map((one, i) => (i === n ? change(one) : one)) });
  }

  override handles(): Handle[] {
    const { floor: n } = this.plan;
    const corners = (Object.keys(WALLS) as Kind[]).flatMap((kind) => this.linesOf(kind).flatMap((line, l) => line.map((at, i): Handle => ({
      key: `corner ${kind} ${l} ${i}`, at, moved: onFloor(n, (floor, to, exact) =>
        growView(moveCorner(floor, at, exact ? rounded(to) : snap(to, cornersOf(floor).filter((p) => p[0] !== at[0] || p[1] !== at[1]))))),
    }))));
    const openings = (this.floor.openings ?? []).map((one, i): Handle => ({
      key: `opening ${i}`, at: middle([one.from, one.to]), moved: onFloor(n, (floor, to) =>
        ({ ...floor, openings: floor.openings!.map((other, k) => (k === i ? slide(floor, one, to) : other)) })),
    }));
    return [...corners, ...openings];
  }

  override svg(size: number) {
    // Where walls meet there is one corner to drag, and it moves all of them.
    const seen = new Set<string>();
    const grips = this.handles().filter(({ key, at }) => {
      const place = key.startsWith('corner') ? at.join(' ') : key, first = !seen.has(place);
      seen.add(place);
      return first || key === this.picked;
    });
    const nameOf = (key: string) => {
      const [what, one, ...more] = key.split(' ');
      return what === 'corner' ? `${say(WALLS[one as Kind])} ${more.map((n) => Number(n) + 1).join('.')}`
        : say(OPENINGS[this.floor.openings![Number(one)]!.type]);
    };
    return svg`${(this.floor.openings ?? []).map(({ from, to }, n) => svg`<path class="opening${this.picked === `opening ${n}` ? ' on' : ''}"
      d=${`M${from.join(' ')}L${to.join(' ')}`} data-do="grip" data-key=${`opening ${n}`} data-handle=${`opening ${n}`}></path>`)}${grips.map((handle) =>
      gripSvg(handle, size, nameOf(handle.key), { on: handle.key === this.picked, look: handle.key.split(' ')[0]! }))}`;
  }

  override input({ name, value }: FormField) {
    if (name === 'pick') {
      this.picked = value;
      this.typed = undefined;
      return true;
    }
    const { at } = this;
    if (at?.opening === undefined) return false;
    if (name === 'wide') {
      const metres = decimalNumber(value);
      this.typed = value;
      if (metres && metres > 0) this.editOpening(at.opening, (one) => widen(one, metres * this.plan.unitsPerMetre));
    } else if (name === 'sensor') this.giveSensor(at.opening, value);
    else if (name === 'panes') {
      this.editOpening(at.opening, ({ posts: _, ...one }) => ({ ...one, ...(Number(value) > 1 && { posts: postsOf([one.from, one.to], Number(value) - 1) }) }));
    } else return false;
    return true;
  }

  override act({ do: what, key = '', kind = '' }: DOMStringMap) {
    const { at, floor } = this;
    this.typed = undefined;
    switch (what) {
      case 'grip':
        this.picked = this.picked === key ? '' : key;
        this.plan.fields.clear();
        break;
      case 'new-wall': this.newWall(kind as Kind); break;
      case 'new-opening': this.newOpening(kind as Opening['type']); break;
      case 'longer':
      case 'shorter': {
        if (at?.kind === undefined) return true;
        const lines = this.linesOf(at.kind), line = lines[at.line]!, [x, y] = line[at.n]!;
        // A new corner is halfway to the next one, or goes on from the end.
        const next = line[at.n + 1], corner: Point = next ? rounded(middle([line[at.n]!, next])) : [x + 40, y];
        const changed = what === 'longer' ? [...line.slice(0, at.n + 1), corner, ...line.slice(at.n + 1)] : line.filter((_, i) => i !== at.n);
        this.putLines(at.kind, lines.flatMap((one, i) => (i !== at.line ? [one] : changed.length > 1 ? [changed] : [])));
        this.picked = what === 'longer' ? `corner ${at.kind} ${at.line} ${at.n + 1}` : '';
        break;
      }
      case 'drop-wall':
        if (at?.kind === undefined) return true;
        this.putLines(at.kind, this.linesOf(at.kind).filter((_, i) => i !== at.line));
        this.picked = '';
        break;
      case 'drop-opening': {
        const { openings = [], ...others } = floor, left = openings.filter((_, i) => i !== at?.opening);
        this.plan.change(withoutLostDoors(withFloor(this.plan.draft, this.plan.floor, left.length ? { ...floor, openings: left } : others)));
        this.picked = '';
        break;
      }
      default: return false;
    }
    return true;
  }

  /** Which sensor says whether this door is open. A door without an ID gets one, so that the sensor can name it. */
  private giveSensor(n: number, device: string) {
    const id = this.floor.openings![n]!.id ?? this.freeId('door');
    this.editOpening(n, (one) => ({ ...one, id }));
    const { draft } = this.plan, devices = draft.devices?.map((one) => {
      if (one.kind !== 'door' || one.id !== device && one.opening !== id) return one;
      const { opening: _, ...others } = one;
      return one.id === device ? { ...others, opening: id } : others;
    });
    this.plan.change({ ...draft, ...(devices && { devices }) });
  }
  private freeId(type: Opening['type']) {
    return idFrom(type, new Set(this.plan.draft.plan!.floors.flatMap(({ openings = [] }) => openings.flatMap(({ id }) => id ?? []))));
  }

  private newWall(kind: Kind) {
    const { view: [x, y, w, h] } = this.floor, long = Math.round(LONG * this.plan.unitsPerMetre), [left, top] = snap([x + w / 2 - long / 2, y + h / 2]);
    const lines = this.linesOf(kind);
    this.putLines(kind, [...lines, [[left, top], [left + long, top]]]);
    this.picked = `corner ${kind} ${lines.length} 1`;
  }

  /** It starts on the wall that is picked, or in the middle of the longest one. */
  private newOpening(type: Opening['type']) {
    const { floor, at, plan } = this, openings = floor.openings ?? [];
    const lines = (Object.keys(WALLS) as Kind[]).flatMap((kind) => this.linesOf(kind).flatMap((line, l) =>
      line.slice(1).map((p, i): { wall: Line; near: boolean } => ({ wall: [line[i]!, p], near: at?.kind === kind && at.line === l }))));
    const [best] = lines.sort((a, b) => Number(b.near) - Number(a.near) || lengthOf(b.wall) - lengthOf(a.wall));
    if (!best) return;
    const wide = WIDE[type] * plan.unitsPerMetre, [mx, my] = middle(best.wall);
    const start: Opening = { ...(type !== 'window' && { id: this.freeId(type) }), type, from: [mx - wide / 2, my], to: [mx + wide / 2, my] };
    this.put({ ...floor, openings: [...openings, slide(floor, start, [mx, my])] });
    this.picked = `opening ${openings.length}`;
  }

  private openingHtml(n: number, one: Opening) {
    const { draft: settings, fields } = this.plan, panes = (one.posts?.length ?? 0) + 1;
    return html`<p><b>${say(OPENINGS[one.type])}</b>${one.id ? ` · ${one.id}` : ''}</p>${this.nudgeHtml(this.picked)}
      <div class="room"><label>${say('Width')}<span class="unit"><input name="wide" inputmode="decimal" autocomplete="off"
          .value=${live(this.typed ?? metresText(lengthOf([one.from, one.to]), settings))}><span>m</span></span></label>
        ${one.type === 'window' ? html`<label>${say('Panes')}<select name="panes">${Array.from({ length: PANES }, (_, i) => String(i + 1)).map((count) =>
          optionHtml(count, count, Number(count) === panes))}</select></label>` : ''}
        ${fields.html(`${this.path}/openings/${n}`)}${this.sensorHtml(one)}
        <nav class="btns"><button class="btn" data-do="drop-opening">${say('Take it away')}</button></nav></div>`;
  }
  private sensorHtml({ id, type }: Opening) {
    const sensors = (this.plan.draft.devices ?? []).flatMap((device) => (device.kind === 'door' ? [device] : []));
    if (type === 'window' || !sensors.length) return '';
    const now = sensors.find(({ opening }) => opening && opening === id)?.id ?? '';
    return html`<label>${say('Sensor that says whether it is open')}<select name="sensor">${optionHtml('', say('None'), !now)}${
      sensors.map((device) => optionHtml(device.id, deviceName(device), device.id === now))}</select></label>`;
  }
  private wallHtml({ kind, line, n }: { kind: Kind; line: number; n: number }) {
    const corners = this.linesOf(kind)[line] ?? [], next = corners[n + 1], before = corners[n - 1], { draft: settings } = this.plan;
    const lengths = [before, next].flatMap((other) => (other ? [`${metresText(lengthOf([corners[n]!, other]), settings)} m`] : []));
    return html`<p><b>${say(WALLS[kind])}</b> · ${lengths.join(', ')}</p>${this.nudgeHtml(this.picked)}
      <nav class="btns"><button class="btn" data-do="longer">${say(next ? 'Put a corner after this one'
        : 'Go on from here')}</button><button class="btn" data-do="shorter">${
        say('Take this corner out')}</button>
        <button class="btn" data-do="drop-wall">${say('Take the wall away')}</button></nav>`;
  }

  /** Each door and window, with the rooms on its two sides. */
  private get listed() {
    const { floor, plan: { draft, hass } } = this, room = (at: Point) => roomAt(floor, at);
    return (floor.openings ?? []).map(({ type, from, to }, n) => {
      const [x, y] = middle([from, to]), long = lengthOf([from, to]) || 1;
      const [across, down] = [(to[1] - from[1]) / long * ASIDE, (from[0] - to[0]) / long * ASIDE];
      const sides = [room([x + across, y + down]), room([x - across, y - down])].flatMap((id) => (id ? [roomName(draft, hass.areas, id)] : []));
      return [`opening ${n}`, [say(OPENINGS[type]), [...new Set(sides)].join(' / ')].filter(Boolean).join(' · ')] as const;
    });
  }

  override list() { return this.listHtml(this.listed); }

  html() {
    const { at } = this, opening = at?.opening === undefined ? undefined : this.floor.openings?.[at.opening];
    const add = (what: string, all: Readonly<Record<string, Word>>) => html`<nav class="btns">${Object.entries(all).map(([kind, name]) =>
      html`<button class="btn" data-do=${what} data-kind=${kind}>${say(name)}</button>`)}</nav>`;
    return html`<section aria-live="polite">${opening ? this.openingHtml(at!.opening!, opening) : at?.kind && this.linesOf(at.kind)[at.line] ? this.wallHtml(at)
      : html`<p>${say(this.about)}</p>`}</section>${this.list()}
      <h3>${say('Add a door or a window')}</h3>${add('new-opening', OPENINGS)}<h3>${say('Add a wall')}</h3>${add('new-wall', WALLS)}`;
  }
}
