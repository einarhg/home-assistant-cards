// fancy-vacuum-card: the robot (roaming while it cleans), its status, battery, and this clean's
// area and time; a button to start, or to stop and go home, and one to open the map page.

import { navigate, openMoreInfo, stateOf } from '../../shared/ha.js';
import { MAP_PAGE } from '../../shared/house.js';
import { esc } from '../../shared/text.js';
import { VACUUM, isCleaning, readVacuum, robotBody } from '../../shared/vacuum.js';
import { FancyCard } from './base.js';

class VacuumCard extends FancyCard {
  static defaults = { name: 'Robot vacuum', ...VACUUM, map_path: MAP_PAGE };

  getGridOptions() {
    return { columns: 12, rows: 3, min_rows: 2 };
  }

  getCardSize() {
    return 3;
  }

  signature(hass) {
    const c = this.config;
    return [c.vacuum, c.status, c.battery, c.area, c.time].map((id) => stateOf(hass, id)).join('|') + '|' + (this.busy || '');
  }

  onAction(d) {
    const c = this.config;
    if (d.act === 'go') {
      const cleaning = isCleaning(this._hass, c.vacuum, c.status);
      this.call('vacuum', cleaning ? 'return_to_base' : 'start', { entity_id: c.vacuum });
      // Shows "Starting…" or "Heading home…" for a few seconds, until HA catches up.
      this.busy = cleaning ? 'Heading home…' : 'Starting…';
      clearTimeout(this._busyTimer);
      this._busyTimer = setTimeout(() => {
        this.busy = '';
        this.redraw();
      }, 6e3);
      this.redraw();
    } else if (d.act === 'map') navigate(c.map_path);
    else if (d.act === 'info') openMoreInfo(this, c.vacuum);
  }

  render() {
    const hass = this._hass;
    const c = this.config;
    const v = readVacuum(hass, c.vacuum, c.status);
    const pct = parseFloat(stateOf(hass, c.battery));
    const battery = Number.isFinite(pct) ? Math.round(pct) : null;
    const area = parseFloat(stateOf(hass, c.area));
    const time = parseFloat(stateOf(hass, c.time));
    const hasArea = Number.isFinite(area);
    const hasTime = Number.isFinite(time);
    const progress =
      v.cleaning && (hasArea || hasTime)
        ? `${hasArea ? (area / 100).toFixed(1) + ' m²' : ''}${hasArea && hasTime ? ' · ' : ''}${hasTime ? Math.max(1, Math.round(time / 60)) + ' min' : ''}`
        : '';
    const color = v.color;
    this.shadowRoot.innerHTML = `<style>
          :host{display:block}*{box-sizing:border-box}ha-icon{--mdc-icon-size:20px}
          @keyframes spin{to{transform:rotate(360deg)}}@keyframes roam{0%,100%{transform:translate(0,0)}25%{transform:translate(6px,-3px)}50%{transform:translate(0,-6px)}75%{transform:translate(-6px,-3px)}}@keyframes pulse{0%,100%{opacity:.3}50%{opacity:.8}}
          .card{position:relative;overflow:hidden;display:flex;align-items:center;gap:14px;padding:14px 16px;border-radius:var(--ha-card-border-radius,16px);color:var(--primary-text-color,#fff);
            background:linear-gradient(135deg,color-mix(in srgb,${color} 18%,var(--card-background-color,#1c1f26)),var(--card-background-color,#1c1f26) 70%);border:1px solid color-mix(in srgb,${color} 30%,transparent);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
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
          .go{display:flex;align-items:center;gap:6px;height:42px;padding:0 16px;border-radius:999px;font-weight:700;font-size:13px;background:${v.cleaning ? '#7c3aed' : '#16a34a'};color:#fff}
          .mp{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,var(--primary-text-color,#fff) 11%,transparent)}
          @media(max-width:420px){.go span{display:none}.go{padding:0 12px}}
        </style><ha-card style="background:none;border:none;box-shadow:none"><div class="card">
          <svg class="bot ${v.cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-act="info" aria-label="${esc(c.name)}">
            <circle class="glow" cx="32" cy="34" r="30" fill="${color}" opacity="${v.cleaning ? '.3' : '.12'}"/>
            ${robotBody(color)}
          </svg>
          <div class="txt" data-act="info"><div class="nm">${esc(c.name)}</div><div class="stt">${esc(this.busy || v.text)}</div>
            <div class="mt">${battery != null ? `<span><ha-icon icon="mdi:battery${battery >= 95 ? '' : '-' + Math.max(10, 10 * Math.round(battery / 10))}"></ha-icon>${battery}%</span>` : ''}${progress ? `<span>${esc(progress)}</span>` : ''}</div></div>
          <div class="btns"><button class="go" data-act="go"><ha-icon icon="${v.cleaning ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon><span>${v.cleaning ? 'Stop &amp; go home' : 'Start cleanup'}</span></button>
            <button class="mp" data-act="map" aria-label="Map"><ha-icon icon="mdi:map-outline"></ha-icon></button></div>
        </div></ha-card>`;
    this.bindActions();
  }
}

export const vacuum = ['fancy-vacuum-card', VacuumCard, { name: 'Fancy robot vacuum', description: 'Start cleanup / stop and go home, with map shortcut' }];
