// fancy-music-card: the shared music player (music.js) for the living room speaker, on a glass card.

import { SPEAKER } from '../../shared/house.js';
import { bindPlayer, openLibrary, playerCss, playerHtml, playerSignature, tickPlayers } from '../../shared/music.js';
import { FancyCard } from './base.js';

class MusicCard extends FancyCard {
  static defaults = { name: 'Living room music', player: SPEAKER };

  constructor() {
    super();
    bindPlayer(this.shadowRoot, () => ({
      hass: this._hass,
      call: (domain, service, data) => this.call(domain, service, data),
      card: this,
      library: (id) => {
        if (!this.library) this.library = openLibrary(this, this._hass, id, () => (this.library = null));
      },
    }));
  }

  getGridOptions() {
    return { columns: 12, rows: 4, min_rows: 3 };
  }

  getCardSize() {
    return 4;
  }

  set hass(hass) {
    super.hass = hass;
    if (this.library) this.library.setHass(hass);
  }

  get hass() {
    return this._hass;
  }

  connectedCallback() {
    clearInterval(this._timer);
    this._timer = setInterval(() => tickPlayers(this.shadowRoot, this._hass), 1e3);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    if (this.library) this.library.close();
  }

  signature(hass) {
    return playerSignature(hass, this.config.player);
  }

  render() {
    const c = this.config;
    this.shadowRoot.innerHTML = `<style>
          :host{display:block;--u:7px}*{box-sizing:border-box}
          .card{height:100%;padding:16px 18px;border-radius:var(--ha-card-border-radius,16px);color:#fff;background:linear-gradient(180deg,rgba(20,28,58,.92),rgba(10,14,32,.95));border:1px solid rgba(255,255,255,.12);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
          ${playerCss}
        </style><ha-card style="background:none;border:none;box-shadow:none;height:100%"><div class="card">${playerHtml(this._hass, c.player, { name: c.name })}</div></ha-card>`;
  }
}

export const music = ['fancy-music-card', MusicCard, { name: 'Fancy music', description: 'Now playing with music library browser' }];
