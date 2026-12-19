import { createLaundryPanel } from '../../shared/laundry/popup.ts';

export class LaundryPart {
  constructor(card) {
    this.card = card;
  }

  setHass(hass) {
    if (this.panel) this.panel.hass = hass;
  }

  open(open) {
    const { shadowRoot: root, config, hass } = this.card;
    const pop = root.getElementById('wpop');
    this.panel?.remove();
    this.panel = null;
    pop.classList.toggle('open', open);
    if (!open) return;
    this.panel = createLaundryPanel(config);
    this.panel.hass = hass;
    root.getElementById('wbox').appendChild(this.panel);
    this.card.placePopup(pop);
  }
}
