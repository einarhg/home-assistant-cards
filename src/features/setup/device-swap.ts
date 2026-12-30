// "Replaced by another one", on a device in the form for devices: which machine is in its place now, each of its entities before and after, what
// the new one has nothing for, and what in Home Assistant still uses the old one. It changes the settings in the form, and sends nothing to a machine.

import { attrOf } from '../../core/ha.ts';
import { numberText, say, sayWord } from '../../core/say.ts';
import type { Settings } from '../../home/settings.ts';
import type { Ask } from '../../home/store.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { optionHtml } from '../../ui/option.ts';
import { BAD, EDGE, px, SOFT, TYPE } from '../../ui/styles.ts';
import { entityName, entitySays, searchHtml } from './entities.ts';
import { rolesOf } from './fields/device-parts.ts';
import { pathOf } from './fields/paths.ts';
import { deviceName, placeName } from './fields/words.ts';
import type { FormField } from './form.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';
import { same } from './merge.ts';
import { relatedTo } from './related.ts';
import { alsoNamed, candidatesFor, replacedBy } from './replace-device.ts';
import type { Exchange, Replacement } from './replace-device.ts';

/** Something in Home Assistant that uses the old machine, and the page where it is changed. */
interface User { id: string; name: string; page?: string | undefined }

/** What the form around it has. */
interface Around {
  readonly hass: SetupHass;
  readonly ask?: Ask | undefined;
  readonly refresh?: (() => void) | undefined;
  draft: Settings;
}

export class DeviceSwap {
  private readonly form: Around;
  /** The settings before anything was picked, and which of its devices this is about. */
  private readonly before: Settings;
  private readonly n: number;
  private readonly found: FoundDevice[];
  private query = '';
  private by = '';
  private made: Replacement | undefined;
  /** What uses the old one, once Home Assistant has said. `silent`: it didn't, or not of everything. */
  private users: User[] | undefined;
  private silent = false;

  constructor(form: Around, n: number) {
    this.form = form;
    this.before = form.draft;
    this.n = n;
    this.found = candidatesFor(form.hass, form.draft, n);
  }

  /** Whether the field was one of these. */
  input({ name, value }: FormField) {
    if (name === 'query') this.query = value;
    else if (name === 'swap') this.pick(value);
    else return false;
    return true;
  }

  /** Whether its list says all that is different from `source`: nothing else was changed, and a washer is still a washer. */
  tellsAll(source: Settings) {
    const typeOf = (device: object | undefined) => (device as { type?: string } | undefined)?.type;
    return !!this.made && same(this.before, source) && typeOf(this.made.device) === typeOf(this.before.devices![this.n]);
  }

  /** Everything is as it was. */
  leave() { this.form.draft = this.before; }

  private pick(entity: string) {
    const { form, before, n, found } = this, one = found.find((device) => device.entity === entity);
    this.by = one ? entity : '';
    this.users = undefined;
    this.made = one && replacedBy(form.hass, before, n, one);
    form.draft = this.made ? { ...before, devices: before.devices!.map((device, at) => (at === n ? this.made!.device : device)) } : before;
    if (this.made) void this.look(this.made);
  }

  private async look(made: Replacement) {
    const { hass, ask, refresh } = this.form;
    if (!ask) return;
    const answers = await Promise.all(made.old.map((id) => relatedTo(ask, id, hass.devices?.[id] ? 'device' : 'entity')));
    if (this.made !== made) return;
    this.silent = answers.some(({ silent }) => silent);
    const all = (['automation', 'script', 'scene'] as const).flatMap((what) => answers.flatMap(({ named }) => named(what)));
    this.users = [...new Set(all)].map((id) => {
      const [domain, name] = id.split('.') as [string, string], own = domain === 'script' ? name : attrOf(hass, id, 'id');
      return { id, name: entityName(hass, id), page: own ? `/config/${domain}/edit/${encodeURIComponent(String(own))}` : undefined };
    });
    refresh?.();
  }

  /** What a place in the settings of the device is for: "Starts it" for "entities/start". */
  private nameOf(what: string) {
    const { form: { hass, draft }, before, n } = this, [, role] = what.split('/');
    const about = role && (rolesOf(draft.devices![n]!, draft)[role] ?? rolesOf(before.devices![n]!, before)[role])?.about;
    return about ? sayWord(about) : role ?? placeName(draft, hass.areas, `devices/${n}/${what}`).split(' · ').pop()!;
  }

  private exchangeHtml({ what, before, after }: Exchange) {
    const { form: { hass }, users } = this;
    const one = (id: string) => {
      const name = entityName(hass, id);
      return html`<span>${name}<small>${[entitySays(hass, id), name === id ? '' : id].filter(Boolean).join(' · ')}</small></span>`;
    };
    const kept = () => (users?.some(({ id }) => id === before) ? html`<em>${say('Stays, and it uses the old one')}</em>` : html`<span>${say('Stays')}</span>`);
    return html`<li><b>${this.nameOf(what)}</b><div>${before ? one(before) : html`<span>${say('nothing')}</span>`}${haIcon('mdi:arrow-right')}${
      before === after ? kept() : one(after!)}</div></li>`;
  }

  private usersHtml() {
    const { users, silent } = this;
    if (!users) return '';
    const unheard = silent ? html`<div class="gone"><strong>${
      say('Home Assistant didn’t say what else uses the old one. Look for it there before you take the old one away.')}</strong></div>` : '';
    if (!users.length) {
      if (silent) return unheard;
      return html`<p>${say('Home Assistant names no automation, script or scene that uses the old one. It misses what reads it only in a template.')}</p>`;
    }
    return html`${unheard}<div class="gone"><strong>${say('These use the old one. Change them in Home Assistant:')}</strong>
      <ul>${users.map(({ name, page }) => html`<li>${page ? html`<a href=${page} target="_blank">${name}</a>` : name}</li>`)}</ul></div>`;
  }

