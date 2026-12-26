import type { Vacuum } from '../../devices/vacuum/index.ts';
import { createRobotPanel } from '../../features/cleaning/panel.ts';
import type { RobotPart } from '../../features/cleaning/panel.ts';
import { html, nothing } from '../../ui/html.ts';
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
    this.panel = null;
    this.card.fill('wbox', nothing);
    this.card.shadowRoot.getElementById('wpop')?.classList.remove('open');
    this.cover(false);
    this.opener?.focus({ preventScroll: true });
    this.opener = null;
    this.card.tabs.sync();
  }

  /** The page behind it can be seen, but not used. */
  private cover(on: boolean) {
    for (const el of this.card.shadowRoot.querySelectorAll<HTMLElement>('#root,.low')) el.inert = on;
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
    this.cover(true);
    this.panel.hass = hass;
    this.card.fill('wbox', html`${this.panel}`);
    root.getElementById('wbox')!.scrollTop = 0;
    this.card.screen.placePopup(pop);
    pop.querySelector('button')?.focus({ preventScroll: true });
    this.card.tabs.sync();
  }
}
