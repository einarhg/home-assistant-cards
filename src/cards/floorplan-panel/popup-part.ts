import { createLaundryPanel } from '../../features/laundry/popup.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

export class PopupPart {
  card: HomeMap;
  panel: ReturnType<typeof createLaundryPanel> | HTMLElementTagNameMap['movie-night-card' | 'heating-history-card' | 'vacuum-panel-card'] | null = null;
  private opener: HTMLElement | null = null;

  constructor(card: HomeMap) {
    this.card = card;
  }

  setHass(hass: MapHass | undefined) {
    if (this.panel) this.panel.hass = hass;
  }

  close() {
    const pop = this.card.shadowRoot.getElementById('wpop');
    this.panel?.remove();
    this.panel = null;
    pop?.classList.remove('open');
    this.opener?.focus({ preventScroll: true });
    this.opener = null;
  }

  open(kind: 'washer' | 'movie' | 'climate' | 'settings' | 'dock' | 'parts') {
    const { shadowRoot: root, config, hass } = this.card;
    const pop = root.getElementById('wpop');
    if (!pop) return;
    if (this.panel) this.close();
    if (kind === 'climate') {
      if (!config.heating || !customElements.get('heating-history-card')) {
        this.card.toast('Heating by room is unavailable');
        return;
      }
      const heating = document.createElement('heating-history-card');
      heating.setConfig(config.heating);
      this.panel = heating;
    } else if (kind === 'movie') {
      if (!config.movie || !customElements.get('movie-night-card')) {
        this.card.toast('Movie night is unavailable');
        return;
      }
      const movie = document.createElement('movie-night-card');
      const tv = config.tv?.[0];
      movie.setConfig(tv ? { tv, ...config.movie } : config.movie);
      this.panel = movie;
    } else if (kind !== 'washer') {
      if (!customElements.get('vacuum-panel-card')) {
        this.card.toast('The vacuum’s settings are unavailable');
        return;
      }
      const vacuum = document.createElement('vacuum-panel-card');
      vacuum.setConfig({ only: kind });
      this.panel = vacuum;
    } else this.panel = createLaundryPanel(config);
    if (kind !== 'washer') this.panel.setAttribute('embedded', '');
    this.opener = root.activeElement instanceof HTMLElement ? root.activeElement : null;
    pop.classList.add('open');
    this.panel.hass = hass;
    const box = root.getElementById('wbox');
    if (box) {
      box.appendChild(this.panel);
      box.scrollTop = 0;
    }
    this.card.placePopup(pop);
    pop.querySelector('button')?.focus({ preventScroll: true });
  }
}
