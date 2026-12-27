// The form for the home's buttons: what each says and runs, where it shows, and their order.

import { say } from '../../core/say.ts';
import type { ActionSettings } from '../../home/settings.ts';
import { html, live } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { byEntityName, describeEntity, entitySelect, searchHtml } from './entities.ts';
import { DraftForm } from './form.ts';

const RUNS = /^(script|scene|button|input_button|switch|input_boolean)\./;
const ALL_OFF = 'lights-off';
/** The screens that buttons can be on. Without `show` a button is on all of them. */
const SCREENS = ['map', 'room-panel'] as const;

export class ButtonsForm extends DraftForm {
  readonly title = say('Buttons');
  private open: number | undefined;
  private query = '';

  protected override restarted() { this.open = undefined; }

  private get list() { return this.draft.actions ?? []; }
  private set list(actions: ActionSettings[]) {
    if (actions.length) this.draft.actions = actions;
    else delete this.draft.actions;
  }

  get lacks() { return this.list.some(({ name, run }) => !name?.trim() || !run) ? say('A button needs a name, and something to run.') : ''; }

  input(field: HTMLInputElement | HTMLSelectElement) {
    const { name, value } = field, button = this.list[this.open ?? -1];
    if (name === 'query') this.query = value;
    if (!button) return;
    if (name === 'name' || name === 'run') button[name] = value;
    else if (name === 'short' || name === 'icon') {
      if (value.trim()) button[name] = value.trim();
      else delete button[name];
    } else if (name === 'confirm') {
      if ((field as HTMLInputElement).checked) button.confirm = true;
      else delete button.confirm;
    } else if (name === 'show') {
      const now = SCREENS.filter((screen) => (screen === value ? (field as HTMLInputElement).checked : (button.show ?? SCREENS).includes(screen)));
      if (now.length === SCREENS.length) delete button.show;
      else button.show = now;
    }
  }

  act({ do: what, n }: DOMStringMap) {
    const i = Number(n), { list } = this;
    const put = (to: number) => {
      const moved = list.slice();
      moved.splice(to, 0, ...moved.splice(i, 1));
      this.list = moved;
    };
    switch (what) {
      case 'open': this.open = this.open === i ? undefined : i; break;
      case 'up': put(i - 1); this.open = undefined; break;
      case 'down': put(i + 1); this.open = undefined; break;
      case 'delete':
        this.list = list.filter((_, at) => at !== i);
        this.open = undefined;
        break;
      case 'add':
        this.list = [...list, { name: '', run: '' }];
        this.open = list.length;
        break;
      default:
    }
    this.query = '';
  }

  /** Where a button is not on every screen that it could be on, in words. */
  private where({ show, rooms }: ActionSettings) {
    if (show && !SCREENS.some((screen) => show.includes(screen))) return say('Hidden everywhere');
    return rooms && (show ?? SCREENS).includes('room-panel') ? say('Only the panels of {rooms}', { rooms: rooms.map((id) => {
      const { name, area } = this.draft.rooms[id] ?? {};
      return name ?? this.hass.areas?.[area ?? '']?.name ?? id;
    }).join(', ') }) : '';
  }

  private fields(button: ActionSettings, n: number) {
    const { hass, query } = this;
    const all = byEntityName(hass, Object.keys(hass.states ?? {}).filter((id) => RUNS.test(id)));
    const known = button.run && button.run !== ALL_OFF && !all.includes(button.run) ? [button.run, ...all] : all;
    const tick = (name: string, value: string, checked: boolean, text: string) =>
      html`<label class="tick"><input type="checkbox" name=${name} value=${value} .checked=${live(checked)}><span>${text}</span></label>`;
    const shows = button.show ?? SCREENS, where = this.where(button);
    return html`<div class="room">
      <label>${say('Name')}<input name="name" .value=${live(button.name)} autocomplete="off"></label>
      <label>${say('Shorter name for the map')}<input name="short" .value=${live(button.short ?? '')} placeholder=${button.name} autocomplete="off"></label>
      ${searchHtml(query, all.length)}
      <label>${say('What it runs')}${entitySelect(hass, {
        name: 'run', value: button.run, empty: say('Choose one'), groups: [['', known]], query,
        extra: html`<option value=${ALL_OFF} ?selected=${button.run === ALL_OFF}>${say('Every light off')}</option>`,
      })}</label>
      <label>${say('Icon')}<input name="icon" .value=${live(button.icon ?? '')} placeholder="mdi:…"
        autocapitalize="none" autocomplete="off" spellcheck="false"></label>
      ${tick('confirm', '', !!button.confirm, say('Needs a second tap'))}
      ${tick('show', 'map', shows.includes('map'), say('On the map'))}
      ${tick('show', 'room-panel', shows.includes('room-panel'), say('On the room panels'))}
      ${where ? html`<p class="note">${where}</p>` : ''}
      <nav class="btns"><button class="btn" data-do="up" data-n=${n} ?disabled=${!n}>${say('Earlier')}</button>
        <button class="btn" data-do="down" data-n=${n} ?disabled=${n === this.list.length - 1}>${say('Later')}</button>
        <button class="btn" data-do="delete" data-n=${n}>${say('Delete')}</button></nav></div>`;
  }

  html() {
    const { hass, list, open } = this;
    const about = (button: ActionSettings) =>
      [button.run === ALL_OFF ? say('Every light off') : button.run && describeEntity(hass, button.run), this.where(button)].filter(Boolean).join(' · ');
    return html`<div class="listed">${list.map((button, n) => html`<section><button class="btn wide" data-do="open" data-n=${n} aria-expanded=${open === n}>
        ${haIcon(button.icon ?? 'mdi:gesture-tap-button')}<span>${button.name || say('New button')}<small>${about(button)}</small></span>
        ${haIcon(`mdi:chevron-${open === n ? 'up' : 'down'}`)}</button>${open === n ? this.fields(button, n) : ''}</section>`)}
      <button class="btn" data-do="add">${say('Add a button')}</button></div>`;
  }
}
