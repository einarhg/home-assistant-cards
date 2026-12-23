// fancy-music-card: the shared music player (music.ts) for the living room speaker. It sits on ordinary
// dashboards whose theme and background are unknown, so its player is dark navy instead of glass
// (the white text stays readable on a light theme).

import { SPEAKER } from '../../home/house.ts';
import { bindPlayer, openLibrary, playerCss, playerHtml, playerSignature, tickPlayers } from '../../features/music/music.ts';
import { FancyCard } from './base.ts';

class MusicCard extends FancyCard<{ player?: string | undefined; name?: string }> {
  volumeDragging: boolean | undefined;
  library: ReturnType<typeof openLibrary> | null | undefined;
  _timer: ReturnType<typeof setInterval> | undefined;
  protected override get defaults() { return MusicCard.defaults; }
  static defaults = { player: SPEAKER };

  constructor() {
    super();
    bindPlayer(this.shadowRoot, () => ({
      hass: this._hass,
      call: (domain, service, data) => this.call(domain, service, data),
      card: this,
      volumeDrag: (active) => {
        this.volumeDragging = active;
        if (!active) this.redraw();
      },
      library: (id) => {
        if (!this.library) this.library = openLibrary(this, this._hass, id, () => (this.library = null));
      },
    }));
  }

  getGridOptions() {
    return { columns: 12, rows: 4, min_rows: 3 };
  }

  override getCardSize() {
    return 4;
  }

  override shouldUpdate(hass: typeof this._hass) {
    if (this.library) this.library.setHass(hass);
    return !this.volumeDragging;
  }

  connectedCallback() {
    clearInterval(this._timer);
    this._timer = setInterval(() => tickPlayers(this.shadowRoot, this._hass), 1e3);
  }

  disconnectedCallback() {
    clearInterval(this._timer);
    if (this.library) this.library.close();
  }

  override signature(hass: typeof this._hass) {
    return playerSignature(hass, this.config.player);
  }

  override render(): string | void {
    if (!this.config.player) return '<div>No player configured</div>';
    const c = this.config;
    this.shadowRoot.innerHTML = `<style>
          :host{display:block;--pl-bg:rgba(16,22,46,.72);font-family:var(--paper-font-body1_-_font-family,Roboto,-apple-system,sans-serif)}*{box-sizing:border-box}
          ${playerCss}
        </style><ha-card style="background:none;border:none;box-shadow:none;height:100%">${playerHtml(this._hass, c.player, c.name ? { name: c.name } : {})}</ha-card>`;
  }
}

export const music = ['fancy-music-card', MusicCard, { name: 'Fancy music', description: 'Now playing with music library browser' }] as const;
