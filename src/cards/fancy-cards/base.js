// What the fancy cards share: their base class and the look of the hero, washer, climate and
// rooms cards. These are small dashboard cards (each in an <ha-card>) with animated pictures.

import { callService, stateObj } from '../../shared/ha.js';
import { esc } from '../../shared/text.js';

/** Basics and animations of the hero, washer, climate and rooms cards. */
export const fancyCss = `
    :host{display:block}
    *{box-sizing:border-box}
    .card{position:relative;overflow:hidden;border-radius:24px;color:var(--primary-text-color,#fff);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
    ha-icon{--mdc-icon-size:20px}
    @keyframes spin{to{transform:rotate(360deg)}}
    @keyframes drift{from{transform:translateX(-120px)}to{transform:translateX(920px)}}
    @keyframes fall{from{transform:translateY(-30px)}to{transform:translateY(290px)}}
    @keyframes twinkle{0%,100%{opacity:.25}50%{opacity:1}}
    @keyframes pulse{0%,100%{opacity:.25;transform:scale(1)}50%{opacity:.7;transform:scale(1.04)}}
    @keyframes wave{from{transform:translateX(0)}to{transform:translateX(-80px)}}
    @keyframes rise{0%{transform:translateY(0);opacity:0}20%{opacity:.8}100%{transform:translateY(-46px);opacity:0}}
    @keyframes flicker{0%,100%{opacity:1}50%{opacity:.75}}
  `;

/**
 * Base class of the fancy cards. A card provides:
 *   static defaults    default config; the card's YAML config is merged over it
 *   signature(hass)    a string that changes whenever the card must be redrawn
 *   render()           draws the card into this.shadowRoot
 * and may provide onAction(dataset) for clicks on elements with data-act="...".
 */
export class FancyCard extends HTMLElement {
  static defaults = {};

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._sig = null;
  }

  setConfig(config) {
    this.config = Object.assign({}, this.constructor.defaults, config || {});
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass) {
    this._hass = hass;
    if (!this.config) return;
    let sig;
    try {
      sig = this.signature(hass);
    } catch (e) {
      sig = String(Math.random()); // can't tell what changed: redraw
    }
    if (sig === this._sig) return;
    this._sig = sig;
    try {
      this.render();
    } catch (e) {
      this.shadowRoot.innerHTML = `<ha-card><div style="padding:16px;color:var(--error-color,red)">Card error: ${esc(e.message)}</div></ha-card>`;
      console.error(e);
    }
  }

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 4;
  }

  /** Draws the card again now, even if nothing in HA changed. */
  redraw() {
    this._sig = null;
    this.hass = this._hass;
  }

  /** A signature covering the whole state (with attributes) of these entities. */
  sigOf(hass, ids) {
    return ids
      .map((id) => {
        const s = stateObj(hass, id);
        return s ? s.state + '~' + JSON.stringify(s.attributes) : 'x';
      })
      .join('|');
  }

  /** Makes the elements with data-act="..." buttons: a click calls onAction(their dataset). */
  bindActions() {
    this.shadowRoot.querySelectorAll('[data-act]').forEach((el) => {
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.onAction(el.dataset);
      });
    });
  }

  onAction() {}

  /** Calls an HA service (see callService: HA shows a failure itself). */
  call(domain, service, data) {
    return callService(this._hass, domain, service, data);
  }
}
