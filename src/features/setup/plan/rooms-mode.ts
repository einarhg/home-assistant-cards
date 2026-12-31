// The rooms on the plan: draw one, move its walls and corners, and say where its name and its radiator go.

import { numberText, say } from '../../../core/say.ts';
import { areaOf } from '../../../home/plan.ts';
import type { Point } from '../../../home/plan.ts';
import type { FloorSettings } from '../../../home/settings.ts';
import { html, live, svg } from '../../../ui/html.ts';
import { optionHtml } from '../../../ui/option.ts';
import { metresText, roomName, roomNames } from '../fields/words.ts';
import type { FormField } from '../form.ts';
import type { Handle } from './handle.ts';
import { gripSvg, Mode, onFloor } from './mode.ts';
import { across, add, bareSides, cornersOf, growView, middle, moveCorner, moveWall, newOutline, sidesOf, sizeOf, snap } from './shapes.ts';

type PlanRoom = FloorSettings['rooms'][string];
const rounded = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];
/** How long a new radiator is, in metres. */
const RADIATOR = 1;

export class RoomsMode extends Mode {
  readonly id = 'rooms';
  readonly name = 'Rooms';
  readonly about = 'Tap a room to move its walls and corners. Its name can be dragged at once.';
  /** The room whose walls can be moved. */
  private chosen = '';
  override get room() { return this.chosen; }
  /** What is on a wall, and the rooms that share a corner, go along. */
  private together = true;

  override clear() {
    super.clear();
    this.chosen = '';
  }
  private get shape(): PlanRoom | undefined { return this.floor.rooms[this.room]; }
  private withRoom(floor: FloorSettings, id: string, change: Partial<PlanRoom>): FloorSettings {
    return { ...floor, rooms: { ...floor.rooms, [id]: { ...floor.rooms[id]!, ...change } } };
  }
  private edit(change: Partial<PlanRoom>) { this.put(this.withRoom(this.floor, this.room, change)); }

  override begin(handle: Handle) {
    const [what, id] = handle.key.split(' ');
    if (what === 'label' && id !== this.room) this.chosen = id!;
    this.picked = handle.key;
  }

  override handles(): Handle[] {
    const { shape, room, together, plan: { floor: n } } = this;
    const names = Object.entries(this.floor.rooms).map(([id, { label }]): Handle => ({
      key: `label ${id}`, at: label, moved: onFloor(n, (floor, to) => this.withRoom(floor, id, { label: rounded(to) })),
    }));
    if (!shape) return names;
    const { outline, radiator, label_portrait: turned } = shape;
    const corners = outline.map((at, i): Handle => ({
      key: `corner ${i}`, at, moved: onFloor(n, (floor, to, exact) => {
        const place = exact ? rounded(to) : snap(to, cornersOf(floor).filter((p) => p[0] !== at[0] || p[1] !== at[1]));
        return growView(together ? moveCorner(floor, at, place) : this.withRoom(floor, room, { outline: outline.map((p, k) => (k === i ? place : p)) }));
      }),
    }));
    const sides = sidesOf(outline).map((side, i): Handle => ({
      key: `side ${i}`, at: middle(side), moved: onFloor(n, (floor, to) => {
        const by = across(side, [to[0] - middle(side)[0], to[1] - middle(side)[1]]);
        return growView(together ? moveWall(floor, side, by)
          : this.withRoom(floor, room, { outline: outline.map((p, k) => (k === i || k === (i + 1) % outline.length ? add(p, by) : p)) }));
      }),
    }));
    const ends = radiator ? ([0, 1] as const).map((end): Handle => ({
      key: `radiator ${end}`, at: [radiator[end * 2]!, radiator[end * 2 + 1]!], moved: onFloor(n, (floor, to) => {
        const [x1, y1, x2, y2] = floor.rooms[room]!.radiator!, [x, y] = rounded(to);
        return this.withRoom(floor, room, { radiator: end ? [x1, y1, x, y] : [x, y, x2, y2] });
      }),
    })) : [];
    const other: Handle[] = turned ? [{ key: 'turned', at: turned, moved: onFloor(n, (floor, to) => this.withRoom(floor, room,
      { label_portrait: rounded(to) })) }] : [];
    // What was asked for last is on top.
    return [...names, ...sides, ...corners, ...ends, ...other];
  }

