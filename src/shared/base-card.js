// Base class for all dashboard cards. It does the plumbing every card needs, so a card
// file only says what to show and what its buttons do.
//
// A card extends BaseCard and provides:
//   static defaults        default config; the card's YAML config is merged over it
//   static styles          the card's CSS (one string)
//   signature(hass)        a string that changes whenever the card must be redrawn
//   render()               returns body HTML for the default frame or draws into the shadow root
//   onAction(data, el)     a click on an element with data-a="..."; `data` is its dataset
// and may provide:
//   actionKey (static)     use a different data attribute for actions
//   shouldUpdate(hass)     false while a drag or popup must keep its DOM
//   update(hass)           override for section-by-section rendering and signatures
//   afterRender()          runs after each redraw
//   quietUpdate()          runs on HA updates that didn't change the signature
//   getCardSize()
//
// Redrawing is cheap but resets the page (scroll inside elements, open overlays), so cards
// redraw only when their signature changes, not on every HA update.

import { bindPressFeedback } from './press.js';
import { callService, stateObj } from './ha.ts';
import { esc } from './text.ts';
import { toastCss } from './styles.ts';

export class BaseCard extends HTMLElement {
  static defaults = {};
  static styles = '';
  static actionKey = 'a';

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    bindPressFeedback(this.shadowRoot);
    this._sig = null;
    const selector = '[data-' + this.constructor.actionKey + ']';
    this.shadowRoot.addEventListener('click', (ev) => {
      const el = ev.target.closest ? ev.target.closest(selector) : null;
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
    if (this.config) this.update(hass);
  }

  update(hass) {
    if (!this.shouldUpdate(hass)) {
      this._sig = null;
      return;
    }
    let sig;
    try {
      sig = this.signature(hass);
    } catch {
      sig = Symbol(); // incomplete entity data, try a full render
    }
    if (sig !== this._sig) {
      this._sig = sig;
      try {
        this._draw();
      } catch (e) {
        this._sig = null;
        this.shadowRoot.innerHTML = `<div style="padding:16px;color:#f66">Card error: ${esc(e.message)}</div>`;
        console.error(e);
      }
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

  /** Calls an HA service (see callService: HA shows a failure itself). */
  call(domain, service, data, target) {
    return callService(this._hass, domain, service, data, target);
  }

  /** Only acknowledge an action once HA accepts it. HA reports failures itself. */
  async report(request, message) {
    if (await request) this.toast(message);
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

  shouldUpdate() {
    return true;
  }

  sigOf(hass, ids) {
    return ids.map((id) => {
      const s = stateObj(hass, id);
      return s ? s.state + '~' + JSON.stringify(s.attributes) : 'x';
    }).join('|');
  }

  _draw() {
    // Full pages can return a body, self-contained views render into the root directly.
    const body = this.render();
    if (body !== undefined) this.shadowRoot.innerHTML = `<style>${this.constructor.styles}${toastCss}</style>${body}<div class="toast"></div>`;
    this.afterRender();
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
