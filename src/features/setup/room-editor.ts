// The form for one room: its name, its area, and everything else that it can have. It keeps the room's ID, and a room can be taken out
// here, with all that names it.

import { powerPreview } from './preview.ts';
import { jump } from './page/reveal.ts';
import { Sections, topics } from './topics.ts';
import { areaOf } from '../../core/ha.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { lampsIn } from '../../devices/light/room-lights.ts';
import { say } from '../../core/say.ts';
import type { RoomSettings, Settings } from '../../home/settings.ts';
import { html, live, nothing } from '../../ui/html.ts';
import { idFrom, roomForArea } from './draft.ts';
import { describeEntity } from './entities.ts';
import { Fields } from './fields/fields.ts';
import { ROOM } from './fields/room-labels.ts';
import { changedPlaces, roomName } from './fields/words.ts';
import type { FormField, Keep, SetupForm } from './form.ts';
import type { SetupHass } from './inventory.ts';
import { differences, merge, same } from './merge.ts';
import type { Conflict } from './merge.ts';
import { apartWith, lampsOfRoom, powerLightsHtml } from './power-lights.ts';
import { withoutRoom } from './take-out.ts';

const entities = ['light', 'climate', 'temperature', 'humidity'] as const;
type Entity = typeof entities[number];
const FIELDS = ['area', 'name', ...entities] as const;
type Field = typeof FIELDS[number];
const withoutApart = ({ lights_apart: _, ...room }: RoomSettings): RoomSettings => room;
/** What isn't in FIELDS, and has a field all the same. */
const others = (room: RoomSettings) => Object.fromEntries(Object.entries(withoutApart(room)).filter(([key]) => !FIELDS.includes(key as Field)));
/** Which sensors of an area Home Assistant itself knows. */
const OF_AREA = { temperature: 'temperature_entity_id', humidity: 'humidity_entity_id' } as const;

export class RoomEditor implements SetupForm {
  get title() { return this.id ? roomName(this.source, this.hass.areas, this.id) : say('Add room'); }
  private off = false;
  refresh?: () => void;
  readonly sections = new Sections();
  readonly id: string;
  private original: RoomSettings;
  private room: RoomSettings;
  private source: Settings;
  /** The room goes, once this is saved. */
  private leaving = false;
  /** What somebody has chosen, also that there is none. The rest of a new room follows its area. */
  private readonly picked = new Set<string>();
  private readonly hass: SetupHass;
  private readonly fields: Fields;

  constructor(source: Settings, id: string, hass: SetupHass) {
    this.source = source;
    this.id = id || '';
    this.hass = hass;
    this.original = source.rooms[id] ?? {};
    this.room = { ...this.original };
    this.fields = new Fields({ hass, settings: () => this.withRoom(), change: (settings) => this.take(settings.rooms[this.savedId] ?? {}) });
  }

  review() { return this.leaving ? undefined : this.changesHtml(); }

  input(field: FormField) {
    const { name, value } = field;
    if (name === 'goes') this.goes(value.split(','), (field as HTMLInputElement).checked);
    else if (name === 'area' || name === 'name') this.set(name, value);
    else this.fields.input(field);
  }
  act(data: DOMStringMap) {
    if (data.do === 'topic') this.sections.selected = data.topic ?? '';
    else if (data.do === 'simulate') this.off = !this.off;
    else if (data.do === 'leave') this.leaving = !this.leaving;
    else this.fields.act(data);
  }
  takeFocus() { return this.fields.takeFocus(); }

  set(key: string, value: string) {
    const field = FIELDS.find((k) => k === key);
    if (!field || field === 'area' && value && !this.hass.areas?.[value]) return;
    const { [field]: _, ...room } = this.room;
    this.take(value ? { ...this.room, [field]: value } : room);
    if (field === 'area' && !this.id) this.suggest(value);
  }

  /** The room as somebody has changed it, and what of it is their choice now. */
  private take(room: RoomSettings) {
    for (const key of FIELDS) if (key !== 'area' && room[key] !== this.room[key]) this.picked.add(key);
    this.room = room;
  }

  /** Takes a lamp out of what the room's power button switches, or puts it back. */
  goes(lights: string[], goes: boolean) {
    const apart = apartWith(this.hass, this.room.lights_apart ?? [], lights, goes), { lights_apart: _, ...room } = this.room;
    this.room = apart.length ? { ...room, lights_apart: apart } : room;
  }

  /** The lamps that go with the button now and didn't before, or the other way round. */
  private get moved() {
    const row = this.lamps;
    if (!row) return [];
    const were = new Set(lightMembers(this.hass, this.original.lights_apart ?? []));
    const was = (lights: string[]) => lightMembers(this.hass, lights).some((bulb) => were.has(bulb));
    return lampsIn(row).map((lamp) => ({ ...lamp, apart: row.apart.includes(lamp) })).filter(({ lights, apart }) => apart !== was(lights));
  }

