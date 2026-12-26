import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { RoomSettings, Settings } from '../../home/settings.ts';
import { html, live } from '../../ui/html.ts';
import { TRAY } from '../../ui/panel.ts';
import { idFrom } from './draft.ts';

const entities = ['light', 'climate', 'temperature', 'humidity'] as const;
type Entity = typeof entities[number];
const labels = () => ({
  name: say('Room name'), light: say('Light or switch'), climate: say('Thermostat'),
  temperature: say('Temperature'), humidity: say('Humidity'),
});

/** One room at a time. Keep the original ID, area defaults and anything outside the form. */
export class RoomEditor {
  private readonly original: RoomSettings;
  private readonly room: RoomSettings;
  private readonly choices: Record<Entity, string[]>;
  private readonly source: Settings;
  private readonly id: string;
  private readonly hass: HassStates;

  constructor(source: Settings, id: string, hass: HassStates) {
    this.source = source;
    this.id = id;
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
      this.choices[key].sort();
    }
  }

  input(key: string, value: string) {
    const field = key === 'name' ? key : entities.find((k) => k === key);
    if (!field) return;
    if (value) this.room[field] = value;
    else delete this.room[field];
  }

  private get fields() {
    return (['name', ...entities] as const).filter((k) => this.room[k] !== this.original[k]);
  }

  get needsName() { return !this.room.area && !this.room.name?.trim(); }

  get changed() { return !!this.fields.length; }

  settings() {
    const id = this.id || idFrom(this.room.name ?? '', new Set(Object.keys(this.source.rooms)));
    return { ...this.source, rooms: { ...this.source.rooms, [id]: { ...this.room } } };
  }

  form() {
    const names = labels();
    const option = (key: Entity, id: string) => {
      const name = this.hass.states?.[id]?.attributes?.friendly_name;
      return html`<option value=${id} ?selected=${this.room[key] === id}>${name ? `${name} (${id})` : id}</option>`;
    };
    const empty = (key: Entity | 'name') => this.room.area && key !== 'light' && key !== 'climate' ? say('Use area') : say('None');
    return html`<div class="room">
      <label>${names.name}<input name="name" .value=${live(this.room.name ?? '')}
        placeholder=${this.room.area ? say('Use area') : ''} ?required=${!this.room.area}></label>
      ${entities.filter((key) => this.choices[key].length).map((key) => html`<label>${names[key]}<select name=${key}
        ><option value="" ?selected=${!this.room[key]}>${empty(key)}</option>
          ${this.choices[key].map((id) => option(key, id))}</select></label>`)}
      <div role="status">${this.changed ? html`<strong>${say('Changes to review')}</strong>
        <ul>${this.fields.map((key) => html`<li>${names[key]} · ${this.original[key] ?? empty(key)} → ${this.room[key] ?? empty(key)}</li>`)}</ul>` : ''}</div>
    </div>`;
  }
}

export const roomEditorCss = `
  .room{display:grid;grid-template-columns:minmax(0,1fr);gap:14px;margin-top:16px}
  .room label{display:grid;gap:4px;min-width:0;grid-template-columns:minmax(0,1fr)}
  .room input,.room select{min-width:0;width:100%;height:46px;padding:0 10px;color:inherit;color-scheme:dark;
    font:inherit;background:${TRAY};border:1px solid #ffffff66;border-radius:10px}
  .room button{background:${TRAY};min-height:46px;border-radius:12px;overflow-wrap:anywhere}
`;
