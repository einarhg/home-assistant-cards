// The entities that stand for a lamp or a device on the plan, each with another one in its place, everywhere in the settings.

import { say, sayCount, sayParts } from '../../../core/say.ts';
import { lightMembers } from '../../../devices/light/lights.ts';
import { entity as entityRule } from '../../../home/rules.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { describeEntity, entityName, entitySelect, searchHtml } from '../entities.ts';
import { valueAt } from '../fields/paths.ts';
import type { FormField } from '../form.ts';
import { hides } from '../ignored-form.ts';
import { ignoredOf, pathsOf, placeHtml, placeOf, replaceEntity } from '../places.ts';
import { candidates } from '../replace-form.ts';
import type { PlanWork } from './mode.ts';

export class StandsFor {
  private readonly plan: PlanWork;
  private query = '';
  /** The entity that gets another in its place, and which. */
  private changing: { entity: string; by: string } | undefined;
  /** The settings before that, so that another choice doesn't come on top of the first. */
  private before: Settings | undefined;

  constructor(plan: PlanWork) {
    this.plan = plan;
  }

  clear() { this.changing = this.before = undefined; }

  input({ name, value }: FormField) {
    if (name === 'query') this.query = value;
    else if (name === 'by' && this.changing) {
      this.changing.by = value;
      this.plan.change(value ? replaceEntity(this.before!, this.changing.entity, value) : this.before!);
    } else return false;
    return true;
  }

  act({ do: what, entity }: DOMStringMap) {
    if (what !== 'change' || !entity) return false;
    this.changing = this.changing?.entity === entity ? undefined : { entity, by: '' };
    this.before = this.plan.draft;
    this.query = '';
    return true;
  }

  /** One entity, where it is used, and another in its place. `at`: its place in a lamp, which can have one less. */
  private entityHtml(entity: string, at = '') {
    const { plan: { hass, draft: settings }, changing, query } = this;
    const others = pathsOf(settings, entity).length;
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
      <div>${at ? html`<button class="btn round" data-do="f-drop" data-at=${at} aria-label=${say('Take out {name}', { name: entityName(hass, entity) })}>${
        haIcon('mdi:close')}</button>` : ''}
        <button class="btn" data-do="change" data-entity=${changing?.by === entity ? changing.entity : entity} aria-expanded=${!!open}>${
          say('Replace')}</button></div>
      ${open ? html`<div class="room">${pick()}</div>` : ''}</li>`;
  }

  /** What is hidden for an entity isn't hidden for the one that comes after it. */
  private ignoredHtml(entity: string) {
    const kinds = ignoredOf(this.before!, entity).map(hides);
    return kinds.length ? html`<p class="note">${
      say('What Home health ignores stays with the old one ({kinds}). “Replace an entity” can take it over.', { kinds: kinds.join(', ') })}</p>` : '';
  }

  /** The lights of a lamp, and what else switches them. `at`: the path of the lamp. */
  lampHtml(at: string, room: string) {
    const { hass, home, draft: settings, fields } = this.plan, lights = (valueAt(settings, `${at}/lights`) as string[] | undefined) ?? [];
    const bulbs = lightMembers(hass, lights);
    const groups = Object.entries(hass.states ?? {}).filter(([id, state]) => {
      const inside = state?.attributes?.entity_id;
      return id.startsWith('light.') && Array.isArray(inside) && !lights.includes(id) && bulbs.some((bulb) => inside.includes(bulb));
    }).map(([id]) => entityName(hass, id));
    const own = lightMembers(hass, home.rooms.find(({ id }) => id === room)?.lightsApart ?? []).some((id) => bulbs.includes(id));
    const more = fields.entity({ at: `${at}/lights`, rule: entityRule('light', 'switch'), label: { name: 'Lights', empty: 'Add a light' },
      value: undefined }, { needed: true });
    return html`<ul class="entities">${lights.map((id, n) => this.entityHtml(id, lights.length > 1 ? `${at}/lights/${n}` : ''))}</ul><div class="room">${more}
        <p>${say(own ? 'The room’s power button leaves it alone.' : 'It goes with the room’s power button.')}${
          groups.length ? html`<br>${say('In the groups {groups}', { groups: groups.join(', ') })}` : ''}</p></div>`;
  }

  deviceHtml(device: NonNullable<Settings['devices']>[number]) {
    const more = 'entities' in device && device.entities ? Object.values(device.entities) : [];
    return html`<ul class="entities">${[device.entity, ...more].filter((one): one is string => !!one).map((one) => this.entityHtml(one))}</ul>`;
  }
}
