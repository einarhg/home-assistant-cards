// fancy-devices-card: every device of the home by room, what needs a look first, with what can be done there. For a dashboard without the map, and for
// what is on no plan.

import { say } from '../../core/say.ts';
import { MINUTE } from '../../core/time.ts';
import { isTimed, timedReadings } from '../../devices/other/index.ts';
import { devicesOf } from '../../home/home.ts';
import { twoTapCss, ConfirmTap } from '../../ui/confirm-tap.ts';
import { DeviceControls } from '../../features/device-list/actions.ts';
import { collectionButton, runAction, settleActions } from '../../features/actions/actions.ts';
import { collectionHtml, devicesHtml } from '../../features/device-list/list.ts';
import { deviceListCss, deviceRowsCss } from '../../features/device-list/styles.ts';
import { watched } from '../../features/device-list/watched.ts';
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
  private refresh?: ReturnType<typeof setInterval> | undefined;
  override start() {
    // Only where time alone may change something. It draws when it did.
    if (devicesOf(this.home, 'other').some(isTimed)) this.refresh = setInterval(() => this.update(this.hass), MINUTE);
  }

  constructor() {
    super();
    this.controls.bind(this.shadowRoot);
  }

  getGridOptions() {
    return { columns: 24, rows: 'auto' };
  }

  override signature(hass: typeof this.hass) {
    return this.sigOf(hass, [...this.home.devices.flatMap(watched), ...this.home.actions.map(a => a.run)]) + '|' + this.confirm.armed
      + JSON.stringify(timedReadings(hass, devicesOf(this.home, 'other'), this.home));
  }

  override onAction(data: DOMStringMap) {
    if (data.act !== 'collection') return void this.controls.tap(data);
    const action = this.home.actions.find(a => a.id === data.collection);
    if (action) runAction(this, action, this.confirm);
    this.redraw();
  }

  override stop() {
    clearInterval(this.refresh);
    this.confirm.clear();
  }

  override render() {
    const { hass, home, config: { name } } = this;
    const id = this.config.collection;
    if (id) {
      settleActions(hass, home.actions, this.confirm);
      const title = home.collections?.find(c => c.id === id)?.name ?? id;
      return html`<ha-card class="card"><h2>${name ?? title}</h2>${collectionHtml(hass, home, id, { ...this.controls.look, alone: true },
        action => collectionButton(hass, this.confirm.armed, action, true))}</ha-card>`;
    }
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
