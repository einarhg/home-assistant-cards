// The form for one room: its name, its area and what stands for its light, heating and readings. It keeps the room's ID, and everything that
// has no field here.

import { areaOf, isMissing, stateObj } from '../../core/ha.ts';
import { cap } from '../../core/text.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import { numberText, say } from '../../core/say.ts';
import type { RoomSettings, Settings } from '../../home/settings.ts';
import { html, live, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { TRAY } from '../../ui/panel.ts';
import { idFrom, roomForArea } from './draft.ts';
import type { SetupHass } from './inventory.ts';
import { same } from './merge.ts';
import { apartWith, lampsOfRoom, powerLightsCss, powerLightsHtml } from './power-lights.ts';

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

export class RoomEditor {
  readonly id: string;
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
      this.choices[key].sort((a, b) => this.nameOf(a).localeCompare(this.nameOf(b), undefined, { numeric: true }));
    }
  }

  input(key: string, value: string) {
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

  get needsName() { return !this.room.area && !this.room.name?.trim(); }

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

  private nameOf(id: string) { return String(stateObj(this.hass, id)?.attributes?.friendly_name ?? id); }

  /** What an entity says now, so that two with one name can be told apart, and one that is offline or gone from the others. */
  private says(id: string) {
    const entity = stateObj(this.hass, id);
    if (!entity) return say('Not in Home Assistant');
    const { state, attributes: a = {} } = entity;
    if (isMissing(state)) return say('Offline');
    if (id.startsWith('climate.')) return a.current_temperature == null ? '' : `${numberText(Number(a.current_temperature))}°`;
    if (state === 'on' || state === 'off') return say(state === 'on' ? 'On' : 'Off');
    return `${Number.isFinite(Number(state)) ? numberText(state) : cap(state)}${a.unit_of_measurement ? ` ${String(a.unit_of_measurement)}` : ''}`;
  }

  private describe(id: string) {
    const name = this.nameOf(id);
    return [name, this.says(id), name === id ? '' : id].filter(Boolean).join(' · ');
  }

  /** What the room has when nothing is picked. */
  private empty(key: Field) {
    const area = this.room.area ? this.hass.areas?.[this.room.area] : undefined;
    if (key === 'name' && this.room.area) return area ? say('As the area: {name}', { name: area.name }) : say('Use area');
    if (key !== 'temperature' && key !== 'humidity' || !this.room.area) return say('None');
    const sensor = area?.[OF_AREA[key]];
    return sensor ? say('As the area: {name}', { name: this.describe(sensor) }) : say('As the area: nothing is set there');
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

  private select(key: Entity | 'area', first: string, options: Html) {
    return html`<select name=${key}><option value="" ?selected=${!this.room[key]}>${first}</option>${options}</select>`;
  }

  private entitySelect(key: Entity) {
    const option = (id: string) => html`<option value=${id} ?selected=${this.room[key] === id}>${this.describe(id)}</option>`;
    const groups = this.groups(key);
    return this.select(key, this.empty(key), html`${groups.map(([title, ids]) =>
      (groups.length > 1 ? html`<optgroup label=${title}>${ids.map(option)}</optgroup>` : ids.map(option)))}`);
  }

  /** Two rooms may share a light. That is right for an open plan, and a surprise anywhere else. */
  private sharedWith() {
    const { light } = this.room;
    const others = Object.entries(this.source.rooms).filter(([id, room]) => light && id !== this.id && room.light === light);
    return others.map(([id, { name, area }]) => name ?? this.hass.areas?.[area ?? '']?.name ?? id).join(', ');
  }

  private changesHtml(names: ReturnType<typeof labels>) {
    const words = (key: Field, value: string | undefined) =>
      (value === undefined ? this.empty(key) : key === 'area' ? this.hass.areas?.[value]?.name ?? value : key === 'name' ? value : this.describe(value));
    return html`<strong>${say('Changes to review')}</strong>
      <ul>${this.fields.map((key) => html`<li>${names[key]} · ${words(key, this.original[key])} → ${words(key, this.room[key])}</li>`)}${
        this.moved.map(({ name, apart }) => html`<li>${say(apart ? '{name}: on its own' : '{name}: with the room’s power button', { name })}</li>`)}</ul>`;
  }

  form() {
    const names = labels(), { room, hass: { areas = {} } } = this;
    const shared = this.sharedWith(), { lamps } = this;
    const rows = Object.entries(areas).flatMap(([id, area]) => (area ? [[id, area.name] as const] : [])).sort(([, a], [, b]) => a.localeCompare(b));
    return html`<div class="room">
      ${rows.length ? html`<label>${names.area}${this.select('area', say('None'), html`${rows.map(([id, name]) =>
        html`<option value=${id} ?selected=${room.area === id}>${name}</option>`)}`)}</label>` : ''}
      <label>${names.name}<input name="name" .value=${live(room.name ?? '')}
        placeholder=${room.area ? this.empty('name') : nothing} ?required=${!room.area}></label>
      ${entities.filter((key) => this.choices[key].length).map((key) => html`<label>${names[key]}${this.entitySelect(key)}</label>`)}
      ${shared ? html`<p class="note">${say('The same light as {rooms}: a tap on one switches the other too.', { rooms: shared })}</p>` : ''}
      ${lamps ? powerLightsHtml(this.hass, lamps) : ''}
      <div role="status">${this.changed ? this.changesHtml(names) : ''}</div>
    </div>`;
  }
}

export const roomEditorCss = `
  .room{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin-top:16px}
  .room label{display:grid;gap:4px;min-width:0;grid-template-columns:minmax(0,1fr)}
  .room input,.room select{min-width:0;width:100%;height:46px;padding:0 10px;color:inherit;color-scheme:dark;
    font:inherit;background:${TRAY};border:1px solid #ffffff66;border-radius:10px}
  .room button{background:${TRAY};min-height:46px;border-radius:12px;overflow-wrap:anywhere}
  .room .note{margin:0;font-size:14px;color:#f8cf9c}
  ${powerLightsCss}
`;
