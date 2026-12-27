// The floor plan to look at: what is where, which room it belongs to and which entities stand for it. A lamp can get another
// light or name here. It stays where it is: rooms and places are measured, and not drawn by hand (docs/floor-plan.md).

import { say, sayCount, sayParts } from '../../../core/say.ts';
import { lightMembers } from '../../../devices/light/lights.ts';
import { devicesOf, readHome } from '../../../home/home.ts';
import type { Home, HomeLamp } from '../../../home/home.ts';
import type { Point } from '../../../home/plan.ts';
import type { Settings } from '../../../home/settings.ts';
import { html, live, svg } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { describeEntity, entityName, entitySelect, searchHtml } from '../entities.ts';
import { DraftForm } from '../form.ts';
import { hides } from '../ignored-form.ts';
import { ignoredOf, pathsOf, placeHtml, placeOf, replaceEntity } from '../places.ts';
import { aboutMark, closeHtml, closeTo, keyOf, markListHtml, marksOf, marksSvg } from './marks.ts';
import type { Mark, Picked } from './marks.ts';
import { candidates } from '../replace-form.ts';
import { report } from '../report.ts';

/** As large on a phone as on a wide screen, seen from the finger. */
const sizeOn = ({ view: { w, h } }: Home['floors'][number]) => Math.max(w, h) / 26;

export class PlanForm extends DraftForm {
  readonly title = say('Floor plan');
  private floor = 0;
  private picked: Picked | undefined;
  private query = '';
  /** What is searched in the list of lamps and devices. */
  private find = '';
  /** The light that gets another in its place, and which. */
  private changing: { entity: string; by: string } | undefined;
  /** The settings before that, so that another choice doesn't come on top of the first. */
  private before: Settings | undefined;

  /** The home with what was changed here, or as it was before a mistake that is still being typed. */
  private last: Home | undefined;
  private get home() { return this.last = readHome(this.draft, { areas: this.hass.areas }).home ?? this.last; }
  private lampAt(picked = this.picked) {
    return picked && 'lamp' in picked ? this.draft.plan?.floors[this.floor]?.rooms[picked.room]?.lamps?.[picked.lamp] : undefined;
  }

  input({ name, value }: HTMLInputElement | HTMLSelectElement) {
    const lamp = this.lampAt();
    if (name === 'query') this.query = value;
    else if (name === 'find') this.find = value;
    else if (name === 'pick') this.pick(this.marks.find(({ picked }) => keyOf(picked) === value));
    else if (name === 'name' && lamp) lamp.name = value;
    else if (name === 'by' && this.changing) {
      this.changing.by = value;
      this.draft = value ? replaceEntity(this.before!, this.changing.entity, value) : this.before!;
    }
  }

  private get marks() {
    const { home } = this;
    return home ? marksOf(this.hass, home, this.draft) : [];
  }

  /** From the list, which has every floor. */
  private pick(mark: Mark | undefined) {
    this.changing = undefined;
    this.picked = mark?.picked;
    if (mark) this.floor = mark.floor;
  }

  /** Another choice may not bring back the settings from before that, and a lamp may have another number. */
  protected override restarted() {
    this.changing = this.before = this.picked = undefined;
    if (!this.draft.plan?.floors[this.floor]) this.floor = 0;
  }

  get lacks() {
    return this.draft.plan?.floors.some(({ rooms }) => Object.values(rooms).some(({ lamps = [] }) => lamps.some(({ name }) => !name.trim())))
      ? say('A lamp needs a name.') : '';
  }

  act({ do: what, floor, room, lamp, device, entity }: DOMStringMap) {
    if (what === 'change' && entity) {
      this.changing = this.changing?.entity === entity ? undefined : { entity, by: '' };
      this.before = this.draft;
      this.query = '';
      return;
    }
    this.changing = undefined;
    if (what === 'floor') {
      this.floor = Number(floor);
      this.picked = undefined;
    } else if (what === 'pick') {
      const picked: Picked = device ? { device } : { room: room!, lamp: Number(lamp) };
      this.picked = this.picked && keyOf(this.picked) === keyOf(picked) ? undefined : picked;
    }
  }

  private drawing(home: Home, marks: readonly Mark[]) {
    const floor = home.floors[this.floor]!;
    const { picked } = this;
    const { x, y, w, h } = floor.view, size = sizeOn(floor);
    const roomNow = !picked ? undefined : 'lamp' in picked ? picked.room : home.devices.find(({ id }) => id === picked.device)?.room?.id;
    const outline = (corners: readonly Point[]) => `M${corners.map((at) => at.join(' ')).join('L')}Z`;
    const rooms = floor.rooms.map((room) => svg`<path class=${room.id === roomNow ? 'on' : ''} d=${outline(room.outline)}></path>
      <text x=${room.label[0]} y=${room.label[1]} font-size=${size * 0.72}>${room.name.replace(/\u00ad/g, '')}</text>`);
    return html`<svg class="plan" viewBox=${[x, y, w, h].join(' ')} role="group" aria-label=${say('Floor plan')}>${rooms}
      ${marksSvg(marks.filter((mark) => mark.floor === this.floor), size, picked)}</svg>`;
  }

