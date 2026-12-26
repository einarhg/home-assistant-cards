// The form for one room: its name, its area and what stands for its light, heating and readings. It keeps the room's ID, and everything that
// has no field here.

import { areaOf } from '../../core/ha.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import { say } from '../../core/say.ts';
import type { RoomSettings, Settings } from '../../home/settings.ts';
import { html, live, nothing } from '../../ui/html.ts';
import { idFrom, roomForArea } from './draft.ts';
import { describeEntity, entityName, entitySelect, searchHtml } from './entities.ts';
import type { SetupForm } from './form.ts';
import type { SetupHass } from './inventory.ts';
import { same } from './merge.ts';
import { apartWith, lampsOfRoom, powerLightsHtml } from './power-lights.ts';

const entities = ['light', 'climate', 'temperature', 'humidity'] as const;
type Entity = typeof entities[number];
const FIELDS = ['area', 'name', ...entities] as const;
type Field = typeof FIELDS[number];
const labels = () => ({
  area: say('Area in Home Assistant'), name: say('Room name'), light: say('Light or switch'), climate: say('Thermostat'),
  temperature: say('Temperature'), humidity: say('Humidity'),
});
/** Which sensors of an area Home Assistant itself knows. */
const OF_AREA = { temperature: 'temperature_entity_id', humidity: 'humidity_entity_id' } as const;

export class RoomEditor implements SetupForm {
  readonly title = say('Rooms');
  readonly reviews = true;
  readonly id: string;
  private query = '';
  private original: RoomSettings;
  private room: RoomSettings;
  private source: Settings;
  private readonly choices: Record<Entity, string[]>;
  private readonly hass: SetupHass;

  constructor(source: Settings, id: string, hass: SetupHass) {
    this.source = source;
    this.id = id || '';
    this.hass = hass;
    this.original = source.rooms[id] ?? {};
    this.room = { ...this.original };
    this.choices = { light: [], climate: [], temperature: [], humidity: [] };
    for (const [id, state] of Object.entries(hass.states ?? {})) {
      const domain = id.split('.')[0], kind = state?.attributes?.device_class;
      if (domain === 'light' || domain === 'switch') this.choices.light.push(id);
      if (domain === 'climate') this.choices.climate.push(id);
      if (domain === 'sensor' && (kind === 'temperature' || kind === 'humidity')) this.choices[kind].push(id);
    }
    for (const key of entities) {
      const current = this.room[key];
      if (current && !this.choices[key].includes(current)) this.choices[key].push(current);
      this.choices[key].sort((a, b) => entityName(hass, a).localeCompare(entityName(hass, b), undefined, { numeric: true }));
    }
  }

  input(field: HTMLInputElement | HTMLSelectElement) {
    const { name, value } = field;
    if (name === 'query') this.query = value;
    else if (name === 'goes') this.goes(value.split(','), (field as HTMLInputElement).checked);
    else this.set(name, value);
  }

  set(key: string, value: string) {
    const field = FIELDS.find((k) => k === key);
    if (!field || field === 'area' && value && !this.hass.areas?.[value]) return;
    if (value) this.room[field] = value;
    else delete this.room[field];
    if (field === 'area' && value && !this.id) this.suggest(value);
  }

  /** Takes a lamp out of what the room's power button switches, or puts it back. */
  goes(lights: string[], goes: boolean) {
    const apart = apartWith(this.hass, this.room.lights_apart ?? [], lights, goes);
    if (apart.length) this.room.lights_apart = apart;
    else delete this.room.lights_apart;
  }

  /** The lamps that go with the button now and didn't before, or the other way round. */
  private get moved() {
    const row = this.lamps;
    if (!row) return [];
    const were = new Set(lightMembers(this.hass, this.original.lights_apart ?? []));
    const was = (lights: string[]) => lightMembers(this.hass, lights).some((bulb) => were.has(bulb));
    return lampsIn(row).map((lamp) => ({ ...lamp, apart: row.apart.includes(lamp) })).filter(({ lights, apart }) => apart !== was(lights));
  }

  private get lamps() { return this.room.light || this.room.more_lights || this.id ? lampsOfRoom(this.hass, this.settings(), this.savedId) : undefined; }

  /** A new room gets what its area has, where nobody has picked anything. It shows among the changes, like whatever is picked by hand. */
  private suggest(area: string) {
    const guess = roomForArea(this.hass, area);
    for (const key of entities) if (!this.room[key] && guess?.[key]) this.room[key] = guess[key];
  }

  private get fields() {
    return FIELDS.filter((k) => this.room[k] !== this.original[k]);
  }

  get lacks() { return this.room.area || this.room.name?.trim() ? '' : say('Enter a room name to save.'); }

  get changed() { return this.fields.length > 0 || !same(this.room.lights_apart, this.original.lights_apart); }

