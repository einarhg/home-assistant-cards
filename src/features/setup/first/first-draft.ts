// The first version of the settings, to look at before it is saved: what was found, what is still open, and a way to answer each thing where it is
// asked. It changes the same unsaved draft as every other form, which stays when somebody goes to one of those and back.

import { say, sayCount } from '../../../core/say.ts';
import type { Settings } from '../../../home/settings.ts';
import { attributes, html, nothing } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { EDGE, GOOD, SKY, SOFT, TYPE, px } from '../../../ui/styles.ts';
import { draft } from '../draft.ts';
import { DraftForm } from '../form.ts';
import type { FormField } from '../form.ts';
import { DEVICE_ICONS, KINDS } from '../fields/device-labels.ts';
import { deviceName, roomName } from '../fields/words.ts';
import type { SetupHass } from '../inventory.ts';
import { answered, itemsOf } from './answers.ts';
import type { GroupId, Item, Subject } from './answers.ts';

/** So many of a group are listed at once. The others come with a tap, as many again. */
const LISTED = 8;
const GROUPS = {
  place: { icon: 'mdi:map-marker-question-outline', name: 'In no room yet' }, rooms: { icon: 'mdi:sofa-outline', name: 'Rooms' },
  devices: { icon: 'mdi:devices', name: 'Devices' }, home: { icon: 'mdi:home-outline', name: 'The home' },
} as const;
const ORDER = Object.keys(GROUPS) as GroupId[];

/** What of a first version isn't in the settings: what is asked, and what somebody has said about a question without changing anything. */
export class FirstVersion {
  readonly made: Settings;
  readonly issues: Subject['issues'];
  /** Looked at, and right as it is. */
  readonly settled = new Set<string>();
  /** To decide some other time. */
  readonly later = new Set<string>();
  readonly shown = new Map<GroupId, number>();

  constructor(hass: SetupHass) {
    ({ settings: this.made, issues: this.issues } = draft(hass));
  }

  /** What there is to decide, with these settings. */
  items(hass: SetupHass, settings: Settings) { return itemsOf({ hass, settings, made: this.made, issues: this.issues }); }
  isOpen({ key, isAnswered }: Item) { return !isAnswered && !this.settled.has(key) && !this.later.has(key); }
  openCount(hass: SetupHass, settings: Settings) { return this.items(hass, settings).filter((item) => this.isOpen(item)).length; }
}

/** The way back to it, on the pages beside it. */
export const resumeHtml = (first: FirstVersion, hass: SetupHass, settings: Settings) => {
  const open = first.openCount(hass, settings);
  return html`<div class="suggestion"><button class="row" data-a="draft">${haIcon('mdi:clipboard-check-outline')}<span>${say('Your first draft')}<small>${
    open ? sayCount(open, '{n} thing to look at|{n} things to look at') : say('Everything is decided')}</small></span><b>${say('Review')}</b></button></div>`;
};

export class FirstDraftForm extends DraftForm {
  readonly title = say('Your first draft');
  private readonly first: FirstVersion;
  private focus = '[data-do=fd-next],[data-group-id] summary';

  constructor(source: Settings, hass: SetupHass, first: FirstVersion) {
    super(source, hass);
    this.first = first;
  }

  private get subject(): Subject { return { hass: this.hass, settings: this.draft, made: this.first.made, issues: this.first.issues }; }

  override input(field: FormField) {
    const { name, value } = field, { key = '' } = field.dataset;
    if (name !== 'fd') return;
    const isTick = field instanceof HTMLInputElement;
    this.draft = answered(this.subject, key, value, !isTick || field.checked);
    this.first.later.delete(key);
    if (isTick || value) this.first.settled.add(key);
    else this.first.settled.delete(key);
  }

  override act({ do: what, key = '', group }: DOMStringMap) {
    const { settled, later, shown } = this.first;
    if (what === 'fd-right') settled.add(key);
    else if (what === 'fd-later') later.add(key);
    else if (what === 'fd-again') {
      settled.delete(key);
      later.delete(key);
    } else if (what === 'fd-more') {
      const id = group as GroupId, before = shown.get(id) ?? LISTED;
      shown.set(id, before + LISTED);
      this.focus = `[data-group-id=${id}] li:nth-child(${before + 1}) :is(select,input,button)`;
      return;
    } else if (what === 'fd-rest') {
      for (const item of this.first.items(this.hass, this.draft)) if (item.group === group && this.first.isOpen(item)) later.add(item.key);
      this.focus = '[data-do=fd-next],.first-draft summary';
      return;
    } else if (what === 'fd-next') return this.goToNext();
    // The buttons of an item change with what was said: the keyboard stays at the item.
    if (key) this.focus = `[data-item="${CSS.escape(key)}"] :is([data-do=fd-again],[data-do=fd-right],[data-do=fd-later])`;
  }

