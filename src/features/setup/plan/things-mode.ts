// Lamps and devices on the plan: where each is, which room it belongs to, and which entities stand for it. What isn't on the plan yet is
// put there with a tap, and then dragged to its place.

import { say } from '../../../core/say.ts';
import { lightMembers } from '../../../devices/light/lights.ts';
import type { Home } from '../../../home/home.ts';
import type { Point } from '../../../home/plan.ts';
import type { FloorSettings, Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { entityName } from '../entities.ts';
import { valueAt, withoutItem, withValue } from '../fields/paths.ts';
import { roomName } from '../fields/words.ts';
import type { FormField } from '../form.ts';
import { report } from '../report.ts';
import { ExtraPlaces } from './extra-places.ts';
import type { Handle } from './handle.ts';
import { aboutMark, closeHtml, closeTo, keyOf, markListHtml, marksOf, marksSvg } from './marks.ts';
import type { Mark, Picked } from './marks.ts';
import { Mode } from './mode.ts';
import { RobotMap } from './robot-map.ts';
import { freeSpot, roomAt } from './shapes.ts';
import { StandsFor } from './stands-for.ts';

type Lamp = NonNullable<FloorSettings['rooms'][string]['lamps']>[number];
type Device = NonNullable<Settings['devices']>[number];
/** How far a lamp shines that was just put there, in metres, and how long a new curtain is. */
const GLOW = 3, CURTAIN = 1.5;
const rounded = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

export class ThingsMode extends Mode {
  readonly id = 'things';
  readonly name = 'Lamps and devices';
  readonly about = 'Drag a lamp or a device to its place. Tap it to see what stands for it.';
  /** What is searched in the list of lamps and devices. */
  private find = '';
  private readonly stands = new StandsFor(this.plan);
  private readonly extra = new ExtraPlaces(this.plan);
  private readonly robot = new RobotMap(this.plan);

  get marks() { return marksOf(this.plan.hass, this.plan.home, this.plan.draft); }
  private get mark() { return this.marks.find((mark) => keyOf(mark.picked) === this.picked); }
  override get room() {
    const { mark } = this;
    if (!mark) return '';
    const { picked } = mark;
    return 'room' in picked ? picked.room : this.plan.draft.devices?.find(({ id }) => id === picked.device)?.room ?? '';
  }
  /** The path of what is picked in the settings. */
  private pathOf(picked: Picked, floor = this.plan.floor) {
    return 'device' in picked ? `devices/${this.plan.draft.devices!.findIndex(({ id }) => id === picked.device)}`
      : `plan/floors/${floor}/rooms/${picked.room}/lamps/${picked.lamp}`;
  }

  override get isPicked() { return !!this.mark; }
  override clear() {
    super.clear();
    this.stands.clear();
    this.robot.clear();
  }
  pick(mark: Mark | undefined) {
    this.clear();
    this.plan.fields.clear();
    if (!mark) return;
    this.picked = keyOf(mark.picked);
    this.plan.floor = mark.floor;
  }
  override begin(handle: Handle) {
    // An end of a strip or of a curtain belongs to what is picked.
    if (this.marks.some(({ picked }) => keyOf(picked) === handle.key)) super.begin(handle);
  }

  override handles(): Handle[] {
    const marks = this.marks.filter(({ floor, fixed }) => floor === this.plan.floor && !fixed).map(({ picked, at }): Handle => ({
      key: keyOf(picked), at, moved: (settings, to) => this.moved(settings, picked, to),
    }));
    const { mark } = this;
    return mark ? [...marks, ...this.extra.handles(this.pathOf(mark.picked)), ...this.robot.handles()] : marks;
  }
  private moved(settings: Settings, picked: Picked, to: Point) {
    const path = this.pathOf(picked), line = valueAt(settings, `${path}/line`) as [number, number, number, number] | undefined;
    if (!line) return withValue(settings, `${path}/at`, rounded(to));
    const [, , dx, dy] = line, [x, y] = rounded([to[0] - dx / 2, to[1] - dy / 2]);
    return withValue(settings, `${path}/line`, [x, y, dx, dy]);
  }

  override svg(size: number) {
    const { mark } = this, marks = this.marks.filter(({ floor }) => floor === this.plan.floor);
    return html`${marksSvg(marks, size, this.picked)}${mark ? this.extra.svg(this.pathOf(mark.picked), size) : ''}${this.robot.svg(size)}`;
  }

  override input(field: FormField) {
    const { name, value } = field;
    if (name === 'find') this.find = value;
    else if (name === 'pick') this.pick(this.marks.find(({ picked }) => keyOf(picked) === value));
    else return this.stands.input(field);
    return true;
  }

  override act(data: DOMStringMap) {
    const { do: what, room, lamp, device } = data;
    if (this.stands.act(data) || this.robot.act(data)) return true;
    const { mark } = this;
    if (mark && this.extra.act(data, this.pathOf(mark.picked))) return true;
    switch (what) {
      case 'pick': {
        const key = keyOf(device ? { device } : { room: room!, lamp: Number(lamp) });
        this.pick(key === this.picked ? undefined : this.marks.find(({ picked }) => keyOf(picked) === key));
        return true;
      }
      case 'place-light': this.placeLight(data.entity!); return true;
      case 'place-device': this.placeDevice(device!); return true;
      case 'to-room': if (mark && room) this.toRoom(mark, room); return true;
      case 'off-plan': if (mark) this.takeOff(mark); return true;
      default: return false;
    }
  }

  /** Where there is room for one more, and in which room: its own when that is on the plan, else the first one here. */
  private spotFor(own: string | undefined) {
    const { draft: settings, floor } = this.plan, all = settings.plan!.floors;
    const at = Math.max(own ? all.findIndex(({ rooms }) => rooms[own]) : -1, -1), n = at < 0 ? floor : at;
    const room = at < 0 ? Object.keys(all[n]!.rooms)[0] : own;
    if (!room) return undefined;
    const taken = this.marks.filter((mark) => mark.floor === n).map((mark) => mark.at), { outline, label } = all[n]!.rooms[room]!;
    return { floor: n, room, spot: freeSpot(outline, [...taken, label]) };
  }

  private placeLight(entity: string) {
    const { hass, home, draft: settings, unitsPerMetre } = this.plan;
    const own = home.rooms.find(({ light, moreLights }) => lightMembers(hass, [...(light ? [light] : []), ...moreLights]).includes(entity))?.id;
    const to = this.spotFor(own);
    if (!to) return;
    const path = `plan/floors/${to.floor}/rooms/${to.room}/lamps`, lamps = (valueAt(settings, path) as Lamp[] | undefined) ?? [];
    this.plan.change(withValue(settings, path, [...lamps, { name: entityName(hass, entity), lights: [entity], at: to.spot,
      glow: Math.round(GLOW * unitsPerMetre) }]));
    this.pick(this.marks.find(({ picked }) => keyOf(picked) === keyOf({ room: to.room, lamp: lamps.length })));
  }

  private placeDevice(id: string) {
    const { draft: settings, unitsPerMetre } = this.plan, n = settings.devices!.findIndex((one) => one.id === id), device = settings.devices![n];
    const to = device && this.spotFor(device.room);
    if (!to) return;
    const long = Math.round(CURTAIN * unitsPerMetre), [x, y] = to.spot;
    const where = device.kind === 'cover' ? { line: [Math.round(x - long / 2), y, long, 0] } : { at: to.spot };
    this.plan.change(withValue(settings, `devices/${n}`, { ...device, room: device.room ?? to.room, ...where }));
    this.pick(this.marks.find(({ picked }) => keyOf(picked) === keyOf({ device: id })));
  }

  /** It belongs to another room now: the one that it stands in. */
  private toRoom({ picked }: Mark, room: string) {
    const { draft: settings } = this.plan, path = this.pathOf(picked);
    if ('device' in picked) return this.plan.change(withValue(settings, `${path}/room`, room));
    const lamp = valueAt(settings, path) as Lamp, list = `${this.path}/rooms/${room}/lamps`, there = (valueAt(settings, list) as Lamp[] | undefined) ?? [];
    this.plan.change(withValue(withoutItem(settings, path), list, [...there, lamp]));
    this.picked = keyOf({ room, lamp: there.length });
  }

  private takeOff({ picked }: Mark) {
    const path = this.pathOf(picked);
    let { draft: settings } = this.plan;
    if ('device' in picked) for (const key of ['at', 'at_portrait', 'line']) settings = withValue(settings, `${path}/${key}`, undefined);
    else settings = withoutItem(settings, path);
    this.plan.change(settings);
    this.clear();
  }

  /** It stands in one room and belongs to another: that may be right in an open plan. */
  private roomHtml({ picked, at }: Mark) {
    const { draft: settings, hass: { areas } } = this.plan, here = roomAt(this.floor, at);
    const own = 'device' in picked ? settings.devices!.find(({ id }) => id === picked.device)?.room : picked.room;
    if (!here || !own || here === own) return '';
    const names = { here: roomName(settings, areas, here), own: roomName(settings, areas, own) };
    return html`<div class="offer"><p>${say('It stands in {here}, and belongs to {own}.', names)}</p>
      <button class="btn" data-do="to-room" data-room=${here}>${say('Let it belong to {here}', names)}</button></div>`;
  }

  private pickedHtml(mark: Mark, size: number) {
    const { picked, fixed } = mark, path = this.pathOf(picked), { fields } = this.plan;
    const device = 'device' in picked ? valueAt(this.plan.draft, path) as Device : undefined;
    return html`<p>${aboutMark(mark)}<br><small>${say('Gold marks are lights. Blue marks are devices.')}</small></p>
      ${closeHtml(closeTo(this.marks, mark, size))}
      ${fixed ? html`<p>${say('It is where its door is. Move the door under “Walls and doors”.')}</p>` : this.nudgeHtml(this.picked)}${this.roomHtml(mark)}
      ${'lamp' in picked ? html`<div class="room">${fields.html(path, { without: ['lights'] })}</div>${this.stands.lampHtml(path, picked.room)}`
        : this.stands.deviceHtml(device!)}
      ${this.extra.html(path)}
      ${device ? html`<details><summary>${say('Everything about it')}</summary><div class="room">${fields.html(path)}</div></details>` : ''}
      ${device?.kind === 'vacuum' ? this.robot.html(device, path) : ''}
      ${fixed ? '' : html`<nav class="btns"><button class="btn" data-do="off-plan">${say('Take it off the plan')}</button></nav>`}`;
  }

  /** What the settings have, and the plan doesn't. */
  private unplacedHtml(home: Home) {
    const { hass, draft: settings } = this.plan, placed = new Set(this.marks.flatMap(({ picked }) => ('device' in picked ? [picked.device] : [])));
    const drawn = new Set(home.floors.flatMap(({ rooms }) => rooms.map(({ id }) => id)));
    const rooms = home.rooms.filter(({ id }) => !drawn.has(id)).map(({ name }) => name), can = drawn.size > 0;
    const put = (what: string, name: string, data: { entity?: string; device?: string }) => html`<li><span>${name}</span>${can
      ? html`<button class="btn" data-do=${what}
      data-entity=${data.entity ?? ''} data-device=${data.device ?? ''} aria-label=${say('Put {name} on the plan', { name })}>${
        say('Put it there')}</button>` : ''}</li>`;
    const lights = report(hass, settings, home, false).notOnPlan;
    const devices = home.devices.filter(({ id, kind }) => !placed.has(id) && kind !== 'person');
    const count = rooms.length + lights.length + devices.length;
    return count ? html`<details class="unplaced"><summary>${say('Not on the plan')} <b>${count}</b></summary>
      ${rooms.length ? html`<p><b>${say('Rooms')}:</b> ${rooms.join(', ')}. ${say('Draw them under “Rooms”.')}</p>` : ''}
      ${lights.length ? html`<h4>${say('Lights')}</h4><ul class="entities">${lights.map((id) => put('place-light', entityName(hass, id),
        { entity: id }))}</ul>` : ''}
      ${devices.length ? html`<h4>${say('Devices')}</h4><ul class="entities">${devices.map(({ id, name }) => put('place-device', name || id,
        { device: id }))}</ul>` : ''}
    </details>` : '';
  }

  html(size: number) {
    const { mark } = this;
    return html`<section aria-live="polite">${mark ? this.pickedHtml(mark, size) : html`<p>${say(this.about)}</p>`}</section>
      ${markListHtml(this.marks, this.picked, this.find)}${this.unplacedHtml(this.plan.home)}`;
  }
}