  /** The ID it has once it is saved. */
  get savedId() { return this.id || idFrom(this.room.name ?? this.hass.areas?.[this.room.area ?? '']?.name ?? '', new Set(Object.keys(this.source.rooms))); }

  settings() {
    return { ...this.source, rooms: { ...this.source.rooms, [this.savedId]: { ...this.room } } };
  }

  /** Somebody else saved meanwhile: what was changed here goes on top of what there is now. */
  startFrom(source: Settings) {
    const changes = this.fields.map((key) => [key, this.room[key]] as const);
    const [had = [], has = []] = [this.original.lights_apart, this.room.lights_apart];
    this.source = source;
    this.original = source.rooms[this.id] ?? {};
    this.room = { ...this.original };
    for (const [key, value] of changes) {
      if (value === undefined) delete this.room[key];
      else this.room[key] = value;
    }
    this.goes(had.filter((id) => !has.includes(id)), true);
    this.goes(has.filter((id) => !had.includes(id)), false);
  }

  /** What the room has when nothing is picked. */
  private empty(key: Field) {
    const area = this.room.area ? this.hass.areas?.[this.room.area] : undefined;
    if (key === 'name' && this.room.area) return area ? say('As the area: {name}', { name: area.name }) : say('Use area');
    if (key !== 'temperature' && key !== 'humidity' || !this.room.area) return say('None');
    const sensor = area?.[OF_AREA[key]];
    return sensor ? say('As the area: {name}', { name: describeEntity(this.hass, sensor) }) : say('As the area: nothing is set there');
  }

  /** What is in the room's area first, then the rest. Switches come after the lights: few of them are one. */
  private groups(key: Entity): [title: string, ids: string[]][] {
    const { area } = this.room;
    const isHere = (id: string) => !!area && areaOf(this.hass, id) === area;
    const isSwitch = (id: string) => id.startsWith('switch.');
    const all = this.choices[key];
    const [here, rest] = [all.filter(isHere), all.filter((id) => !isHere(id))];
    const parts: [string, string[]][] = [
      [this.hass.areas?.[area ?? '']?.name ?? '', here], [say(here.length ? 'Elsewhere' : 'Lights'), rest.filter((id) => !isSwitch(id))],
      [say('Switches'), rest.filter(isSwitch)],
    ];
    return parts.filter(([, ids]) => ids.length);
  }

  private entitySelect(key: Entity) {
    return entitySelect(this.hass, { name: key, value: this.room[key], empty: this.empty(key), groups: this.groups(key), query: this.query });
  }

  /** Two rooms may share a light. That is right for an open plan, and a surprise anywhere else. */
  private sharedWith() {
    const { light } = this.room;
    const others = Object.entries(this.source.rooms).filter(([id, room]) => light && id !== this.id && room.light === light);
    return others.map(([id, { name, area }]) => name ?? this.hass.areas?.[area ?? '']?.name ?? id).join(', ');
  }

  private changesHtml(names: ReturnType<typeof labels>) {
    const words = (key: Field, value: string | undefined) =>
      (value === undefined ? this.empty(key) : key === 'area' ? this.hass.areas?.[value]?.name ?? value
        : key === 'name' ? value : describeEntity(this.hass, value));
    return html`<strong>${say('Changes to review')}</strong>
      <ul>${this.fields.map((key) => html`<li>${names[key]} · ${words(key, this.original[key])} → ${words(key, this.room[key])}</li>`)}${
        this.moved.map(({ name, apart }) => html`<li>${say(apart ? '{name}: on its own' : '{name}: with the room’s power button', { name })}</li>`)}</ul>`;
  }

  html() {
    const names = labels(), { room, hass: { areas = {} } } = this;
    const shared = this.sharedWith(), { lamps } = this;
    const rows = Object.entries(areas).flatMap(([id, area]) => (area ? [[id, area.name] as const] : [])).sort(([, a], [, b]) => a.localeCompare(b));
    return html`<div class="room">
      ${rows.length ? html`<label>${names.area}<select name="area">
        <option value="" ?selected=${!room.area}>${say('None')}</option>${rows.map(([id, name]) =>
          html`<option value=${id} ?selected=${room.area === id}>${name}</option>`)}</select></label>` : ''}
      <label>${names.name}<input name="name" .value=${live(room.name ?? '')}
        placeholder=${room.area ? this.empty('name') : nothing} ?required=${!room.area}></label>
      ${searchHtml(this.query, Math.max(...entities.map((key) => this.choices[key].length)))}
      ${entities.filter((key) => this.choices[key].length).map((key) => html`<label>${names[key]}${this.entitySelect(key)}</label>`)}
      ${shared ? html`<p class="note">${say('The same light as {rooms}: a tap on one switches the other too.', { rooms: shared })}</p>` : ''}
      ${lamps ? powerLightsHtml(this.hass, lamps) : ''}
      <div role="status">${this.changed ? this.changesHtml(names) : ''}</div>
    </div>`;
  }
}