  /** One entity, where it is used, and another in its place. */
  private entityHtml(entity: string) {
    const { hass, changing, query } = this;
    const others = pathsOf(this.draft, entity).length;
    const open = changing && (changing.entity === entity || changing.by === entity);
    const pick = () => {
      const { likely, all } = candidates(hass, this.before!, changing!.entity);
      const places = pathsOf(this.before, changing!.entity).map((path, n) =>
        html`${n ? ', ' : ''}${placeHtml(placeOf(this.before!, path, hass.areas))}`);
      return html`${searchHtml(query, all.length)}<label>${say('Put in its place')}${entitySelect(hass, {
        name: 'by', value: changing!.by, empty: say('Choose one'), query,
        groups: [[say('Most like it'), likely], [say('The others'), all.filter((id) => !likely.includes(id))]],
      })}</label><p class="note">${sayParts('It changes everywhere: {places}.', { places })}</p>${this.ignoredHtml(changing!.entity)}`;
    };
    return html`<li><span>${describeEntity(hass, entity)}</span>${others > 1 ? html` <small>${sayCount(others, 'in {n} place|in {n} places')}</small>` : ''}
      <button class="btn" data-do="change" data-entity=${changing?.by === entity ? changing.entity : entity} aria-expanded=${!!open}>${say('Replace')}</button>
      ${open ? html`<div class="room">${pick()}</div>` : ''}</li>`;
  }

  /** What is hidden for an entity isn't hidden for the one that comes after it. */
  private ignoredHtml(entity: string) {
    const kinds = ignoredOf(this.before!, entity).map(hides);
    return kinds.length ? html`<p class="note">${
      say('What Home health ignores stays with the old one ({kinds}). “Replace an entity” can take it over.', { kinds: kinds.join(', ') })}</p>` : '';
  }

  private lampHtml(home: Home, lamp: { name: string; lights: string[] }, room: string) {
    const { hass } = this;
    const bulbs = lightMembers(hass, lamp.lights);
    const groups = Object.entries(hass.states ?? {}).filter(([id, state]) => {
      const inside = state?.attributes?.entity_id;
      return id.startsWith('light.') && Array.isArray(inside) && !lamp.lights.includes(id) && bulbs.some((bulb) => inside.includes(bulb));
    }).map(([id]) => entityName(hass, id));
    const apart = home.rooms.find(({ id }) => id === room)?.lightsApart ?? [];
    const own = lightMembers(hass, apart).some((id) => bulbs.includes(id));
    return html`<div class="room"><label>${say('Name')}<input name="name" .value=${live(lamp.name)} autocomplete="off"></label>
        <p>${say(own ? 'The room’s power button leaves it alone.' : 'It goes with the room’s power button.')}${
          groups.length ? html`<br>${say('In the groups {groups}', { groups: groups.join(', ') })}` : ''}</p></div>
      <ul class="entities">${lamp.lights.map((id) => this.entityHtml(id))}</ul>`;
  }

  private deviceHtml(id: string) {
    const set = this.draft.devices?.find((one) => one.id === id);
    if (!set) return '';
    const more = 'entities' in set && set.entities ? Object.values(set.entities) : [];
    return html`<ul class="entities">${[set.entity, ...more].filter((one): one is string => !!one).map((one) => this.entityHtml(one))}</ul>`;
  }

  /** What the settings have, and the plan doesn't. */
  private unplaced(home: Home) {
    const names = (lamps: readonly Pick<HomeLamp, 'name'>[]) => lamps.map(({ name }) => name);
    const drawn = new Set(home.floors.flatMap(({ rooms }) => rooms.map(({ id }) => id)));
    const lists: [string, string[]][] = [
      [say('Rooms'), names(home.rooms.filter(({ id }) => !drawn.has(id)))],
      [say('Lights'), report(this.hass, this.draft, home).notOnPlan.map((id) => entityName(this.hass, id))],
      [say('Devices'), names([...home.devices].filter((device) => !device.at && !devicesOf(home, 'person').includes(device as never)
        && !('line' in device && device.line) && !('opening' in device && device.opening)))],
    ];
    const some = lists.filter(([, list]) => list.length);
    return some.length ? html`<details><summary>${say('Not on the plan')} <b>${some.reduce((sum, [, list]) => sum + list.length, 0)}</b></summary>
      ${some.map(([title, list]) => html`<p><b>${title}:</b> ${list.join(', ')}</p>`)}
      <p>${say('An LLM can place them with you: it asks where they are, and measures.')}</p></details>` : '';
  }

  html() {
    const { home, picked, draft } = this;
    if (!home) return html`<p>${say('First mend the mistakes in the settings.')}</p>`;
    if (!home.floors.length) return html`<p>${say('This home has no floor plan. An LLM can draw one with you.')}</p>`;
    const lamp = this.lampAt(), { marks } = this;
    const mark = picked && marks.find((one) => keyOf(one.picked) === keyOf(picked));
    const about: Html | '' = !picked ? html`<p>${say('Tap a lamp or a device to see what stands for it.')}</p>`
      : 'device' in picked ? this.deviceHtml(picked.device) : lamp ? this.lampHtml(home, lamp, picked.room) : '';
    const floors = home.floors.map(({ name, id }, n) =>
      html`<button data-do="floor" data-floor=${n} aria-pressed=${n === this.floor}>${name || id}</button>`);
    return html`${home.floors.length > 1 ? html`<nav class="pick">${floors}</nav>` : ''}${this.drawing(home, marks)}
      ${markListHtml(marks, picked, this.find)}
      <section aria-live="polite">${mark ? html`<p>${aboutMark(mark)}</p>${closeHtml(closeTo(marks, mark, sizeOn(home.floors[mark.floor]!)))}` : ''}${
        about}</section>${this.unplaced(home)}${
      Object.keys(draft.plan?.floors[this.floor]?.rooms ?? {}).length ? '' : html`<p>${say('No room is drawn on this floor.')}</p>`}`;
  }
}
