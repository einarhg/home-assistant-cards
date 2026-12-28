// The window behind the button at the top right: the warnings, Home health, and from there the home's settings. It lies over the whole
// map. The map starts over when the settings change, and the window stays: they may have been changed in it.

import { say } from '../../core/say.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import type { Warning } from '../../features/warnings/warnings.ts';
import { closeButton } from '../../ui/close.ts';
import { attributes, draw, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';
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
  private health: HTMLElementTagNameMap['home-health-card'] | undefined;
  /** It stays when the window closes: whoever looks at the map after a save can still undo it. */
  private settings: HTMLElementTagNameMap['home-settings-card'] | undefined;

  constructor(card: HomeMap) {
    this.card = card;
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
    const items = inSettings ? [] : warnings(hass, home);
    const title = inSettings ? say('Settings') : items.length ? `${say('Warnings')} · ${items.length}` : say('Home health');
    dialog.setAttribute('aria-label', title);
    if (inSettings) return draw(html`<style>${statusCss}</style>${this.settings}`, dialog);
    this.health ??= this.makeHealth();
    this.health.hass = hass;
    this.health.belowWarnings = items.length > 0;
    draw(html`<style>${statusCss}</style>
      <header>${items.length ? '' : haIcon('mdi:heart-pulse')}<span>${title}</span>${closeButton({ 'data-status': 'close' })}</header>
      <div class="inside"><div class="warning-list">${items.map(warningHtml)}</div>${this.health}</div>
      ${hass?.user?.is_admin ? html`<button class="li to-settings" data-status="settings">${haIcon('mdi:cog-outline')}<span>${
        say('Settings')}</span>${haIcon('mdi:chevron-right')}</button>` : ''}`, dialog);
  }
}
