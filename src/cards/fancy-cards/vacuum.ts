// fancy-vacuum-card: the robot (driving its rows while it cleans), its status, battery, and this clean's
// area and time; a button to start, or to stop and go home.

import { openMoreInfo } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { devicesOf } from '../../home/home.ts';
import { robotMotionCss, robotSvg } from '../../devices/vacuum/drawing.ts';
import {
  VacuumControl, canDo, cleanedWords, everywhereKey, everywhereText, moduleOf, readVacuum, settleStart, vacuumColour,
} from '../../devices/vacuum/index.ts';
import { armedAttributes, ConfirmTap } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { FancyCard, fancyControls } from './base.ts';

class VacuumCard extends FancyCard {
  protected override deviceKind = 'vacuum' as const;
  private control = new VacuumControl(this);
  private confirm = new ConfirmTap(() => this.redraw(), { root: this.shadowRoot });
  override stop() { this.confirm.clear(); }

  private get vacuum() {
    const all = devicesOf(this.home, 'vacuum');
    return all.find(({ id }) => id === this.config.device) ?? all[0];
  }

  getGridOptions() {
    return { columns: 12, rows: 3, min_rows: 2 };
  }

  override getCardSize() {
    return 3;
  }

  override signature(hass: typeof this.hass) {
    const { vacuum } = this;
    return vacuum ? this.sigOf(hass, moduleOf(vacuum).watches(vacuum)) + '|' + this.control.busy(vacuum) : '';
  }

  override onAction(d: DOMStringMap) {
    const { vacuum } = this;
    if (!vacuum) return;
    if (d.act === 'go') void this.control.toggle(vacuum, [], this.confirm);
    else if (d.act === 'info') openMoreInfo(this, vacuum.entity);
  }

  override render() {
    const { vacuum, hass } = this;
    if (!vacuum) return html`<div>${say('This home has no robot vacuum in its settings')}</div>`;
    const v = readVacuum(hass, vacuum);
    const name = this.config.name ?? vacuum.name;
    const battery = v.battery == null ? null : Math.round(v.battery);
    const progress = v.cleaning ? cleanedWords(v, this.home.units).join(' · ') : '';
    const color = vacuumColour(v);
    const tens = battery == null || battery >= 95 ? '' : `-${Math.max(10, 10 * Math.round(battery / 10))}`;
    const level = battery == null ? '' : html`<span>${haIcon(`mdi:battery${tens}`)}${battery}%</span>`;
    settleStart(hass, vacuum, this.confirm);
    const armed = this.confirm.isArmed(everywhereKey(vacuum));
    const text = v.cleaning ? say('Stop & go home') : v.paused ? say('Resume') : everywhereText(this.home, vacuum);
    const label = { 'aria-label': text + ' · ' + name, ...(armed && armedAttributes(true, text)) };
    const dead = v.offline || (!v.cleaning && !canDo(hass, vacuum, { do: 'start' }));
    return html`<ha-card style="background:none;border:none;box-shadow:none"><div class="card" style="--c:${color}">
      <div class="info" data-act="info" role="button" tabindex="0">${robotSvg(name, v.cleaning, color)}<div class="txt">
        <div class="nm">${name}</div><div class="stt">${armed ? say('Tap again: {name}', { name: text }) : this.control.busy(vacuum) || v.text}</div>
        <div class="mt">${level}${progress ? html`<span>${progress}</span>` : ''}</div></div></div>
      <button class="btn ${v.cleaning ? 'on' : armed ? 'arm' : 'go'}" data-act="go" ${attributes(label)} ?disabled=${dead}>
        ${haIcon(`mdi:${v.cleaning ? 'home-import-outline' : armed ? 'alert' : 'play'}`)}<span>${text}</span></button>
    </div></ha-card>`;
  }

  /** --c: the colour of what it does. */
  static override styles = `
          ${fancyControls}${robotMotionCss}
          .card{display:flex;align-items:center;gap:14px;padding:14px 16px}
          .info{display:flex;align-items:center;gap:14px;flex:1;min-width:0;cursor:pointer}
          .bot{width:64px;height:64px;flex:none}
          .txt{flex:1;min-width:0}
          .nm{font-size:15px;font-weight:600}
          .stt{font-size:13px;font-weight:600;color:color-mix(in srgb,var(--c) 55%,var(--primary-text-color,#fff));
            margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .mt{font-size:12px;opacity:.7;margin-top:2px;display:flex;gap:10px;align-items:center}
          .mt ha-icon{--mdc-icon-size:15px;margin-right:2px;vertical-align:-3px}
          .btn{font-size:13px}
          @media(max-width:420px){.btn:not(.arm) span{display:none}.btn.arm{max-width:50%}.stt{white-space:normal}.btn{padding:0 12px}}`;
}

export const vacuum = ['fancy-vacuum-card', VacuumCard, {
  name: 'Fancy robot vacuum', description: 'Start cleanup / stop and go home',
}] as const;