  private get lamps() { return this.room.light || this.room.more_lights || this.id ? lampsOfRoom(this.hass, this.withRoom(), this.savedId) : undefined; }

  /**
   * A new room gets what its area has, where nobody has picked anything, and nothing stays of the area that was chosen before. It shows
   * among the changes, like whatever is picked by hand.
   */
  private suggest(area: string) {
    const guess = roomForArea(this.hass, area), { light } = this.room, room = { ...this.room };
    for (const key of entities) {
      if (this.picked.has(key)) continue;
      if (guess?.[key]) room[key] = guess[key];
      else delete room[key];
    }
    // Its ticks were for the lamps of the other light.
    if (room.light !== light) delete room.lights_apart;
    this.room = room;
  }

  private get changedFields() { return FIELDS.filter((k) => this.room[k] !== this.original[k]); }

  /** Somebody else took the room out of the settings, and nothing here is to bring it back. */
  private get gone() { return !!this.id && !this.source.rooms[this.id] && !this.changed; }

  get missingPath() { return this.gone ? '' : 'rooms/' + this.savedId + '/name'; }
  get lacks() {
    if (this.gone) return say('This room is no longer in the settings.');
    return this.leaving || this.room.area || this.room.name?.trim() ? '' : say('Enter a room name to save.');
  }

  get changed() {
    const { room, original } = this;
    return this.leaving || this.changedFields.length > 0 || !same(room.lights_apart, original.lights_apart) || differences(others(original),
      others(room)).length > 0;
  }

  /** The ID it has once it is saved. */
  get savedId() { return this.id || idFrom(this.room.name ?? this.hass.areas?.[this.room.area ?? '']?.name ?? '', new Set(Object.keys(this.source.rooms))); }

  private withRoom(room = this.room): Settings {
    return { ...this.source, rooms: { ...this.source.rooms, [this.savedId]: { ...room } } };
  }
  settings() {
    if (this.gone) return this.source;
    return this.leaving ? withoutRoom(this.source, this.id) : this.withRoom();
  }

  startFrom(source: Settings, keep?: Keep): Conflict[] {
    const { id, original, room } = this, theirs = source.rooms[id], path = `rooms.${id}`;
    if (id && this.leaving) {
      // Compare the whole effect of removal, including new links and edits to the drawing.
      const removed = (value: Settings) => differences(value, withoutRoom(value, id));
      const changed = theirs && !same(removed(this.source), removed(source));
      if (changed && !keep) return [{ path, mine: undefined, theirs }];
      this.leaving = !!theirs && !(changed && keep === 'theirs');
      this.original = theirs ?? {};
      this.room = { ...this.original };
    } else if (id) {
      const { settings, conflicts } = theirs ? merge(withoutApart(original), withoutApart(room), withoutApart(theirs), keep, path)
        : { settings: keep === 'mine' ? room : {}, conflicts: this.changed ? [{ path, mine: room, theirs }] : [] };
      if (conflicts.length && !keep) return conflicts;
      this.original = theirs ?? {};
      this.room = { ...settings as RoomSettings };
      if (theirs) this.tickAgain(theirs.lights_apart, original.lights_apart, room.lights_apart);
    }
    this.source = source;
    this.fields.clear();
    return [];
  }

  /** The ticks that were changed here, on top of the ones there are now. Each light is a choice of its own. */
  private tickAgain(now: string[] | undefined, had: string[] = [], has: string[] = []) {
    if (now) this.room = { ...this.room, lights_apart: now };
    const before = lightMembers(this.hass, had), after = lightMembers(this.hass, has);
    this.goes(before.filter((id) => !after.includes(id)), true);
    this.goes(after.filter((id) => !before.includes(id)), false);
  }

  /** What the room has when nothing is picked. */
  private empty(key: Field) {
    const area = this.room.area ? this.hass.areas?.[this.room.area] : undefined;
    if (key === 'name' && this.room.area) return area ? say('As the area: {name}', { name: area.name }) : say('Use area');
    if (key !== 'temperature' && key !== 'humidity' || !this.room.area) return say('None');
    const sensor = area?.[OF_AREA[key]];
    return sensor ? say('As the area: {name}', { name: describeEntity(this.hass, sensor) }) : say('As the area: nothing is set there');
  }

  /** A note says when Home Assistant has an entity in another area: right for an open plan, a mistake anywhere else. */
  private elsewhere(key: Entity) {
    const { hass, room, room: { [key]: value } } = this, area = value ? areaOf(hass, value) : undefined;
    const name = room.area && area && area !== room.area ? hass.areas?.[area]?.name : '';
    return name ? html`<p class="note">${say('In Home Assistant this is in another area: {area}.', { area: name })}</p>` : '';
  }

