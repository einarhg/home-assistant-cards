// The first version of the settings, to look at before it is saved: what was found, what is still open, and a way to answer each thing where it is
// asked. It changes the same unsaved draft as every other form, which stays when somebody goes to one of those and back.

import { say, sayCount } from '../../../core/say.ts';
import type { Settings } from '../../../home/settings.ts';
import { attributes, html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { EDGE, GOOD, SKY, SOFT, TYPE, px } from '../../../ui/styles.ts';
import { DraftForm } from '../form.ts';
import type { FormField } from '../form.ts';
import { DEVICE_ICONS, KINDS } from '../fields/device-labels.ts';
import { deviceName, roomName } from '../fields/words.ts';
import type { SetupHass } from '../inventory.ts';
import { answered, itemsOf } from './answers.ts';
import type { GroupId, Item, Subject } from './answers.ts';
import { countsText } from './first-version.ts';
import type { Counts, FirstVersion, Status } from './first-version.ts';

/** So many of a group are listed at once. The others come with a tap, as many again. */
const LISTED = 8;
const GROUPS = {
  place: { icon: 'mdi:map-marker-question-outline', name: 'Unassigned devices' }, rooms: { icon: 'mdi:sofa-outline', name: 'Rooms' },
  devices: { icon: 'mdi:devices', name: 'Devices' }, home: { icon: 'mdi:home-outline', name: 'The home' },
} as const;
const ORDER = Object.keys(GROUPS) as GroupId[];

export class FirstDraftForm extends DraftForm {
  readonly title = say('Your first draft');
  private readonly first: FirstVersion;
  private focus = '.first-draft .go,[data-group-id] summary';

  constructor(source: Settings, hass: SetupHass, first: FirstVersion) {
    super(source, hass);
    this.first = first;
    first.follow(this.items()); // a form or the JSON editor may have changed something
  }

  private get subject(): Subject { return { hass: this.hass, settings: this.draft, made: this.first.made, issues: this.first.issues }; }

  private items() { return itemsOf(this.subject); }

  override input(field: FormField) {
    const { name, value } = field, { key = '' } = field.dataset;
    if (name !== 'fd') return;
    const isTick = field instanceof HTMLInputElement;
    this.draft = answered(this.subject, key, value, !isTick || field.checked);
    const item = this.items().find((one) => one.key === key);
    if (!item) return;
    // To pick one that was picked already is an answer too. Nothing picked is none.
    this.first.reopen(item);
    if ((isTick || value) && item.mayStay) this.first.accept(item);
  }

  override act({ do: what, key = '', group }: DOMStringMap) {
    const { first } = this, items = this.items(), item = items.find((one) => one.key === key);
    if (what === 'fd-more') {
      const id = group as GroupId, before = first.shown.get(id) ?? LISTED;
      first.shown.set(id, before + LISTED);
      this.focus = `[data-group-id=${id}] li:nth-child(${before + 1}) :is(select,input,button)`;
    } else if (what === 'fd-rest') {
      for (const one of items) if (one.group === group && first.statusOf(one) === 'open') first.postpone(one);
      this.focus = '.first-draft .go,.first-draft summary';
    } else if (what === 'fd-next') this.goToNext(items);
    if (!item) return;
    if (what === 'fd-right') first.accept(item);
    else if (what === 'fd-later') first.postpone(item);
    else if (what === 'fd-again') first.reopen(item);
    // The buttons of an item change with what was said: the keyboard stays at the item.
    const to = what === 'fd-again' ? 'select,input,button' : '[data-do=fd-again],[data-do=fd-right],[data-do=fd-later]';
    this.focus = `[data-item="${CSS.escape(key)}"] :is(${to})`;
  }

  /** Nothing can be put in a room before there is one. */
  private get order(): GroupId[] { return Object.keys(this.draft.rooms).length ? ORDER : ['rooms', ...ORDER.filter((group) => group !== 'rooms')]; }

  /** The keyboard, and the page, go to the first thing that is still open. With none, to the first that was left for later. */
  private goToNext(items: readonly Item[]) {
    const sorted = this.order.flatMap((group) => items.filter((item) => item.group === group)), find = (status: Status) =>
      sorted.find((item) => this.first.statusOf(item) === status);
    const next = find('open') ?? find('later');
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

  private itemHtml(item: Item) {
    const { key, title, about, which, effect, pick, ticks, opens, isAnswered, mayStay } = item, status = this.first.statusOf(item);
    const name = [title, which, about].filter(Boolean).join(' · '), isPicked = !!pick?.some(({ on }) => on);
    const button = (does: string, text: string) => html`<button class="btn quiet" data-do=${does} data-key=${key}
      aria-label=${`${text}: ${name}`}>${text}</button>`;
    const none = say(status === 'done' ? 'None of these' : 'Not decided');
    const says = html`<span class=${`fd-says ${status}`}>${haIcon(status === 'later' ? 'mdi:clock-outline' : 'mdi:check')}${
      say(status === 'later' ? 'For later' : 'Decided')}</span>`;
    // An answer in the settings can be changed where it is: a button that asks again would have nothing to do.
    return html`<li data-item=${key} data-status=${status}>
      <div class="fd-what"><b>${title}</b>${which ? html`<small class="which">${which}</small>` : ''}${about ? html`<span>${about}</span>` : ''}${
        status === 'done' ? '' : html`<small>${effect}</small>`}</div>
      ${pick ? html`<select name="fd" data-key=${key} aria-label=${name}>${isPicked && !this.canClear(item) ? ''
        : html`<option value="" ?selected=${!isPicked}>${none}</option>`}${pick.map(({ value, name, on, off }) =>
        html`<option value=${value} ?selected=${on} ?disabled=${!!off}>${off ? `${name} (${off})` : name}</option>`)}</select>` : ''}
      ${ticks ? html`<div class="ticks" role="group" aria-label=${name}>${ticks.map(({ value, name, on }) => html`<label class="tick"><input type="checkbox"
        name="fd" data-key=${key} value=${value} .checked=${on}><span>${name}</span></label>`)}</div>` : ''}
      <nav class="btns">${opens ? html`<button class="btn" ${attributes(opens.data)} aria-label=${`${opens.label}: ${name}`}>${opens.label}</button>` : ''}${
        status !== 'open' ? html`${says}${isAnswered ? '' : button('fd-again', say('Look again'))}`
          : html`${mayStay ? button('fd-right', say(pick && !isPicked ? 'None of these' : 'Right as it is')) : ''}${
            button('fd-later', say('Decide later'))}`}</nav></li>`;
  }
  /** One that came with an answer always has one. */
  private canClear({ key }: Item) { return /^(?:unplaced|appliance-type|outdoor)\//.test(key); }

  private groupHtml(group: GroupId, items: Item[], isFirst: boolean) {
    if (!items.length) return '';
    const counts = this.first.countsOf(items), shown = this.first.shown.get(group) ?? LISTED, rest = items.length - shown, { icon, name } = GROUPS[group];
    return html`<details class="fd-group" data-group-id=${group} ?open=${isFirst}><summary>${haIcon(icon)}<span>${say(name)}<small>${
      countsText(counts)}</small></span><b>${items.length}</b></summary>
      <ul>${items.slice(0, shown).map((item) => this.itemHtml(item))}</ul>
      ${rest > 0 ? html`<button class="btn wide" data-do="fd-more" data-group=${group}>${say('Show {n} more', { n: Math.min(rest, LISTED) })}<small>${
        say('{n} of {total}', { n: shown, total: items.length })}</small></button>` : ''}${
        counts.open > 3 ? html`<button class="btn quiet" data-do="fd-rest" data-group=${group} aria-label=${`${say('Decide the rest later')}: ${say(name)}`}>${
          say('Decide the rest later')}</button>` : ''}</details>`;
  }

  /** What to do now: a first room, the next question, or save, with what that leaves out. */
  private nextHtml(items: readonly Item[], { open, later }: Counts) {
    const hasRooms = !!Object.keys(this.draft.rooms).length, asked = items.find(({ key }) => key === 'no-areas/');
    const isFirst = !hasRooms && !(asked && this.first.statusOf(asked) === 'later');
    const room = hasRooms ? '' : html`<button class=${`btn${isFirst ? ' go' : ''}`} data-a="room">${haIcon('mdi:plus')}${say('Add room')}</button>`;
    const next = (text: string) => html`<button class=${`btn${isFirst ? '' : ' go'}`} data-do="fd-next">${haIcon('mdi:arrow-down')}${text}</button>`;
    const lost = items.filter((item) => item.group === 'place' && this.first.statusOf(item) === 'later').length;
    const says = open ? '' : later ? html`<p class="fd-left"><b>${sayCount(later, '{n} thing is left for later|{n} things are left for later')}.</b>
        ${lost ? sayCount(lost,
          '{n} light or thermostat is in no room, so it is on no screen.|{n} lights and thermostats are in no room, so they are on no screen.') : ''}
        ${later > lost ? say('The rest stays as the draft has it.') : ''}
        ${say('You can save now. This list is gone then, and all of it can still be set in the settings.')}</p>`
      : html`<p class="fd-says done">${haIcon('mdi:check')}${say('Everything is decided. Save it when you like.')}</p>`;
    return html`${says}<nav class="btns fd-now">${isFirst ? room : ''}${open ? next(say('Review next item')) : later ? next(say('Review what is left')) : ''}${
      isFirst ? '' : room}</nav>`;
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
    const items = this.items(), counts = this.first.countsOf(items);
    const groups = this.order.map((group) => [group, items.filter((item) => item.group === group)] as const);
    const firstOpen = groups.find(([, some]) => some.some((item) => this.first.statusOf(item) === 'open'))?.[0];
    const tally = (status: Status, text: string) => html`<li data-status=${status}><b>${counts[status]}</b>${text}</li>`;
    return html`<div class="first-draft">
      <p>${say('Made from what Home Assistant knows. Nothing is saved yet, and nothing changes in Home Assistant.')}
        ${say('What you leave open can be decided any time later.')}</p>
      <ul class="tally">${tally('open', say('To look at'))}${tally('later', say('For later'))}${tally('done', say('Decided'))}</ul>
      ${this.nextHtml(items, counts)}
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
  .fd-group>ul>li[data-status=done] .fd-what b{color:${SOFT}}
  .fd-now{margin:0}
  .fd-now .btn{flex:0 1 auto}
  .fd-what .which{overflow-wrap:anywhere}
  .fd-what>*{display:block}
  .fd-what b{font-weight:600;font-size:${TYPE.words}}
  .fd-what>span{color:${SOFT}}
  .fd-group nav.btns{margin:0;align-items:center}
  .fd-group nav.btns .btn{flex:0 1 auto}
  .fd-group select{width:100%;min-height:max(44px,${px(44)});overflow:hidden;text-overflow:ellipsis}
  .fd-group .tick{display:flex;align-items:center;gap:${px(12)};min-height:${px(44)};cursor:pointer}
  .fd-group .tick input{flex:none;margin:0;width:22px;height:22px;accent-color:${SKY}}
  .fd-group .btn.wide{width:100%;margin-bottom:12px}
  .fd-says{display:inline-flex;align-items:center;gap:6px;color:${SOFT};font-size:${TYPE.small};--mdc-icon-size:18px}
  .fd-says.done{color:${GOOD}}
  .fd-group>.listed{gap:0;margin:0 0 8px}
  @container editor (min-width:565px){
    .fd-group>ul>li{grid-template-columns:minmax(0,1fr) minmax(200px,40%);align-items:start}
    .fd-group>ul>li>nav{grid-column:1/-1}
  }
`;
