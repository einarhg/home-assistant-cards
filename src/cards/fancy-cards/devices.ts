// fancy-devices-card: every device of the home by room, what needs a look first, with what can be done there. For a dashboard without the map, and for
// what is on no plan.

import { say } from '../../core/say.ts';
import { twoTapCss, ConfirmTap } from '../../ui/confirm-tap.ts';
import { DeviceControls } from '../../features/device-list/actions.ts';
import { devicesHtml } from '../../features/device-list/list.ts';
import { deviceListCss, deviceRowsCss } from '../../features/device-list/styles.ts';
import { watched } from '../../features/device-list/watched.ts';
import { HeaterFeed } from '../../devices/heater/feed.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import { html } from '../../ui/html.ts';
import { openBarCss } from '../../ui/open-bar.ts';
import { sectionCss } from '../../ui/section.ts';
import { selectorCss } from '../../ui/selector.ts';
import { px } from '../../ui/styles.ts';
import { FancyCard, fancyControls } from './base.ts';

class DevicesCard extends FancyCard {
  private confirm = new ConfirmTap(() => this.redraw(), { root: this.shadowRoot });
  private controls = new DeviceControls(this, this.confirm);
  private heaters = new HeaterFeed();

  constructor() {
    super();
    this.controls.bind(this.shadowRoot);
  }

  getGridOptions() {
    return { columns: 24, rows: 'auto' };
  }

  override signature(hass: typeof this.hass) {
    return this.sigOf(hass, this.home.devices.flatMap(watched)) + '|' + this.confirm.armed;
  }

  override onAction(data: DOMStringMap) { this.controls.tap(data); }

  override stop() {
    this.heaters.stop();
    this.confirm.clear();
  }

  override render() {
    const { hass, home, config: { name } } = this;
    if (hass) this.heaters.follow(hass, home, () => this.redraw());
    const rooms = devicesHtml(hass, home, warnings(hass, home), { ...this.controls.look, alone: true });
    return html`<ha-card class="card"><h2>${name ?? say('All devices')}</h2>${
      rooms.length ? html`<div class="rooms">${rooms}</div>` : html`<p>${say('This home has no devices in its settings yet.')}</p>`}</ha-card>`;
  }

  static override styles = `${fancyControls}${selectorCss}${sectionCss}${twoTapCss}${deviceRowsCss.join('')}${openBarCss}${deviceListCss}
    .card{padding:${px(14)}}
    h2{margin:0 0 ${px(10)};font-size:18px;font-weight:600}
    p{margin:0;font-size:14px}
    .rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));align-items:start;gap:${px(10)}}
    .dev-room{border-radius:12px;background:#ffffff0d}`;
}

export const devices = ['fancy-devices-card', DevicesCard, {
  name: 'Fancy device list', description: 'Every device by room, what needs a look first',
}] as const;
