// The home's appliances on their own, a card each, for the side panel of the Home Map.

import { openMoreInfo } from '../../core/ha.ts';
import { devicesOf } from '../../home/home.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { html } from '../../ui/html.ts';
import { buttonCss } from '../../ui/button.ts';
import { selectorCss } from '../../ui/selector.ts';
import { animationsCss, barCss, cardCss, labelCss, pageCss, px, SKY } from '../../ui/styles.ts';
import { Laundry } from './controller.ts';
import { laundryCss } from './styles.ts';

const TAG = 'dashboard-laundry-panel';

class LaundryPanel extends BaseCard<object> {
  protected override get defaults() { return {}; }
  private timer: ReturnType<typeof setInterval> | undefined;
  private laundries: Laundry[] = [];

  static override styles = pageCss({ controls: 'button,select', portraitAt: null }) + animationsCss + cardCss + labelCss + buttonCss + selectorCss
    + barCss + laundryCss + `
    :host{min-height:0;height:auto;background:transparent;overflow:visible}
    .card{scroll-margin:${px(10)} 0}.card+.card{margin-top:${px(10)}}`;

  override reset() {
    this.laundries.forEach((laundry) => laundry.stop());
    this.laundries = devicesOf(this.home, 'appliance').map((appliance) => new Laundry(this, appliance));
  }

  override start() {
    this.timer = setInterval(() => { if (this.hass) this.update(this.hass); }, 20000);
  }

  override stop() {
    clearInterval(this.timer);
  }

  override render() {
    return html`${this.laundries.map((laundry) => html`<section class="card" data-machine=${laundry.id}>${laundry.render()}</section>`)}`;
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

if (!customElements.get(TAG)) customElements.define(TAG, LaundryPanel);

export function createLaundryPanel() {
  const panel = document.createElement(TAG);
  panel.setConfig({});
  return panel;
}
