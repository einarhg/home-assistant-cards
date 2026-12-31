// The tabs that are filled by the devices of a home: Security and Energy. The side panel lists the devices that belong there, also those that are
// in no room, and what needs a look is first. What a device says and can do comes from the settings and from its module, so a home builds these
// tabs without a change here. docs/tabs.md is the guide for whoever does.

import { say } from '../../core/say.ts';
import type { Word } from '../../core/languages.ts';
import { tabRequest } from '../../features/setup/page/llm.ts';
import { collectionButton } from '../../features/actions/actions.ts';
import { collectionHtml, devicesHtml } from '../../features/device-list/list.ts';
import { deviceSections } from '../../features/device-list/rows.ts';
import { energyNow } from '../../features/energy/now.ts';
import { energyHtml } from '../../features/energy/view.ts';
import { guardsHtml, isAtRest } from '../../features/warnings/guards.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import { devicesOn } from '../../home/home.ts';
import type { Device } from '../../home/home.ts';
import { DEVICE_TABS } from '../../home/settings.ts';
import type { DeviceTab } from '../../home/settings.ts';
import { copyText } from '../../ui/clipboard.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import { backToMap } from './overlay-part.ts';
import type { Overlay } from './overlay-part.ts';

const EMPTY: Readonly<Record<DeviceTab, Word>> = {
  security: 'Nothing is on this tab yet. It is for locks, doors, detectors, windows, an alarm system and cameras.',
  energy: 'Nothing is on this tab yet. It is for meters, solar panels, batteries, chargers and what uses much power.',
};

export class DeviceTabPart {
  card: HomeMap;

  constructor(card: HomeMap) {
    this.card = card;
  }

  private get open() {
    return DEVICE_TABS.find((tab) => tab === this.card.tabs.tab);
  }

  draw() {
    const { open, card, card: { hass, home } } = this;
    if (home.collections?.some(c => c.id === card.tabs.tab)) {
      card.fill('device-tab', html`${collectionHtml(hass, home, card.tabs.tab, card.sheet.devices.look,
        action => collectionButton(hass, card.confirm.armed, action))}`);
      return;
    }
    if (!open) return;
    // In the order of the warnings, the worst first. Then what is open or unlocked, and the others as they are in the settings.
    const worst = warnings(hass, home);
    const placeOf = ({ entity, id }: { entity: string; id: string }) => {
      const i = worst.findIndex(w => w.entity === entity || w.appliance === id);
      return i < 0 ? worst.length : i;
    };
    const isQuiet = (device: Device) => Number(open !== 'security' || isAtRest(hass, device));
    const devices = devicesOn(home, open).sort((a, b) => placeOf(a) - placeOf(b) || isQuiet(a) - isQuiet(b));
    const now = open === 'energy' ? energyNow(hass, home) : undefined;
    const first = open === 'security' ? guardsHtml(hass, devices) : now ? energyHtml(now) : '';
    card.fill('device-tab', devices.length || now ? html`${first}${
      deviceSections(hass, devices, { ...card.sheet.devices.look, ...(now && { told: now.told }) })}` : this.emptyHtml(open));
  }

  /** What belongs here. Whoever may change the settings gets the words for an LLM, which can fill it. */
  private emptyHtml(tab: DeviceTab) {
    return html`<p class="dt-empty">${say(EMPTY[tab])}</p>${this.card.hass?.user?.is_admin
      ? html`<button class="btn wide" data-request=${tab}>${haIcon('mdi:creation')}${say('Copy this for an LLM')}</button>` : ''}`;
  }

  /** Every device of the home over the plan, also those that are on no plan. */
  readonly overlay: Overlay = {
    name: 'over-devices',
    title: () => say('All devices'),
    html: () => {
      const { card: { hass, home, sheet } } = this;
      return html`<div class="over-head"><b>${say('All devices')}</b><span></span>${backToMap()}</div>
        <div class="tiles by-room">${devicesHtml(hass, home, warnings(hass, home), sheet.devices.look)}</div>`;
    },
  };

  async copyRequest(tab: string) {
    const copied = await copyText(tabRequest(tab as DeviceTab));
    this.card.toast(say(copied ? 'Copied. Give it to an LLM that can reach your Home Assistant' : 'Could not copy'));
  }
}
