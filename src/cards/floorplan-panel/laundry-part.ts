import { createLaundryPanel } from '../../shared/laundry/popup.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

export class LaundryPart {
  declare card: HomeMap;
  declare panel: ReturnType<typeof createLaundryPanel> | null | undefined;

  constructor(card: HomeMap) {
    this.card = card;
  }

  setHass(hass: MapHass | undefined) {
    if (this.panel) this.panel.hass = hass;
  }

  open(open: boolean) {
    const { shadowRoot: root, config, hass } = this.card;
    const pop = root.getElementById('wpop');
    this.panel?.remove();
    this.panel = null;
    if (!pop) return;
    pop.classList.toggle('open', open);
    if (!open) return;
    this.panel = createLaundryPanel(config);
    this.panel.hass = hass;
    root.getElementById('wbox')?.appendChild(this.panel);
    this.card.placePopup(pop);
  }
}
