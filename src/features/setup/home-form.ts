// The forms for the home as a whole: its languages, weather and tabs, the order of its rooms, and the lights for films.

import { filmPreview } from './preview.ts';
import type { Phase } from './preview.ts';
import type { FormField } from './form.ts';
import { homeTopics, Sections, topics } from './topics.ts';
import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { GUIDE } from '../../ui/trouble.ts';
import { withIds } from './draft.ts';
import { DraftForm } from './form.ts';
import { builtIns } from './fields/choices.ts';
import { valueAt } from './fields/paths.ts';
import { roomNames } from './fields/words.ts';

export class HomeForm extends DraftForm {
  readonly title = say('General');
  readonly sections = new Sections();
  override act(data: DOMStringMap) {
    if (data.do === 'topic') this.sections.selected = data.topic ?? '';
    else super.act(data);
  }
  override input(field: FormField) {
    super.input(field);
    // Another kind of device has other modules to start from.
    const at = /^(home\/adapters\/\d+)\/kind$/.exec(field.name)?.[1], base = at && valueAt(this.draft, `${at}/base`);
    if (base && !builtIns(valueAt(this.draft, field.name)).some(({ id }) => id === base)) this.fields.set(`${at}/base`, undefined);
  }
  html() { return this.sections.html(homeTopics(this.draft), ({ keys }) => this.fields.html('home', { only: keys })); }
}

export class OrderForm extends DraftForm {
  readonly title = say('Order of the rooms');

  override act({ do: what, n }: DOMStringMap) {
    if (what !== 'up' && what !== 'down') return;
    const rooms = Object.entries(this.draft.rooms), from = Number(n);
    rooms.splice(from + (what === 'up' ? -1 : 1), 0, ...rooms.splice(from, 1));
    this.draft = { ...this.draft, rooms: Object.fromEntries(rooms) };
  }

  html() {
    const rooms = roomNames(this.draft, this.hass.areas);
    return html`<p>${say('In this order the rooms are in every list.')}</p><div class="room"><div class="rows order">${rooms.map(({ name }, n) => html`<div>
      <span>${name}</span><button class="btn round" data-do="up" data-n=${n} ?disabled=${!n} aria-label=${say('{name}: earlier', { name })}>${
        haIcon('mdi:arrow-up')}</button>
      <button class="btn round" data-do="down" data-n=${n} ?disabled=${n === rooms.length - 1} aria-label=${say('{name}: later', { name })}>${
        haIcon('mdi:arrow-down')}</button></div>`)}</div></div>`;
  }
}

export class FilmsForm extends DraftForm {
  readonly lighting = true;
  private phase: Phase = 'film';

  override input(field: FormField) {
    if (field.dataset.level === undefined) return super.input(field);
    const lamp = this.draft.films?.lamps?.[Number(field.dataset.level)];
    if (lamp) lamp[this.phase] = Number(field.value);
  }
  readonly title = say('Movie night');
  /** What plays the film is enough for a menu, and so are lights for it. */
  get lacks() {
    const { films } = this.draft;
    return films && !films.player && !films.lamps?.length ? say('Choose what plays the film, or the lights for it.') : '';
  }
  get missingPath() { return this.lacks && 'films/player'; }

  override act(data: DOMStringMap) {
    if (data.do === 'phase') this.phase = data.phase === 'film' ? 'film' : 'intermission';
    else if (data.do === 'start') this.draft = { ...this.draft, films: {} };
    else if (data.do === 'end') {
      const { films: _, ...others } = this.draft;
      this.draft = others;
    } else super.act(data);
  }

  /** A group gets its ID from its name, and keeps it: the levels that somebody changed are kept by it. */
  override settings() {
    const { films } = this.draft;
    return films?.lamps ? { ...this.draft, films: { ...films, lamps: withIds(films.lamps) } } : this.draft;
  }

  html() {
    const guide = GUIDE.replace('docs/setup.md', 'home-assistant/README.md');
    const about = html`<p>${say('A menu for films: what is on, with its controls. That takes only the player.')}</p>
      <p>${say('With lights it also dims them, raises them in a break, and brings them back.')}
      ${say('A script in Home Assistant does that. A blueprint makes it:')} <a href=${guide} target="_blank" rel="noreferrer">${
        say('the blueprints')}</a>.</p>`;
    if (!this.draft.films) return html`${about}<nav class="btns"><button class="btn" data-do="start">${say('Set it up')}</button></nav>`;
    return html`${filmPreview(this.settings(), this.hass, this.phase)}${about}<div class="room">
      ${topics.films.map(({ title, keys, id }) => html`<section data-group-id=${id} class="room"><h3>${say(title)}</h3>
        ${this.fields.html('films', { only: keys })}</section>`)}
      <nav class="btns"><button class="btn" data-do="end">${
      say('Take the films out')}</button></nav></div>`;
  }
}
