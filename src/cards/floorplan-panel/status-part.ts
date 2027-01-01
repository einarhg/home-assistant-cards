// The window behind the button at the top right: the warnings, Home health, and from there the home's settings. It lies over the whole
// map. The map starts over when the settings change, and the window stays: they may have been changed in it.

import { say } from '../../core/say.ts';
import { byUrgency, warnings } from '../../features/warnings/warnings.ts';
import type { Warning } from '../../features/warnings/warnings.ts';
import { closeButton } from '../../ui/close.ts';
import { attributes, draw, html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';
import { motionSwitch } from './motion-switch.ts';
import { statusCss } from './status-styles.ts';

/** A warning, and where a tap on it leads. */
function warningHtml({ level, text, about, icon, room, appliance, entity, settings }: Warning) {
  const tap = settings ? { 'data-status': 'settings' } : room ? { 'data-warningroom': room } : appliance ? { 'data-wash': appliance }
    : { 'data-more': entity ?? '' };
  const words = html`<span>${text}${about && html`<small>${about}</small>`}</span>`;
  return html`<button class="li ${level === 3 ? 'bad' : 'warn'}" ${attributes(tap)}>${
    haIcon(icon ?? (appliance ? 'mdi:basket-unfill' : 'mdi:alert-outline'))}${words}${haIcon('mdi:chevron-right')}</button>`;
}

export class StatusPart {
  card: HomeMap;
  private window: HTMLDialogElement | undefined;
  /** The settings are shown, and not what they were opened from. */
  private inSettings = false;
  private watch = new MutationObserver(() => this.placeAlert());
  private alert = document.createElement('div');

  /** A nested modal hides even the dialog that opened it. Move the same live region with it. */
  private placeAlert() {
    if (!this.inSettings || !this.window) return;
    const top = this.settings?.shadowRoot.querySelector('dialog[open]') ?? this.window;
    if (this.alert.parentNode !== top) top.prepend(this.alert);
  }
  private health: HTMLElementTagNameMap['home-health-card'] | undefined;
  /** It stays when the window closes: whoever looks at the map after a save can still undo it. */
  private settings: HTMLElementTagNameMap['home-settings-card'] | undefined;

  constructor(card: HomeMap) {
    this.card = card;
    this.alert.className = 'urgent';
    this.alert.setAttribute('role', 'alert');
    this.alert.style.cssText = 'background:#982332;color:white;font-weight:700;max-height:25vh;overflow:auto;flex:none;position:sticky;top:0;z-index:4';
  }

  get isOpen() { return !!this.window; }

  open() {
    if (this.window) return;
    const { card } = this, dialog = document.createElement('dialog');
    dialog.className = 'status';
    // Escape and a phone's Back go through the map, a step at a time (tabs-part.ts).
    dialog.setAttribute('closedby', 'none');
    dialog.addEventListener('cancel', (ev) => {
      ev.preventDefault();
      this.back();
    });
    dialog.addEventListener('click', ({ target }) => {
      if (target === dialog) this.leave();
      else if (target instanceof Element && target.closest('.li:not([data-status])')) this.close(); // it leads somewhere on the map
    });
    // Home health closes it, before it opens something else.
    dialog.addEventListener('close', () => { if (this.window === dialog) this.close(); });
    this.window = dialog;
    // Before the page: what is drawn anew there takes away everything behind its beginning.
    card.shadowRoot.prepend(dialog);
    this.draw();
    dialog.showModal();
    card.tabs.sync();
  }

  openSettings() {
    this.settings ??= this.makeSettings();
    this.settings.hass = this.card.hass;
    this.inSettings = true;
    if (this.window) this.draw();
    else this.open();
    this.watch.observe(this.settings.shadowRoot, { subtree: true, attributes: true, attributeFilter: ['open'] });
    this.settings.focusTop();
  }

  private makeSettings() {
    const settings = document.createElement('home-settings-card');
    settings.setAttribute('embedded', '');
    settings.within = { back: () => this.back(), close: () => this.leave() };
    settings.setConfig({});
    return settings;
  }

  /** One step back: in the settings, from them to what they were opened from, or out of the window. */
  back() {
    if (!this.inSettings) return this.close();
    if (this.settings?.stepBack()) return;
    this.watch.disconnect();
    this.alert.remove();
    this.inSettings = false;
    this.draw();
    this.window?.querySelector<HTMLElement>('.to-settings')?.focus();
  }

  /** Closes it, unless something in the settings isn't saved yet: they ask first. */
  private leave() {
    if (!this.inSettings || this.settings?.mayClose()) this.close();
  }

  close() {
    const { window: dialog, card } = this;
    if (!dialog) return;
    this.window = undefined;
    this.health = undefined; // a new visit starts with the most urgent findings
    this.watch.disconnect();
    this.alert.remove();
    this.inSettings = false;
    dialog.close();
    dialog.remove();
    card.tabs.sync();
    // The map may have started over since: then the button that opened it is another one.
    if (!card.shadowRoot.activeElement) card.shadowRoot.getElementById('alc')?.focus({ preventScroll: true });
  }

  /** The map leaves the page. */
  stop() {
    this.close();
    this.settings = undefined;
  }

  /** Goes with every update: Home health and the settings look at more than the map does. */
  setHass(hass: MapHass | undefined) {
    for (const part of [this.health, this.settings]) if (part?.isConnected) part.hass = hass;
  }

  /** The banner over everything: smoke, gas or a leak. */
  drawDanger() {
    const { card } = this, dangers = warnings(card.hass, card.home).filter(({ level }) => level === 3);
    card.classList.toggle('alarmon', dangers.length > 0);
    card.fill('danger', dangers.length ? html`${haIcon(dangers[0]!.icon ?? 'mdi:alert')}<span>${dangers.map(({ text }) => text).join(', ')}</span>` : nothing);
  }

  private makeHealth() {
    const health = document.createElement('home-health-card');
    health.setAttribute('embedded', '');
    health.setConfig({});
    return health;
  }

  draw() {
    const { window: dialog, inSettings, card: { hass, home } } = this;
    if (!dialog) return;
    dialog.classList.toggle('settings', inSettings);
    const items = warnings(hass, home);
    const title = inSettings ? say('Settings') : items.length ? `${say('Warnings')} · ${items.length}` : say('Home health');
    dialog.setAttribute('aria-label', title);
    if (inSettings) {
      const danger = items.filter(({ level }) => level === 3).map(({ text }) => text).join(' · ');
      draw(html`<style>${statusCss}</style>${this.settings}`, dialog);
      this.placeAlert();
      if (this.alert.textContent !== danger) {
        this.alert.textContent = danger;
        this.alert.style.padding = danger ? '12px 16px' : '';
      }
      return;
    }
    this.health ??= this.makeHealth();
    this.health.hass = hass;
    this.health.belowWarnings = items.length > 0;
    draw(html`<style>${statusCss}</style>
      <header>${items.length ? '' : haIcon('mdi:heart-pulse')}<span>${title}</span>${closeButton({ 'data-status': 'close' })}</header>
      <div class="inside"><div class="warning-list">${byUrgency(items).map(({ title, items }) =>
        html`<h3>${title}<b>${items.length}</b></h3>${items.map(warningHtml)}`)}</div>${this.health}</div>
      ${home.devices.some(({ kind }) => kind !== 'person') ? html`<button class="li to-devices" data-status="devices">${haIcon('mdi:devices')}<span>${
        say('All devices')}</span>${haIcon('mdi:chevron-right')}</button>` : ''}
      ${this.card.rest.switchHtml()}${motionSwitch()}
      ${hass?.user?.is_admin ? html`<button class="li to-settings" data-status="settings">${haIcon('mdi:cog-outline')}<span>${
        say('Settings')}</span>${haIcon('mdi:chevron-right')}</button>` : ''}`, dialog);
  }
}
