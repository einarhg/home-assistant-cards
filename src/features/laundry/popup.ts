// A room's appliances on their own, for a popup of the Home Map.

import { openMoreInfo } from '../../core/ha.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { animationsCss, barCss, cardCss, labelCss, pageCss, pillCss, portraitUnitCss, roundButtonCss, selectCss, textCss } from '../../ui/styles.ts';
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
    .card{margin:0;background:rgba(14,20,44,.82)}hr{border:0;border-top:1px solid #ffffff1c;margin:18px 0}`;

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
    this.body = this.laundries.map((laundry) => laundry.render()).join('<hr>');
    return this.body;
  }

  override render() {
    return `<div class="card">${this.body}</div>`;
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
