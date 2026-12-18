// The laundry popup: the overview card, showing only its laundry section, over the map.

import { openMoreInfo } from '../../shared/ha.js';
import { laundryOnlyCss } from './styles.js';

export class LaundryPart {
  constructor(card) {
    this.card = card;
    this.overview = null; // the overview card in the popup, while it is open
  }

  setHass(hass) {
    if (this.overview) this.overview.hass = hass;
  }

  /** Opens (or closes) the popup. Without the overview card, HA's washer details open instead. */
  open(open) {
    const sr = this.card.shadowRoot;
    const pop = sr.getElementById('wpop');
    const box = sr.getElementById('wbox');
    if (this.overview) {
      if (this.overview.parentNode) this.overview.parentNode.removeChild(this.overview);
      this.overview = null;
    }
    if (!open) {
      pop.classList.remove('open');
      return;
    }
    if (!customElements.get('overview-panel-card')) {
      openMoreInfo(this.card, this.card.config.washer);
      return;
    }
    const card = document.createElement('overview-panel-card');
    card.setConfig({});
    box.appendChild(card);
    this.overview = card;
    card.hass = this.card.hass;
    const restyle = () => {
      if (card.shadowRoot && !card.shadowRoot.getElementById('fpw')) {
        const style = document.createElement('style');
        style.id = 'fpw';
        style.textContent = laundryOnlyCss;
        card.shadowRoot.appendChild(style);
      }
    };
    restyle();
    setTimeout(restyle, 60);
    pop.classList.add('open');
    this.card.placePopup(pop);
  }
}