  override svg(size: number) {
    const { shape, room, picked } = this;
    const { draft: settings, hass: { areas } } = this.plan;
    const labels = Object.entries(this.floor.rooms).map(([id, { label: [x, y] }]) => {
      const name = roomName(settings, areas, id), wide = Math.max(size * 1.6, name.length * size * 0.42);
      return svg`<g class="grip label${id === room ? ' on' : ''}" role="button" tabindex="0" aria-label=${name} aria-pressed=${
        id === room} data-do="room" data-key=${id}
        data-handle=${`label ${id}`}><rect class="reach" x=${x - wide / 2} y=${y - size * 0.9} width=${wide} height=${size * 1.3} rx=${size * 0.3}></rect>
        <text x=${x} y=${y} font-size=${size * 0.72}>${name}</text></g>`;
    });
    const words = (key: string) => {
      const [what, n] = key.split(' ');
      return what === 'corner' ? say('Corner {n}', { n: Number(n) + 1 }) : what === 'side' ? say('Wall {n}', { n: Number(n) + 1 })
        : what === 'radiator' ? say('End of the radiator') : say('Its name when the plan is turned');
    };
    const { radiator } = shape ?? {};
    return svg`${labels}${radiator ? svg`<path class="run warm" d=${`M${radiator[0]} ${radiator[1]}L${radiator[2]} ${radiator[3]}`}></path>` : ''}${
      this.handles().filter(({ key }) => !key.startsWith('label')).map((handle) =>
        gripSvg(handle, size, words(handle.key), { on: picked === handle.key, look: handle.key.split(' ')[0]! }))}`;
  }

  override input(field: FormField) {
    const { name, value } = field;
    if (name === 'together') this.together = 'checked' in field && field.checked;
    else if (name === 'draw' && value) this.draw(value);
    else if (name === 'pick') {
      this.chosen = value;
      this.picked = '';
      this.plan.fields.clear();
    }
    else return false;
    return true;
  }

  private draw(id: string) {
    const outline = newOutline(this.floor, this.plan.unitsPerMetre), [w, h] = sizeOf(outline), [x, y] = outline[0]!;
    const label: Point = [Math.round(x + w / 2), Math.round(y + h * 0.8)];
    this.put(growView({ ...this.floor, rooms: { ...this.floor.rooms, [id]: { outline, label } } }));
    this.chosen = id;
    this.picked = '';
  }

  override act({ do: what, key = '' }: DOMStringMap) {
    const { shape, floor, picked, plan } = this, [part, at] = picked.split(' '), n = Number(at);
    if (what === 'room') {
      this.chosen = this.room === key ? '' : key;
      this.picked = '';
      plan.fields.clear();
      return true;
    }
    if (what === 'grip') {
      this.picked = this.picked === key ? '' : key;
      return true;
    }
    if (!shape) return false;
    const { outline, label } = shape;
    switch (what) {
      case 'add-corner': {
        const side = sidesOf(outline)[n];
        if (part !== 'side' || !side) return true;
        this.edit({ outline: [...outline.slice(0, n + 1), rounded(middle(side)), ...outline.slice(n + 1)] });
        this.picked = `corner ${n + 1}`;
        break;
      }
      case 'drop-corner':
        if (part === 'corner' && outline.length > 3) this.edit({ outline: outline.filter((_, i) => i !== n) });
        this.picked = '';
        break;
      case 'walls': {
        const walls = bareSides(floor, outline).map(([from, to]) => [from, to]);
        this.put({ ...floor, walls: { ...floor.walls, inner: [...floor.walls.inner ?? [], ...walls] } });
        break;
      }
      case 'radiator': {
        const { radiator: _, ...others } = shape, long = Math.round(RADIATOR * plan.unitsPerMetre / 2);
        const next = shape.radiator ? others : { ...shape, radiator: [label[0] - long, label[1] - 30, label[0] + long, label[1] - 30] as [number, number,
          number, number] };
        this.put({ ...floor, rooms: { ...floor.rooms, [this.room]: next } });
        break;
      }
      case 'turned': {
        const { label_portrait: turned, ...others } = shape;
        this.put({ ...floor, rooms: { ...floor.rooms, [this.room]: turned ? others : { ...shape, label_portrait: [label[0], label[1] - 40] } } });
        break;
      }
      case 'off-plan': {
        const { [this.room]: _, ...rooms } = floor.rooms;
        this.put({ ...floor, rooms });
        this.clear();
        break;
      }
      default: return false;
    }
    return true;
  }

