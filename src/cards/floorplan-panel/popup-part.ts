import type { Vacuum } from '../../devices/vacuum/index.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

export class PopupPart {
  card: HomeMap;
  panel: HTMLElementTagNameMap['vacuum-panel-card'] | null = null;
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

  /** One card of a robot's page. */
  open(vacuum: Vacuum, only: 'settings' | 'dock' | 'parts') {
    const { shadowRoot: root, hass } = this.card;
    const pop = root.getElementById('wpop');
    if (!pop) return;
    if (this.panel) this.close();
    this.panel = document.createElement('vacuum-panel-card');
    this.panel.setConfig({ vacuum: vacuum.id, only });
    this.panel.setAttribute('embedded', '');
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
