import type { Vacuum } from '../../devices/vacuum/index.ts';
import { createRobotPanel } from '../../features/cleaning/panel.ts';
import type { RobotPart } from '../../features/cleaning/panel.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

export class PopupPart {
  card: HomeMap;
  panel: ReturnType<typeof createRobotPanel> | null = null;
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

  /** One card of a robot. */
  open(vacuum: Vacuum, part: RobotPart) {
    const { shadowRoot: root, hass } = this.card;
    const pop = root.getElementById('wpop');
    if (!pop) return;
    if (this.panel) this.close();
    this.panel = createRobotPanel(vacuum, part);
    this.opener = root.activeElement instanceof HTMLElement ? root.activeElement : null;
    pop.classList.add('open');
    this.panel.hass = hass;
    const box = root.getElementById('wbox');
    if (box) {
      box.appendChild(this.panel);
      box.scrollTop = 0;
    }
    this.card.screen.placePopup(pop);
    pop.querySelector('button')?.focus({ preventScroll: true });
  }
}