  private pickedHtml(shape: PlanRoom) {
    const { draft: settings, unitsPerMetre, fields, hass: { areas } } = this.plan, { outline, lamps = [] } = shape, [w, h] = sizeOf(outline);
    const [part] = this.picked.split(' '), metres = (units: number) => metresText(units, settings);
    const size = numberText((areaOf(outline) / unitsPerMetre ** 2).toFixed(1));
    return html`<p><b>${roomName(settings, areas, this.room)}</b> · ${say('{w} × {h} m, {size} m²', { w: metres(w), h: metres(h), size })}</p>
      <p>${say('Drag a corner, or the middle of a wall to move all of it.')}</p>${this.picked ? this.nudgeHtml(this.picked) : ''}
      <div class="room"><label class="tick"><input type="checkbox" name="together" .checked=${live(this.together)}><span>${
        say('Take along what is on it')}<small>${
        say('The rooms on both sides, the walls, and the doors and windows in them.')}</small></span></label>
        ${part === 'side' ? html`<button class="btn" data-do="add-corner">${say('Put a corner in this wall')}</button>` : ''}
        ${part === 'corner' && outline.length > 3 ? html`<button class="btn" data-do="drop-corner">${say('Take this corner out')}</button>` : ''}
        ${bareSides(this.floor, outline).length ? html`<button class="btn" data-do="walls">${say('Put walls round it where there are none')}</button>` : ''}
        <button class="btn" data-do="radiator" aria-pressed=${!!shape.radiator}>${say(shape.radiator ? 'Take its radiator away'
          : 'Put a radiator in it')}</button>
        <button class="btn" data-do="turned" aria-pressed=${!!shape.label_portrait}>${
          say(shape.label_portrait ? 'The name in the same place when the plan is turned' : 'The name in another place when the plan is turned')}</button>
        ${fields.html(`${this.path}/rooms/${this.room}`)}
        <nav class="btns"><button class="btn" data-do="off-plan">${say('Take it off the plan')}</button></nav>${
          lamps.length ? html`<p class="note">${say('Its lamps go off the plan with it: {lamps}.', { lamps: lamps.map(({ name }) => name).join(', ') })}</p>`
            : ''}</div>`;
  }

  override list() {
    const { draft, hass } = this.plan;
    return this.listHtml(Object.keys(this.floor.rooms).map((id) => [id, roomName(draft, hass.areas, id)]), this.room);
  }

  html() {
    const { shape, plan: { draft: settings, hass } } = this;
    const drawn = new Set(settings.plan!.floors.flatMap(({ rooms }) => Object.keys(rooms)));
    const others = roomNames(settings, hass.areas).filter(({ id }) => !drawn.has(id));
    return html`<section aria-live="polite">${shape ? this.pickedHtml(shape) : html`<p>${say(this.about)}</p>`}</section>
      ${this.list()}
      <div class="room">${others.length ? html`<label>${say('Draw a room')}<select name="draw">${optionHtml('', say('Choose one'), true)}${
        others.map(({ id, name }) => optionHtml(id, name, false))}</select></label>
        <p class="hint">${say('It starts as 3 by 3 metres. Drag its walls to where they are.')}</p>`
        : html`<p class="hint">${say('Every room is on the plan. A new one is made under “Rooms” in the settings, and then drawn here.')}</p>`}</div>`;
  }
}