  /** Settings with what they are, if that is short: "It runs above (12)". */
  private valuesOf(some: readonly { what: string; value: unknown }[]) {
    return some.map(({ what, value }) => {
      const says = typeof value === 'number' ? numberText(value) : typeof value === 'string' ? value : '';
      return says ? `${this.nameOf(what)} (${says})` : this.nameOf(what);
    }).join(', ');
  }

  /** What becomes of the module, and of what only the old one used. */
  private moduleHtml({ device, kept, unread }: Replacement, was: string | undefined) {
    const now = 'module' in device ? device.module : undefined;
    const numbers = this.valuesOf((('parameters' in device && device.parameters) || []).map(({ id, value }) => ({ what: `parameters/${id}`, value })));
    return html`${was !== now ? html`<p class="note">${say('Device module')} · ${was ?? say('The basics')} → ${now ?? say('The basics')}</p>` : ''}
      ${kept ? html`<p class="note">${say('Your own module {id} stays. It was written for the old one, so check that it fits the new one.', { id: kept })} ${
        numbers ? say('Its numbers stay too: {list}.', { list: numbers }) : ''}</p>` : ''}
      ${unread.length ? html`<p class="note">${say('Only the old module used these entities. They stay, but do nothing now: {list}.',
        { list: unread.join(', ') })}</p>` : ''}`;
  }

  private madeHtml(made: Replacement) {
    const { exchanges, drops, unsure, old } = made;
    const previous = this.before.devices![this.n]!;
    const was = 'module' in previous ? previous.module : undefined;
    const { hass, draft } = this.form, goes = new Map<string, string[]>();
    for (const { what, before, after } of exchanges) if (!after) goes.set(this.nameOf(what), [...(goes.get(this.nameOf(what)) ?? []), before!]);
    const other = alsoNamed(hass, draft, old).map((path) => placeName(draft, hass.areas, pathOf(path)));
    return html`<ul class="exchanged">${exchanges.filter(({ after }) => after).map((one) => this.exchangeHtml(one))}</ul>
      ${this.moduleHtml(made, was)}
      ${this.usersHtml()}
      ${goes.size ? html`<div class="gone"><strong>${say('The new one has nothing like these, so they go:')}</strong>
        <ul>${[...goes].map(([name, entities]) => html`<li>${name} <small>${entities.join(', ')}</small></li>`)}</ul></div>` : ''}
      ${drops.length ? html`<p class="note">${say('Only true of the old one, so it goes: {list}. Set it again if the new one needs it.',
        { list: this.valuesOf(drops) })}</p>` : ''}
      ${unsure.length ? html`<p class="note">${say('The names don’t say which of these does what, so none is taken: {list}. You can choose them in its fields.',
        { list: unsure.map((id) => entityName(hass, id)).join(', ') })}</p>` : ''}
      ${other.length ? html`<p class="note">${say('The old one is in these places too: {places}.', { places: [...new Set(other)].join(', ') })}</p>` : ''}`;
  }

  html() {
    const { form: { hass }, before, n, found, query, by, made } = this, words = query.toLowerCase().split(/\s+/);
    const nameOf = ({ name, area, entity }: FoundDevice) => [name, hass.areas?.[area ?? '']?.name, entitySays(hass, entity!)].filter(Boolean).join(' · ');
    const shown = found.filter((one) => one.entity === by || words.every((word) => `${nameOf(one)} ${one.entity!}`.toLowerCase().includes(word)));
    const pick = () => html`${searchHtml(query, found.length)}<label>${say('The new one')}<select name="swap">${optionHtml('', say('Choose one'), !by)}${
      shown.map((one) => optionHtml(one.entity!, nameOf(one), one.entity === by))}</select></label>`;
    return html`<h3>${say('Another one in the place of {name}', { name: deviceName(before.devices![n]!) })}</h3>
      <p>${say('Its name, its room and its places stay. Neither machine is switched or started.')}</p>
      ${found.length ? pick() : html`<p>${say('Home Assistant has no other one that isn’t on the cards already. Add the new one there first.')}</p>`}
      ${made ? this.madeHtml(made) : ''}
      <nav class="btns"><button class="btn" data-do="unswap">${say('Keep the old one')}</button>${
        made ? html`<button class="btn" data-do="swapped">${say('Show its fields')}</button>` : ''}</nav>`;
  }
}

export const swapCss = `
  .room .exchanged{list-style:none;padding:0}
  .exchanged li{display:grid;gap:${px(6)};padding:${px(12)} 0;border-top:1px solid ${EDGE}}
  .exchanged b{font-weight:500}
  .exchanged div{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);align-items:center;gap:${px(8)};font-size:${TYPE.words}}
  .exchanged ha-icon{--mdc-icon-size:18px;color:${SOFT}}
  .exchanged :is(span,em){min-width:0;overflow-wrap:anywhere}
  .exchanged small{display:block;line-height:1.4;margin-top:3px}
  .exchanged div{line-height:1.4}
  @container(width < 460px){
    .exchanged div{grid-template-columns:minmax(0,1fr);gap:4px}
    .exchanged ha-icon{transform:rotate(90deg)}
  }
  .exchanged em{font-style:normal;color:${BAD}}
`;
