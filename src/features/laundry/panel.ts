// The home's appliances on their own, a card each, for the side panel of the Home Map.

import { openMoreInfo } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { animationsCss, barCss, cardCss, labelCss, pageCss, pillCss, portraitUnitCss, roundButtonCss, selectCss, SKY, textCss, u } from '../../ui/styles.ts';
import { Laundry } from './controller.ts';
import { laundryCss, laundryGrid, laundryLayout } from './styles.ts';

const TAG = 'dashboard-laundry-panel';

class LaundryPanel extends BaseCard<{ appliances: Appliance[] }> {
  protected override get defaults() { return { appliances: [] }; }
  private timer: ReturnType<typeof setInterval> | undefined;
  private body = '';
  private laundries: Laundry[] = [];

  static override styles = pageCss({ controls: 'button,select', portraitAt: null }) + animationsCss + cardCss() +
    labelCss + textCss + pillCss + roundButtonCss + barCss + selectCss + laundryGrid + laundryLayout + laundryCss + `
    @media (max-width:980px),(orientation:portrait){${portraitUnitCss}}
    :host{min-height:0;height:auto;background:transparent;overflow:visible}
    .card{margin:0;scroll-margin:${u(2)} 0}.card+.card{margin-top:10px}.wm{width:${u(15)}}`;

  override reset() {
    this.laundries.forEach((laundry) => laundry.stop());
    this.laundries = this.config.appliances.map((appliance) => new Laundry(this, appliance));
  }

  override start() {
    this.timer = setInterval(() => { if (this.hass) this.update(this.hass); }, 20000);
  }

  override stop() {
    clearInterval(this.timer);
  }

  override shouldUpdate() {
    return this.shadowRoot.activeElement?.tagName !== 'SELECT';
  }

  override signature() {
    this.body = this.config.appliances.map(({ id }, i) => `<section class="card" data-machine="${esc(id)}">${this.laundries[i]!.render()}</section>`).join('');
    return this.body;
  }

  override render() {
    return this.body;
  }

  /** Scrolls to an appliance, and shows for a moment which one it is. */
  find(id: string) {
    const machine = [...this.shadowRoot.querySelectorAll<HTMLElement>('[data-machine]')].find(({ dataset }) => dataset.machine === id);
    machine?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    machine?.animate([{ borderColor: SKY }, { borderColor: SKY, offset: 0.6 }, {}], 1600);
  }

  override onAction(d: DOMStringMap) {
    if (d.a === 'info' && d.e) openMoreInfo(this, d.e);
    else this.laundries.forEach((laundry) => laundry.action(d));
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'dashboard-laundry-panel': LaundryPanel;
  }
}

export function createLaundryPanel(appliances: Appliance[]) {
  if (!customElements.get(TAG)) customElements.define(TAG, LaundryPanel);
  const panel = document.createElement(TAG);
  panel.setConfig({ appliances });
  return panel;
}
