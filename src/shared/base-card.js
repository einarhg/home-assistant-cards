// Base class for the full-page cards. It does the plumbing every card needs, so a card
// file only says what to show and what its buttons do.
//
// A card extends BaseCard and provides:
//   static defaults        default config; the card's YAML config is merged over it
//   static styles          the card's CSS (one string)
//   signature(hass)        a string that changes whenever the card must be redrawn
//   render()               returns the card's HTML (BaseCard adds the <style> and the toast)
//   onAction(data, el)     a click on an element with data-a="..."; `data` is its dataset
// and may provide:
//   afterRender()          runs after each redraw
//   quietUpdate()          runs on HA updates that didn't change the signature
//   getCardSize()
//
// Redrawing is cheap but resets the page (scroll inside elements, open overlays), so cards
// redraw only when their signature changes, not on every HA update.

import { esc } from './text.js';
import { toastCss } from './styles.js';

export class BaseCard extends HTMLElement {
  static defaults = {};
  static styles = '';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._sig = null;
    // One click listener for the whole card: any element with data-a="<action>" is a button.
    this.shadowRoot.addEventListener('click', (ev) => {
      const el = ev.target.closest ? ev.target.closest('[data-a]') : null;
      if (!el) return;
      ev.stopPropagation();
      this.onAction(el.dataset, el);
    });
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config) {
    this.config = Object.assign({}, this.constructor.defaults, config || {});
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.config) return;
    const sig = this.signature(hass);
    if (sig !== this._sig) {
      this._sig = sig;
      this._draw();
    } else this.quietUpdate();
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 1;
  }

  /** Draws the card again now, even if nothing in HA changed (after a click changed the card's own state). */
  redraw() {
    this._sig = null;
    this.hass = this._hass;
  }

  /** Calls an HA service. A failure shows as a toast instead of disappearing silently. */
  call(domain, service, data) {
    if (!this._hass) return Promise.resolve();
    return Promise.resolve(this._hass.callService(domain, service, data)).catch((e) => this.toast('Failed: ' + ((e && e.message) || 'error')));
  }

  /** Shows a short message at the bottom of the screen for about two seconds. */
  toast(text) {
    const el = this.shadowRoot.querySelector('.toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
  }

  afterRender() {}

  quietUpdate() {}

  onAction() {}

  _draw() {
    try {
      this.shadowRoot.innerHTML = `<style>${this.constructor.styles}${toastCss}</style>${this.render()}<div class="toast"></div>`;
      this.afterRender();
    } catch (e) {
      this.shadowRoot.innerHTML = `<div style="padding:16px;color:#f66">Card error: ${esc(e.message)}</div>`;
      console.error(e);
    }
  }
}

/**
 * Registers a card element and lists it in HA's card picker. Does nothing if the element
 * already exists, so loading the file twice is harmless.
 */
export function defineCard(tag, cardClass, info) {
  if (customElements.get(tag)) return;
  customElements.define(tag, cardClass);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: tag, ...info });
}
