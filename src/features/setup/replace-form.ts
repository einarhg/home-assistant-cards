// The form that puts another entity in the place of one, everywhere in the settings: a sensor that broke, or a light that got
// another name in Home Assistant. What is most like the old one is first.

import { areaOf, stateObj } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import type { Settings } from '../../home/settings.ts';
import { usedEntities } from '../../home/used.ts';
import { html } from '../../ui/html.ts';
import { optionHtml } from '../../ui/option.ts';
import { byEntityName, describeEntity, entitySelect, found, searchHtml } from './entities.ts';
import type { EntityGroup } from './entities.ts';
import { DraftForm } from './form.ts';
import type { FormField } from './form.ts';
import type { SetupHass } from './inventory.ts';
import { hides } from './ignored-form.ts';
import { rolesOf } from './fields/device-parts.ts';
import { pathOf } from './fields/paths.ts';
import { deviceName, placeName } from './fields/words.ts';
import { ignoredOf, pathsOf, placeOf, withReplaced } from './places.ts';
import { entitiesIn, mixedIn } from './replace-device.ts';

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
  const required = (settings.devices ?? []).flatMap(device => {
    if (!('entities' in device)) return [];
    const roles = rolesOf(device, settings);
    return Object.entries(device.entities ?? {}).flatMap(([role, id]) => id === entity && roles[role] ? [roles[role].domain] : []);
  });
  const domain = domainOf(entity);
  const sensor = /sensor$/.test(domain);
  const measures = sensor ? classOf(entity) ?? MEASURES.find((word) => `${entity} ${paths.join(' ')}`.includes(word)) : undefined;
  const areas = new Set(paths.map((path) => settings.rooms[placeOf(settings, path).room ?? '']?.area).filter((area) => area));
  const like = wordsOf(`${domain === entity ? '' : entity.split('.')[1]} ${stateObj(hass, entity)?.attributes?.friendly_name ?? ''}`);
  const fits = Object.keys(hass.states ?? {}).filter((id) => id !== entity && (ALIKE[domain] ?? [domain]).includes(domainOf(id)) && !hass.entities?.[id]?.hidden
    && required.every(target => target === domainOf(id)) && (!measures || classOf(id) === measures));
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
  /** What becomes of what Home health ignores of the old one. Each stays with it unless somebody says otherwise. */
  private readonly ignored = new Map<string, string>();
  /** What goes from the settings altogether. */
  private gone: string[] = [];

  constructor(source: Settings, hass: SetupHass, entity = '') {
    super(source, hass);
    this.entity = entity;
  }

  private apply() {
    this.gone = [];
    this.draft = this.source;
    const { source, entity, ignored } = this, by = this.by === NONE ? undefined : this.by;
    if (!entity || !this.by) return;
    const { settings, gone } = withReplaced(source, entity, by);
    const about = new Set(ignoredOf(source, entity));
    const findings = (source.home?.ignored_findings ?? []).flatMap((key) => {
      const what = about.has(key) ? ignored.get(key) : undefined;
      return what === 'drop' ? [] : what === 'move' && by ? [key.replace(entity, by)] : [key];
    });
    const { ignored_findings: before, ...home } = settings.home ?? {};
    this.gone = gone;
    this.draft = before ? { ...settings, home: findings.length ? { ...home, ignored_findings: [...new Set(findings)] } : home } : settings;
  }

  /** What was chosen here is done again with what there is now, so nothing that somebody else changed is lost. */
  override startFrom(source: Settings) {
    this.source = source;
    this.apply();
    return [];
  }

  override input({ name, value }: FormField) {
    if (name === 'query') this.query = value;
    else if (name === 'entity') {
      [this.entity, this.by] = [value, ''];
      this.ignored.clear();
    } else if (name.startsWith('ignored ')) this.ignored.set(name.slice('ignored '.length), value);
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

  /** Nothing about an old device is held against a new one, or hidden for it, unless somebody says so. */
  private ignoredHtml() {
    const { source, entity, by, ignored } = this;
    const all = ignoredOf(source, entity);
    if (!all.length || !by) return '';
    const choices: [string, string][] = [['', say('Leave it with the old one')], ['drop', say('Hide it no more')]];
    if (by !== NONE) choices.splice(1, 0, ['move', say('Hide it for the new one instead')]);
    return html`<div><strong>${say('Ignored problems')}</strong></div>${all.map((key) =>
      html`<label>${hides(key)}<select name=${`ignored ${key}`}>${choices.map(([value, text]) =>
        optionHtml(value, text, value === (ignored.get(key) ?? '')))}</select></label>`)}`;
  }

  /** An entity that is a part of a machine: all of that may be new, and one part of another machine is a mistake. */
  private machineHtml() {
    const { hass, source, draft, entity, by } = this;
    const n = (source.devices ?? []).findIndex((device) => entitiesIn(device).includes(entity)), device = source.devices?.[n];
    if (!device || device.kind === 'person' || entitiesIn(device).length < 2) return '';
    const isMixed = by && by !== NONE && mixedIn(hass, draft.devices!, draft.devices![n]!).length;
    const name = deviceName(device);
    return html`<div class=${isMixed ? 'gone' : ''}><p>${isMixed
      ? say('{name} would have parts of two machines, so a button may start the wrong one.', { name })
      : say('This is one part of {name}. Is the whole machine new?', { name })}</p>
      <button class="btn" data-a="devices" data-n=${n} data-swap="true">${say('Replace the whole device')}</button></div>`;
  }

  private goneHtml() {
    const { hass, source, gone } = this;
    return gone.length ? html`<div class="gone"><strong>${say('This goes from the cards too, because it can’t be without it:')}</strong>
      <ul>${gone.map((path) => html`<li>${placeName(source, hass.areas, pathOf(path))}</li>`)}</ul></div>` : '';
  }

  html() {
    const { hass, source, entity, by, query } = this;
    const { likely, all } = entity ? candidates(hass, source, entity) : { likely: [], all: [] };
    const others = all.filter((id) => !likely.includes(id));
    const places = entity ? pathsOf(source, entity).map((path) => placeName(source, hass.areas, pathOf(path))) : [];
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
        ${this.machineHtml()}${this.goneHtml()}${this.ignoredHtml()}
        ${by && by !== NONE ? html`<p>${describeEntity(hass, entity)} → ${describeEntity(hass, by)}</p>` : ''}` : ''}
    </div>`;
  }
}