  /** Two rooms may share a light. That is right for an open plan, and a surprise anywhere else. */
  private sharedWith() {
    const { light } = this.room;
    const rooms = Object.entries(this.source.rooms).filter(([id, room]) => light && id !== this.id && room.light === light);
    return rooms.map(([id, { name, area }]) => name ?? this.hass.areas?.[area ?? '']?.name ?? id).join(', ');
  }

  private changesHtml() {
    const words = (key: Field, value: string | undefined) =>
      (value === undefined ? this.empty(key) : key === 'area' ? this.hass.areas?.[value]?.name ?? value
        : key === 'name' ? value : describeEntity(this.hass, value));
    const { original, room, hass, savedId } = this, settings = this.withRoom();
    const extra = differences({ rooms: { [savedId]: others(original) } }, { rooms: { [savedId]: others(room) } });
    const more = changedPlaces(settings, hass, extra, 1);
    const moved = this.moved;
    return html`<details class="changes" ?open=${this.changedFields.some(key => !room[key]) || extra.some(one => one.after === undefined)}>
      <summary>${say('Changes to review')} <b>${this.changedFields.length + moved.length + more.length}</b></summary><div role="status">
      <ul>${this.changedFields.map(key => {
        const description = `${say(ROOM[key].name)} · ${words(key, original[key])} → ${words(key, room[key])}`;
        return html`<li>${jump('rooms/' + savedId + '/' + key, description)}</li>`;
      })}${
        moved.map(({ name, apart, lights }) => html`<li><button class="row" data-do="topic" data-topic="lights" data-lamp=${lights.join(',')}>
          ${say(apart ? '{name}: on its own' : '{name}: with the room’s power button', { name })}</button></li>`)}${
        more.map(({ name, before, after }, n) => html`<li>${jump(extra[n]!.steps.join('/'), name)}
          · ${before === undefined && after === undefined ? say('changed')
          : `${before ?? '…'} → ${after ?? '…'}`}</li>`)}</ul></div></details>`;
  }

  private leavingHtml() {
    const { room, id, hass } = this;
    return html`<div class="room"><div class="gone"><strong>${say('{name} goes from the settings',
      { name: room.name ?? hass.areas?.[room.area ?? '']?.name ?? id })}</strong>
      <p>${say('Also removes it from the plan. Its devices stay.')}</p>
      <button class="btn" data-do="leave">${say('Keep the room')}</button></div></div>`;
  }

  html() {
    if (this.leaving) return this.leavingHtml();
    const { room, lamps, id, hass: { areas = {} } } = this, shared = this.sharedWith();
    const rows = Object.entries(areas).flatMap(([id, area]) => (area ? [[id, area.name] as const] : [])).sort(([, a], [, b]) => a.localeCompare(b));
    const notes = Object.fromEntries(entities.map((key) => [key, this.elsewhere(key)]));
    const empty = { temperature: this.empty('temperature'), humidity: this.empty('humidity') };
    const part = (...only: string[]) => this.fields.html(`rooms/${this.savedId}`, { only, notes, empty });
    if (shared) notes.light = html`${notes.light}<p class="note">${say('The same light as {rooms}: a tap on one switches the other too.',
      { rooms: shared })}</p>`;
    const details = html`
      ${rows.length ? html`<label>${say(ROOM.area.name)}<select name="area">
        <option value="" ?selected=${!room.area}>${say('None')}</option>${rows.map(([id, name]) =>
          html`<option value=${id} ?selected=${room.area === id}>${name}</option>`)}</select></label>` : ''}
      <label>${say(ROOM.name.name)}<input name="name" .value=${live(room.name ?? '')}
        placeholder=${room.area ? this.empty('name') : nothing} ?required=${!room.area}></label>
      ${part('icon', 'outdoor', 'roofed', 'railing_height')}
      ${id ? html`<button class="btn" data-do="leave">${say('Take the room out')}</button>` : ''}`;
    const summary = lamps ? say('{n} of {total} with room power', { n: lamps.lamps.length, total: lampsIn(lamps).length }) : '';
    return html`<div class="room">${this.sections.html(topics.rooms, ({ id, keys }) => {
      if (id === 'details') return details;
      if (id === 'lights') {
        const toggle = (lights: string) => {
          this.goes(lights.split(','), !!lamps?.apart.some(lamp => lamp.lights.join() === lights));
          this.refresh?.();
        };
        const preview = lamps && this.sections.selected === 'lights' ? powerPreview(this.withRoom(), this.hass, lamps, this.off, toggle) : '';
        return html`<div class="power">${preview}${lamps ? powerLightsHtml(this.hass, lamps) : ''}</div>
          ${part('light', 'more_lights', 'favourite_scenes', 'scenes')}`;
      }
      return part(...keys);
    }, { details: this.title, lights: summary, alarm: room.alarm ? say('Configured') : say('Set it up') })}
      </div>`;
  }
}
