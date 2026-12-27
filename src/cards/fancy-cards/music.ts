// fancy-music-card: the shared music player (features/music/) for one speaker, the home's main one unless set. It sits on ordinary
// dashboards whose theme and background are unknown, so its player is dark navy instead of glass
// (the white text stays readable on a light theme).

import { say } from '../../core/say.ts';
import { devicesOf, mainPlayer } from '../../home/home.ts';
import { LibraryHost, bindPlayer, playerCss, playerHtml, playerSignature, tickPlayers } from '../../features/music/music.ts';
import { buttonCss } from '../../ui/button.ts';
import { html } from '../../ui/html.ts';
import { PANEL } from '../../ui/styles.ts';
import { FancyCard } from './base.ts';

class MusicCard extends FancyCard {
  protected override deviceKind = 'player' as const;
  private volumeDragging = false;
  private library = new LibraryHost(this);
  private timer: ReturnType<typeof setInterval> | undefined;
  private get player() {
    return (devicesOf(this.home, 'player').find(({ id }) => id === this.config.device) ?? mainPlayer(this.home))?.entity;
  }

  constructor() {
    super();
    bindPlayer(this.shadowRoot, () => ({
      hass: this.hass,
      call: (domain, service, data) => this.call(domain, service, data),
      card: this,
      volumeDrag: (active) => {
        this.volumeDragging = active;
        if (!active) this.redraw();
      },
      library: (id) => this.library.open(id),
    }));
  }

  getGridOptions() {
    return { columns: 12, rows: 4, min_rows: 3 };
  }

  override getCardSize() {
    return 4;
  }

  override shouldUpdate() {
    this.library.update();
    return !this.volumeDragging;
  }

  override start() {
    this.timer = setInterval(() => tickPlayers(this.shadowRoot, this.hass), 1e3);
  }

  override stop() {
    clearInterval(this.timer);
    this.library.close();
  }

  override signature(hass: typeof this.hass) {
    return playerSignature(hass, this.player);
  }

  override render() {
    const { player, config: { name } } = this;
    if (!player) return html`<div>${say('This home has no player in its settings')}</div>`;
    return html`<ha-card style="background:none;border:none;box-shadow:none;height:100%">${
      playerHtml(this.hass, this.home, player, name ? { name } : {})}</ha-card>`;
  }

  override afterRender() {
    tickPlayers(this.shadowRoot, this.hass);
  }

  static override styles = `
          :host{display:block;--glass:${PANEL}eb;
            font-family:var(--paper-font-body1_-_font-family,Roboto,-apple-system,sans-serif)}
          *{box-sizing:border-box}
          ${buttonCss}${playerCss}`;
}

export const music = ['fancy-music-card', MusicCard, { name: 'Fancy music', description: 'Now playing with music library browser' }] as const;
