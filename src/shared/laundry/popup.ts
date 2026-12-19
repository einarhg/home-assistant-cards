import { BaseCard } from '../base-card.ts';
import { openMoreInfo } from '../ha.ts';
import { animationsCss, barCss, cardCss, labelCss, pageCss, pillCss, portraitUnitCss, roundButtonCss, selectCss, textCss } from '../styles.ts';
import { washerDefaults } from './config.ts';
import type { LaundryConfig } from './config.ts';
import { Laundry } from './controller.ts';
import { laundryCss, laundryGrid, laundryLayout } from './styles.ts';

// A standalone host for the map popup. It never mounts an Overview dashboard.
class LaundryPanel extends BaseCard<LaundryConfig> {
  declare timer: ReturnType<typeof setInterval> | undefined;
  declare body: string;

  laundry = new Laundry(this);
  static styles = pageCss({ controls: 'button,select', portraitAt: null }) + animationsCss + cardCss() +
    labelCss + textCss + pillCss + roundButtonCss + barCss + selectCss + laundryGrid + laundryLayout + laundryCss + `
    @media (max-width:980px),(orientation:portrait){${portraitUnitCss}}
    :host{min-height:0;height:auto;background:transparent;overflow:visible}
    .card{margin:0;background:rgba(14,20,44,.82)}`;

  connectedCallback() {
    this.timer = setInterval(() => { if (this.hass) this.update(this.hass); }, 20000);
  }

  disconnectedCallback() {
    clearInterval(this.timer);
    this.laundry.reset();
  }

  shouldUpdate() {
    return this.shadowRoot.activeElement?.tagName !== 'SELECT';
  }

  signature() {
    this.body = this.laundry.render();
    return this.body;
  }

  render() {
    return `<div class="card">${this.body}</div>`;
  }

  onAction(d: DOMStringMap) {
    if (d.a === 'info' && d.e) openMoreInfo(this, d.e);
    else this.laundry.action(d);
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'dashboard-laundry-panel': LaundryPanel;
  }
}

export function createLaundryPanel({ washer, washer_left, laundry }: {
  washer?: string;
  washer_left?: string;
  laundry?: string;
}) {
  const tag = 'dashboard-laundry-panel';
  if (!customElements.get(tag)) customElements.define(tag, LaundryPanel);
  const panel = document.createElement(tag);
  panel.setConfig({ laundry, washer: { ...washerDefaults, op: washer, remaining: washer_left } });
  return panel;
}
