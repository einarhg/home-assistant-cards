// fancy-vacuum-card: the robot (roaming while it cleans), its status, battery, and this clean's
// area and time; a button to start, or to stop and go home, and one to open the map page.

import { navigate, openMoreInfo } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { devicesOf } from '../../home/home.ts';
import { esc } from '../../core/text.ts';
import { robotBody } from '../../devices/vacuum/drawing.ts';
import { VacuumControl, cleanedWords, moduleOf, readVacuum, vacuumColour } from '../../devices/vacuum/index.ts';
import { haIcon } from '../../ui/icon.ts';
import { FancyCard } from './base.ts';

class VacuumCard extends FancyCard {
  private control = new VacuumControl(this);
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
    const { vacuum, home: { pages } } = this;
    if (!vacuum) return;
    if (d.act === 'go') void this.control.toggle(vacuum);
    else if (d.act === 'map' && pages.vacuum) navigate(pages.vacuum);
    else if (d.act === 'info') openMoreInfo(this, vacuum.entity);
  }

  override render(): string | void {
    const { vacuum, hass } = this;
    if (!vacuum) return `<div>${say('This home has no robot vacuum in its settings')}</div>`;
    const v = readVacuum(hass, vacuum);
    const name = this.config.name ?? vacuum.name;
    const battery = v.battery == null ? null : Math.round(v.battery);
    const progress = v.cleaning ? cleanedWords(v, this.home.units).join(' · ') : '';
    const color = vacuumColour(v);
    const tens = battery == null || battery >= 95 ? '' : `-${Math.max(10, 10 * Math.round(battery / 10))}`;
    const level = battery == null ? '' : `<span>${haIcon(`mdi:battery${tens}`)}${battery}%</span>`;
    const [icon, text] = v.cleaning ? ['mdi:home-import-outline', say('Stop & go home')] : ['mdi:play', say('Start cleanup')];
    this.shadowRoot.innerHTML = `<style>
          :host{display:block}*{box-sizing:border-box}ha-icon{--mdc-icon-size:20px}
          @keyframes spin{to{transform:rotate(360deg)}}
          @keyframes roam{0%,100%{transform:translate(0,0)}25%{transform:translate(6px,-3px)}
            50%{transform:translate(0,-6px)}75%{transform:translate(-6px,-3px)}}
          @keyframes pulse{0%,100%{opacity:.3}50%{opacity:.8}}
          .card{position:relative;overflow:hidden;display:flex;align-items:center;gap:14px;padding:14px 16px;
            border-radius:var(--ha-card-border-radius,16px);color:var(--primary-text-color,#fff);
            background:linear-gradient(135deg,color-mix(in srgb,${color} 18%,var(--card-background-color,#1c1f26)),var(--card-background-color,#1c1f26) 70%);
            border:1px solid color-mix(in srgb,${color} 30%,transparent);
            font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
          .bot{width:64px;height:64px;flex:none;cursor:pointer}
          .bot .b{transform-box:view-box;transform-origin:32px 32px}
          .bot.on .b{animation:roam 4s ease-in-out infinite}
          .bot.on .br{animation:spin .6s linear infinite;transform-box:view-box;transform-origin:32px 32px}
          .bot.on .glow{animation:pulse 1.6s ease-in-out infinite}
          .txt{flex:1;min-width:0;cursor:pointer}
          .nm{font-size:15px;font-weight:600}
          .stt{font-size:13px;font-weight:600;color:${color};margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
          .mt{font-size:12px;opacity:.7;margin-top:2px;display:flex;gap:10px;align-items:center}
          .mt ha-icon{--mdc-icon-size:15px;margin-right:2px;vertical-align:-3px}
          .btns{display:flex;gap:8px;flex:none}
          button{font-family:inherit;border:0;cursor:pointer;color:inherit;-webkit-tap-highlight-color:transparent;transition:transform .12s}
          button:active{transform:scale(.94)}
          .go{display:flex;align-items:center;gap:6px;height:42px;padding:0 16px;border-radius:999px;font-weight:700;
            font-size:13px;background:${v.cleaning ? '#7c3aed' : '#16a34a'};color:#fff}
          .mp{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;
            background:color-mix(in srgb,var(--primary-text-color,#fff) 11%,transparent)}
          @media(max-width:420px){.go span{display:none}.go{padding:0 12px}}
        </style><ha-card style="background:none;border:none;box-shadow:none"><div class="card">
          <svg class="bot ${v.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-act="info" aria-label="${esc(name)}">
            <circle class="glow" cx="32" cy="34" r="30" fill="${color}" opacity="${v.cleaning ? '.3' : '.12'}"/>
            ${robotBody(color)}
          </svg>
          <div class="txt" data-act="info"><div class="nm">${esc(name)}</div><div class="stt">${esc(this.control.busy(vacuum) || v.text)}</div>
            <div class="mt">${level}${progress ? `<span>${esc(progress)}</span>` : ''}</div></div>
          <div class="btns"><button class="go" data-act="go">${haIcon(icon)}<span>${text}</span></button>
            ${this.home.pages.vacuum ? `<button class="mp" data-act="map" aria-label="${say('Map')}">${haIcon('mdi:map-outline')}</button>` : ''}</div>
        </div></ha-card>`;
  }
}

export const vacuum = ['fancy-vacuum-card', VacuumCard, {
  name: 'Fancy robot vacuum', description: 'Start cleanup / stop and go home, with map shortcut',
}] as const;
