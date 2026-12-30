// "Add a device" in the form for devices: what Home Assistant has and the settings don't, found by any word about it, and every kind to start from
// nothing. What has no kind is there too, with what it can be added as, or why it can't.

import { say } from '../../core/say.ts';
import type { Kind } from '../../home/home.ts';
import type { Settings } from '../../home/settings.ts';
import { usedEntities } from '../../home/used.ts';
import { html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { entityName, entitySays } from './entities.ts';
import { DEVICE_ICONS, KINDS } from './fields/device-labels.ts';
import { inventory } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';
import { asOther, bellsOf, moreOf, QUIET, restOf, WHY, whyNot } from './left-out.ts';
import type { Why } from './left-out.ts';

/** So many are listed at once. */
const LISTED = 12;

/** Something to add. `as`: what the settings would have, if anything. `why`: it has no kind. */
export interface Offer { device: FoundDevice; as?: FoundDevice | undefined; why?: Why | undefined }

/** What can't be added comes last, and then what nobody has a question about. */
const placeOf = ({ as, why }: Offer) => (as ? 0 : why && QUIET.includes(why) ? 2 : 1);
/** Everything that Home Assistant has and the settings don't, what has a kind first. */
export function offersOf(hass: SetupHass, settings: Settings): Offer[] {
  const used = usedEntities(settings), all = inventory(hass);
  const isFree = ({ entity }: FoundDevice) => !!entity && !used.has(entity);
  const more = all.flatMap((device) => [...moreOf(hass, device), ...bellsOf(hass, device)]);
  const ofDevices = usedEntities({ devices: settings.devices });
  const rest = all.filter(({ kind }) => !kind).flatMap((device) => restOf(device, used, ofDevices));
  return [
    ...all.filter((device) => device.kind && isFree(device)).map((device) => ({ device, as: device })),
    ...more.filter(isFree).map((device) => ({ device, as: device })),
    ...rest.map((device): Offer => ({ device, as: asOther(device), why: whyNot(device) })).sort((a, b) => placeOf(a) - placeOf(b)),
  ];
}
/**
 * All that somebody could look for each by: its names, its maker, its integration, and each entity with its class and unit. What has a row of
 * its own is only found there: one of eighteen cameras of a recorder isn't all of them.
 */
function wordsOf(hass: SetupHass, offers: readonly Offer[]) {
  const apart = new Set(offers.flatMap(({ as }) => as?.entity ?? [])), seen = new Set<string>();
  return new Map(offers.map((offer) => {
    const { device, as } = offer, isFirst = !seen.has(device.id), about = hass.devices?.[device.id];
    seen.add(device.id);
    const own = device.entities.filter(({ id }) => id === as?.entity || (isFirst && !apart.has(id)));
    const entities = own.flatMap(({ id, platform, deviceClass, unit }) => [id, entityName(hass, id), platform, platform.replace(/_/g, ' '), deviceClass, unit]);
    return [offer, [device.name, about?.name_by_user || about?.name, device.manufacturer, device.model, as?.kind && say(KINDS[as.kind]),
      hass.areas?.[device.area ?? '']?.name, ...entities].filter(Boolean).join(' ').toLowerCase()] as const;
  }));
}
/** What fits every word, and first what is called just that. */
function matching(hass: SetupHass, offers: readonly Offer[], wanted: string) {
  const words = wanted.split(/\s+/), all = wordsOf(hass, offers);
  const isIt = ({ device, as }: Offer) => [as?.entity, device.name.toLowerCase()].includes(wanted) || device.entities.some(({ id }) => id === wanted && !as);
  const found = offers.filter((offer) => words.every((word) => all.get(offer)!.includes(word)));
  return [...found.filter(isIt), ...found.filter((offer) => !isIt(offer))];
}

export class DeviceFinder {
  open = false;
  private wanted = '';
  /** What has no kind is listed too, also without a word to look for. */
  private every = false;
  /** All that fits what somebody looks for, however much that is. */
  private whole = false;

  toggle(open = !this.open) {
    this.open = open;
    this.wanted = '';
    this.every = this.whole = false;
  }
  look(wanted: string) {
    this.wanted = wanted;
    this.whole = false;
  }
  showEvery() { this.every = true; }
  showWhole() { this.whole = true; }

  html(hass: SetupHass, settings: Settings): Html {
    const { open, wanted, every, whole } = this;
    const start = html`<button class="btn" data-do="add" aria-expanded=${open}>${haIcon('mdi:plus')}${say('Add a device')}</button>`;
    if (!open) return start;
    const offers = offersOf(hass, settings), known = offers.filter(({ why }) => !why), text = wanted.trim().toLowerCase();
    const listed = text ? matching(hass, offers, text)
      : every ? offers.filter(({ why }) => why !== 'nothing') : known;
    const shown = whole || (every && !text) ? listed : listed.slice(0, LISTED), hidden = offers.filter(({ why }) => why && why !== 'nothing').length;
    const areaOf = ({ area }: FoundDevice) => hass.areas?.[area ?? '']?.name ?? '';
    const row = ({ device, as, why }: Offer) => {
      const about = [why ? say(WHY[why]) : say(KINDS[as!.kind!]), areaOf(device), as && entitySays(hass, as.entity!)].filter(Boolean).join(' · ');
      const text = html`<span>${device.name}<small>${about}</small></span>`;
      return as ? html`<button class="btn wide" data-do="found" data-kind=${as.kind!} data-entity=${as.entity!}>${
        haIcon(why ? 'mdi:help-circle-outline' : DEVICE_ICONS[as.kind!])}${text}${haIcon('mdi:plus')}</button>`
        : html`<div class="nokind">${text}${why && QUIET.includes(why) ? nothing
          : html`<button class="btn" data-do="ask" data-device=${device.id}>${say('Ask an LLM')}</button>`}</div>`;
    };
    return html`${start}<div class="room adding">
      ${known.length ? html`<h3>${say('Found in Home Assistant')}</h3>`
        : html`<p>${say('Everything that the cards know in Home Assistant is here already.')}</p>`}
      ${offers.length ? html`<label>${say('Search')}<input type="search" name="wanted" .value=${wanted} autocomplete="off"
        placeholder=${say('Name, kind, room, integration or entity')}></label>` : ''}
      <div class="listed">${shown.map(row)}</div>
      ${listed.length > shown.length ? html`<nav class="btns"><button class="btn" data-do="whole">${
        say('Show {n} more', { n: listed.length - shown.length })}</button></nav>` : text && !listed.length
        ? html`<p>${say('Nothing found. What isn’t in Home Assistant yet has to be connected there first.')}</p>` : ''}
      ${hidden && !every && !text ? html`<nav class="btns"><button class="btn" data-do="every">${
        say('Show what has no kind too: {n}', { n: hidden })}</button></nav>` : ''}
      <h3>${say('Or choose what it is')}</h3><div class="tasks">${(Object.keys(KINDS) as Kind[])
        .filter((kind) => kind !== 'person' || Object.keys(settings.rooms).length).map((kind) =>
          html`<button class="btn" data-do="kind" data-kind=${kind}>${haIcon(DEVICE_ICONS[kind])}${say(KINDS[kind])}</button>`)}</div></div>`;
  }
}

export const finderCss = `
  .listed>.room.adding{margin:8px 0 16px}
  .adding .tasks{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,148px),1fr));gap:8px}
  .adding .tasks .btn{justify-content:flex-start;text-align:left;overflow-wrap:anywhere;line-height:1.3}
  .adding .btn.wide{padding-block:10px;line-height:1.35}
  .adding .btn.wide small,.nokind small{display:block;margin-top:3px;line-height:1.4}
  .nokind{display:flex;align-items:center;flex-wrap:wrap;gap:8px 12px;padding:10px 14px}
  .nokind>span{flex:1 1 150px;min-width:0;overflow-wrap:anywhere}
  .nokind .btn{margin-left:auto;max-width:100%;overflow-wrap:anywhere}
`;
