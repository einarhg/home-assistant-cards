// The form that puts another entity in the place of one, everywhere in the settings: a sensor that broke, or a light that got
// another name in Home Assistant. What is most like the old one is first.

import { areaOf, stateObj } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import type { Settings } from '../../home/settings.ts';
import { usedEntities } from '../../home/used.ts';
import { html } from '../../ui/html.ts';
import { byEntityName, describeEntity, entitySelect, found, searchHtml } from './entities.ts';
import type { EntityGroup } from './entities.ts';
import { DraftForm } from './form.ts';
import type { SetupHass } from './inventory.ts';
import { pathsOf, placeHtml, placeOf, replaceEntity } from './places.ts';

/** Nothing in its place. */
const NONE = '-';
const domainOf = (id: string) => id.split('.')[0]!;
/** A plug or a wall switch can be a light. */
const ALIKE: Readonly<Record<string, readonly string[]>> = {
  light: ['light', 'switch'], switch: ['switch', 'light'], button: ['button', 'input_button', 'script'],
};
/** What a sensor measures, as far as its name or its place in the settings says when Home Assistant doesn't know it any more. */
const MEASURES = ['temperature', 'humidity', 'battery', 'power', 'motion', 'occupancy', 'door', 'smoke', 'moisture'];
const wordsOf = (text: string) => new Set(text.toLowerCase().split(/[^\p{L}\d]+/u).filter((word) => word.length > 1));

/** What could take the place of an entity, the most likely first, and how many of them are. */
export function candidates(hass: SetupHass, settings: Settings, entity: string) {
  const classOf = (id: string) => stateObj(hass, id)?.attributes?.device_class as string | undefined;
  const paths = pathsOf(settings, entity);
  const domain = domainOf(entity);
  const sensor = /sensor$/.test(domain);
  const measures = sensor ? classOf(entity) ?? MEASURES.find((word) => `${entity} ${paths.join(' ')}`.includes(word)) : undefined;
  const areas = new Set(paths.map((path) => settings.rooms[placeOf(settings, path).room ?? '']?.area).filter((area) => area));
  const like = wordsOf(`${domain === entity ? '' : entity.split('.')[1]} ${stateObj(hass, entity)?.attributes?.friendly_name ?? ''}`);
  const fits = Object.keys(hass.states ?? {}).filter((id) => id !== entity && (ALIKE[domain] ?? [domain]).includes(domainOf(id)) && !hass.entities?.[id]?.hidden
    && (!measures || classOf(id) === measures));
  const score = (id: string) => (areas.has(areaOf(hass, id) ?? undefined) ? 3 : 0)
    + [...wordsOf(`${id.split('.')[1]} ${stateObj(hass, id)?.attributes?.friendly_name ?? ''}`)].filter((word) => like.has(word)).length;
  const rated = byEntityName(hass, fits).map((id) => ({ id, score: score(id) })).sort((a, b) => b.score - a.score);
  return { likely: rated.filter(({ score }) => score > 1).slice(0, 6).map(({ id }) => id), all: byEntityName(hass, fits) };
}

export class ReplaceForm extends DraftForm {
  readonly title = say('Replace an entity');
  private entity: string;
  private by = '';
  private query = '';

  constructor(source: Settings, hass: SetupHass, entity = '') {
    super(source, hass);
    this.entity = entity;
  }

  private apply() {
    this.draft = this.entity && this.by ? replaceEntity(this.source, this.entity, this.by === NONE ? undefined : this.by) : this.source;
  }

  override startFrom(source: Settings) {
    this.source = source;
    this.apply();
  }

  input({ name, value }: HTMLInputElement | HTMLSelectElement) {
    if (name === 'query') this.query = value;
    else if (name === 'entity') [this.entity, this.by] = [value, ''];
    else if (name === 'by') this.by = value;
    this.apply();
  }

  /** What is gone or doesn't answer is most likely what somebody wants to replace. */
  private get used(): EntityGroup[] {
    const { hass, source } = this;
    const all = byEntityName(hass, [...usedEntities(source).keys()]);
    const gone = all.filter((id) => !stateObj(hass, id)), away = all.filter((id) => stateObj(hass, id)?.state === 'unavailable');
    const others = all.filter((id) => !gone.includes(id) && !away.includes(id));
    return [[say('Not in Home Assistant'), gone], [say('Offline now'), away], [say('The others'), others]];
  }

  html() {
    const { hass, source, entity, by, query } = this;
    const { likely, all } = entity ? candidates(hass, source, entity) : { likely: [], all: [] };
    const others = all.filter((id) => !likely.includes(id));
    const places = entity ? pathsOf(source, entity).map((path) => placeHtml(placeOf(source, path, hass.areas))) : [];
    const none = html`<option value=${NONE} ?selected=${by === NONE}>${say('Nothing: take it out')}</option>`;
    const matches = query && !all.some((id) => found(hass, id, query));
    return html`<div class="room">
      <label>${say('Entity to replace')}${entitySelect(hass, { name: 'entity', value: entity, empty: say('Choose one'), groups: this.used })}</label>
      ${entity ? html`<div><strong>${sayCount(places.length, 'It is in {n} place|It is in {n} places')}</strong>
          <ul>${places.map((place) => html`<li>${place}</li>`)}</ul></div>
        ${searchHtml(query, all.length)}
        <label>${say('Put in its place')}${entitySelect(hass, {
          name: 'by', value: by === NONE ? '' : by, empty: say('Choose one'), extra: none, query,
          groups: [[say('Most like it'), likely], [say('The others'), others]],
        })}</label>
        ${matches ? html`<p class="note">${say('Nothing like it has that name.')}</p>` : ''}
        ${by === NONE ? html`<p class="note">${say('What is nothing without it goes too, such as a lamp without a light.')}</p>` : ''}
        ${by && by !== NONE ? html`<p>${describeEntity(hass, entity)} → ${describeEntity(hass, by)}</p>` : ''}` : ''}
    </div>`;
  }
}