  /** The keyboard, and the page, go to the first thing that is still open. */
  private goToNext() {
    const items = this.first.items(this.hass, this.draft);
    const next = ORDER.flatMap((group) => items.filter((item) => item.group === group)).find((item) => this.first.isOpen(item));
    if (!next) return;
    const n = items.filter(({ group }) => group === next.group).indexOf(next);
    if (n >= (this.first.shown.get(next.group) ?? LISTED)) this.first.shown.set(next.group, n + 1);
    this.focus = `[data-item="${CSS.escape(next.key)}"] :is(select,input,button)`;
  }

  override takeFocus() {
    const { focus } = this;
    this.focus = '';
    return focus;
  }

  private itemHtml(item: Item, isTwice: boolean) {
    const { key, title, about, effect, pick, ticks, opens, isAnswered } = item, { settled, later } = this.first;
    const id = key.slice(key.indexOf('/') + 1), isOpen = this.first.isOpen(item), says = later.has(key) && !isAnswered ? say('For later') : say('Decided');
    const name = [title, about].filter(Boolean).join(' · ');
    const button = (does: string, text: string) => html`<button class="btn quiet" data-do=${does} data-key=${key}
      aria-label=${`${text}: ${name}`}>${text}</button>`;
    // Two with one name are told apart by their ID. Otherwise nobody has to read one.
    const which = isTwice && id.includes('.') ? html`<small><code>${id}</code></small>` : '';
    return html`<li data-item=${key} class=${isOpen ? nothing : 'done'}>
      <div class="fd-what"><b>${title}</b>${about ? html`<span>${about}</span>` : ''}${which}${isOpen ? html`<small>${effect}</small>` : ''}</div>
      ${pick ? html`<select name="fd" data-key=${key} aria-label=${name}>${pick.some(({ on }) => on) && !this.canClear(item) ? ''
        : html`<option value="" ?selected=${!pick.some(({ on }) => on)}>${say('Not decided')}</option>`}${pick.map(({ value, name, on, off }) =>
        html`<option value=${value} ?selected=${on} ?disabled=${!!off}>${off ? `${name} (${off})` : name}</option>`)}</select>` : ''}
      ${ticks ? html`<div class="ticks">${ticks.map(({ value, name, on }) => html`<label class="tick"><input type="checkbox" name="fd" data-key=${key}
        value=${value} .checked=${on}><span>${name}</span></label>`)}</div>` : ''}
      <nav class="btns">${opens ? html`<button class="btn" ${attributes(opens.data)} aria-label=${`${opens.label}: ${name}`}>${opens.label}</button>` : ''}${
        isOpen ? html`${pick?.some(({ on }) => on) || ticks ? button('fd-right', say('Right as it is')) : ''}${button('fd-later', say('Decide later'))}`
          : html`<span class="fd-says">${haIcon(later.has(key) && !isAnswered ? 'mdi:clock-outline' : 'mdi:check')}${says}</span>${
            settled.has(key) || later.has(key) ? button('fd-again', say('Look again')) : ''}`}</nav></li>`;
  }
  /** One that came with an answer always has one. */
  private canClear({ key }: Item) { return /^(?:unplaced|appliance-type|outdoor)\//.test(key); }

  private groupHtml(group: GroupId, items: Item[], isFirst: boolean) {
    if (!items.length) return '';
    const open = items.filter((item) => this.first.isOpen(item)).length, shown = this.first.shown.get(group) ?? LISTED, rest = items.length - shown;
    const names = items.map(({ title }) => title), { icon, name } = GROUPS[group];
    return html`<details class="fd-group" data-group-id=${group} ?open=${isFirst}><summary>${haIcon(icon)}<span>${say(name)}<small>${
      open ? sayCount(open, '{n} thing to look at|{n} things to look at') : say('Everything is decided')}</small></span><b>${items.length}</b></summary>
      <ul>${items.slice(0, shown).map((item) => this.itemHtml(item, names.indexOf(item.title) !== names.lastIndexOf(item.title)))}</ul>
      ${rest > 0 ? html`<button class="btn wide" data-do="fd-more" data-group=${group}>${say('Show {n} more', { n: Math.min(rest, LISTED) })}<small>${
        say('{n} of {total}', { n: shown, total: items.length })}</small></button>` : ''}${
        open > 3 ? html`<button class="btn quiet" data-do="fd-rest" data-group=${group}>${say('Decide the rest later')}</button>` : ''}</details>`;
  }

  /** What was found, each a tap away from its own form. */
  private foundHtml() {
    const { draft: { rooms, devices = [] }, hass } = this, ids = Object.keys(rooms);
    const row = (icon: string, name: string, about: string, data: Record<string, string>) => html`<button class="row" ${attributes(data)}>${haIcon(icon)}
      <span>${name}<small>${about}</small></span>${haIcon('mdi:chevron-right')}</button>`;
    const has = ({ light, climate, temperature }: Settings['rooms'][string]) =>
      [light && say('light'), climate && say('thermostat'), temperature && say('Temperature')].filter(Boolean).join(' · ');
    return html`<details class="fd-group"><summary>${haIcon('mdi:check-all')}<span>${say('What was found')}<small>${
      [sayCount(ids.length, '{n} room|{n} rooms'), sayCount(devices.length, '{n} device|{n} devices')].join(' · ')}</small></span></summary>
      <div class="listed">${ids.map((id) =>
        row('mdi:sofa-outline', roomName(this.draft, hass.areas, id), has(rooms[id]!), { 'data-a': 'room', 'data-room': id }))}
        ${devices.map((device, n) => row(DEVICE_ICONS[device.kind], deviceName(device),
          [say(KINDS[device.kind]), device.room && roomName(this.draft, hass.areas, device.room)].filter(Boolean).join(' · '),
          { 'data-a': 'devices', 'data-n': String(n) }))}</div></details>`;
  }

  html() {
    const items = this.first.items(this.hass, this.draft), { rooms, devices = [] } = this.draft;
    const open = items.filter((item) => this.first.isOpen(item)), groups = ORDER.map((group) => [group, items.filter((item) => item.group === group)] as const);
    const firstOpen = groups.find(([, some]) => some.some((item) => this.first.isOpen(item)))?.[0];
    const tally = (n: number, text: string) => html`<li><b>${n}</b>${text}</li>`;
    return html`<div class="first-draft">
      <p>${say('Made from what Home Assistant knows. Nothing is saved yet, and nothing changes in Home Assistant.')}
        ${say('What you leave open can be decided any time later.')}</p>
      <ul class="tally">${tally(Object.keys(rooms).length, say('Rooms'))}${tally(devices.length, say('Devices'))}${tally(open.length, say('To look at'))}</ul>
      ${open.length ? html`<button class="btn go" data-do="fd-next">${haIcon('mdi:arrow-down')}${say('Go to the next open one')}</button>`
        : html`<p class="fd-says">${haIcon('mdi:check')}${say('Everything is decided. Save it when you like.')}</p>`}
      ${groups.map(([group, some]) => this.groupHtml(group, some, group === firstOpen))}
      ${this.foundHtml()}
      <details class="advanced"><summary><span>${say('Advanced')}<small>${say('JSON editor')}</small></span></summary>
        <p>${say('The whole draft as text. What you decided here is in it, and what you change there shows here.')}</p>
        <nav class="btns"><button class="btn" data-a="edit">${say('JSON editor')}</button></nav></details></div>`;
  }
}

export const firstDraftCss = `
  .first-draft{display:grid;grid-template-columns:minmax(0,1fr);gap:${px(12)}}
  .first-draft p{margin:0}
  .first-draft>.btn{justify-self:start;max-width:100%}
  .tally{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${px(8)};text-align:center;line-height:1.3}
  .tally li{padding:${px(10)} ${px(4)};border:1px solid ${EDGE};border-radius:14px;color:${SOFT};font-size:${TYPE.small};overflow-wrap:anywhere}
  .tally b{display:block;font-size:${TYPE.page};font-weight:600;color:${SKY};font-variant-numeric:tabular-nums}
  .content .fd-group{border:1px solid ${EDGE};border-radius:15px;padding:0 14px}
  .fd-group>summary{min-height:56px}
  .fd-group>summary>span{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:550}
  .fd-group>summary>ha-icon{flex:none;--mdc-icon-size:${px(20)};color:${SKY}}
  .fd-group summary small{display:block;margin-top:2px;font-weight:400}
  .fd-group ul{list-style:none;margin:0;padding:0;line-height:1.4}
  .fd-group>ul>li{display:grid;grid-template-columns:minmax(0,1fr);gap:8px;padding:12px 0;border-top:1px solid ${EDGE};scroll-margin-block:16px}
  .fd-group>ul>li.done .fd-what b{color:${SOFT}}
  .fd-what>*{display:block}
  .fd-what b{font-weight:600;font-size:${TYPE.words}}
  .fd-what>span{color:${SOFT}}
  .fd-group nav.btns{margin:0;align-items:center}
  .fd-group nav.btns .btn{flex:0 1 auto}
  .fd-group select{width:100%;min-height:max(44px,${px(44)});overflow:hidden;text-overflow:ellipsis}
  .fd-group .tick{display:flex;align-items:center;gap:${px(12)};min-height:${px(44)};cursor:pointer}
  .fd-group .tick input{flex:none;margin:0;width:22px;height:22px;accent-color:${SKY}}
  .fd-group .btn.wide{width:100%;margin-bottom:12px}
  .fd-says{display:inline-flex;align-items:center;gap:6px;color:${GOOD};font-size:${TYPE.small};--mdc-icon-size:18px}
  .fd-group>.listed{gap:0;margin:0 0 8px}
  @container editor (min-width:565px){
    .fd-group>ul>li{grid-template-columns:minmax(0,1fr) minmax(200px,40%);align-items:start}
    .fd-group>ul>li>nav{grid-column:1/-1}
  }
`;
