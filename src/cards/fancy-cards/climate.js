// fancy-climate-card: a round dial per thermostat. The ring shows the room temperature in its
// colour, the dot the target. Drag the ring, or use − and +, to change the target.

import { stateObj } from '../../shared/ha.js';
import { THERMOSTATS } from '../../shared/house.js';
import { arcPath, polar, readThermostat } from '../../shared/dial.js';
import { clamp, oneDecimal } from '../../shared/num.js';
import { esc } from '../../shared/text.js';
import { FancyCard, fancyCss } from './base.js';

// The ring runs from -120° to 120° and shows 10–30 °C.
const FROM = -120;
const TO = 120;
const LOW = 10;
const HIGH = 30;
const angleOf = (t) => FROM + (TO - FROM) * clamp((t - LOW) / (HIGH - LOW), 0, 1);
const tempAt = (angle) => LOW + ((angle - FROM) / (TO - FROM)) * (HIGH - LOW);

class ClimateCard extends FancyCard {
  static defaults = { rooms: THERMOSTATS };

  getGridOptions() {
    return { columns: 24, rows: 7, min_rows: 5 };
  }

  /** While a ring is dragged, or until HA reports a target just set, the dials are not redrawn. */
  set hass(hass) {
    if (this.dragging) {
      this._hass = hass;
      return;
    }
    const p = this.pending;
    if (p) {
      const s = stateObj(hass, p.entity);
      const target = s && s.attributes ? parseFloat(s.attributes.temperature) : NaN;
      if (Date.now() < p.until && !(Math.abs(target - p.temp) < 0.01)) {
        this._hass = hass;
        return;
      }
      this.pending = null;
      this._sig = null;
    }
    super.hass = hass;
  }

  get hass() {
    return this._hass;
  }

  signature(hass) {
    return this.sigOf(
      hass,
      (this.config.rooms || []).map((r) => r.entity),
    );
  }

  /** − and +: one step down or up. */
  onAction(d) {
    const s = stateObj(this._hass, d.ent);
    if (!s) return;
    const min = parseFloat(s.attributes.min_temp) || 7;
    const max = parseFloat(s.attributes.max_temp) || 35;
    const step = parseFloat(s.attributes.target_temp_step) || 0.5;
    const now = parseFloat(s.attributes.temperature);
    if (!Number.isFinite(now)) return;
    this.call('climate', 'set_temperature', { entity_id: d.ent, temperature: clamp(Math.round((now + parseFloat(d.delta) * step) / step) * step, min, max) });
  }

  render() {
    const hass = this._hass;
    const cells = (this.config.rooms || []).map((room) => dial(readThermostat(hass, room.entity), room)).join('');
    this.shadowRoot.innerHTML = `<style>${fancyCss}
        .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        .cell{position:relative;text-align:center;padding:10px 6px 12px;border-radius:22px;color:var(--primary-text-color,#fff);background:linear-gradient(180deg,color-mix(in srgb,var(--c) 10%,transparent),color-mix(in srgb,var(--primary-text-color,#fff) 4%,transparent));border:1px solid color-mix(in srgb,var(--c) 22%,transparent)}
        .cell.hot{border-color:color-mix(in srgb,var(--c) 55%,transparent);box-shadow:0 0 22px color-mix(in srgb,var(--c) 22%,transparent)}
        .cell.off{opacity:.55}
        svg{width:100%;max-width:190px;height:auto}
        .nm{font-size:14px;font-weight:600;margin-top:-4px}
        .pm{display:flex;justify-content:center;gap:14px;margin-top:8px}
        .pb{width:38px;height:38px;border-radius:50%;border:0;font-size:22px;line-height:1;cursor:pointer;color:var(--primary-text-color,#fff);background:color-mix(in srgb,var(--primary-text-color,#fff) 11%,transparent);transition:transform .15s,background .2s}
        .pb:hover{background:color-mix(in srgb,var(--c) 40%,transparent);transform:scale(1.1)}.pb:active{transform:scale(.92)}
      </style><ha-card style="background:none;box-shadow:none;border:none"><div class="grid">${cells}</div></ha-card><style data-v2="">.hit{cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent}.cell.drag .hit{cursor:grabbing}.cell.drag{border-color:color-mix(in srgb,var(--c) 70%,transparent)}.cell.drag svg text:nth-of-type(2){opacity:1;font-weight:700}</style>`;
    this.bindActions();
    this.shadowRoot.querySelectorAll('.cell').forEach((cell) => this.makeDraggable(cell));
  }

  /** Dragging along a dial's ring moves the target dot; letting go sets the target. */
  makeDraggable(cell) {
    const svg = cell.querySelector('svg');
    const ring = cell.querySelector('.hit');
    const entity = cell.querySelector('.pb[data-ent]').dataset.ent;
    const label = svg.querySelectorAll('text')[1];
    const NS = 'http://www.w3.org/2000/svg';

    /** The ring angle under the pointer, or null when the dial isn't laid out. */
    const angleAt = (ev) => {
      const box = svg.getBoundingClientRect();
      if (!box.width) return null;
      const x = (200 * (ev.clientX - box.left)) / box.width;
      const y = (150 * (ev.clientY - box.top)) / box.height;
      return clamp((180 * Math.atan2(x - 100, -(y - 100))) / Math.PI, FROM, TO);
    };
    /** The target for an angle: in steps of the thermostat, within its limits and 10–30 °C. */
    const targetAt = (angle) => {
      const s = stateObj(this._hass, entity);
      const a = (s && s.attributes) || {};
      const step = parseFloat(a.target_temp_step) || 0.5;
      const min = parseFloat(a.min_temp) || 7;
      const max = parseFloat(a.max_temp) || 35;
      return clamp(Math.round(tempAt(angle) / step) * step, Math.max(min, LOW), Math.min(max, HIGH));
    };
    let dot = null;
    const show = (t) => {
      const [x, y] = polar(100, 100, 74, angleOf(t));
      if (!dot) {
        dot = svg.querySelector('circle[r="7"]');
        if (!dot) {
          dot = document.createElementNS(NS, 'circle');
          dot.setAttribute('r', '7');
          dot.setAttribute('fill', '#fff');
          dot.setAttribute('stroke', 'currentColor');
          dot.setAttribute('stroke-width', '3');
          svg.insertBefore(dot, ring);
        }
      }
      dot.setAttribute('cx', x.toFixed(1));
      dot.setAttribute('cy', y.toFixed(1));
      dot.setAttribute('r', '9');
      if (label) label.textContent = 'target ' + t.toFixed(1) + '°';
    };

    let target = null;
    ring.addEventListener('pointerdown', (ev) => {
      const angle = angleAt(ev);
      if (angle == null) return;
      ev.preventDefault();
      ev.stopPropagation();
      try {
        ring.setPointerCapture(ev.pointerId);
      } catch (e) {
        /* not a real pointer */
      }
      this.dragging = true;
      cell.classList.add('drag');
      target = targetAt(angle);
      show(target);
    });
    ring.addEventListener('pointermove', (ev) => {
      if (!this.dragging || !cell.classList.contains('drag')) return;
      const angle = angleAt(ev);
      if (angle == null) return;
      target = targetAt(angle);
      show(target);
    });
    const end = (commit) => {
      if (!cell.classList.contains('drag')) return;
      cell.classList.remove('drag');
      this.dragging = false;
      if (commit && target != null) {
        const s = stateObj(this._hass, entity);
        const now = s && s.attributes ? parseFloat(s.attributes.temperature) : NaN;
        if (!(Math.abs(now - target) < 0.01)) {
          this.pending = { entity, temp: target, until: Date.now() + 5e3 };
          this.call('climate', 'set_temperature', { entity_id: entity, temperature: target });
          return;
        }
      }
      this.redraw();
    };
    ring.addEventListener('pointerup', () => end(true));
    ring.addEventListener('pointercancel', () => end(false));
    ring.addEventListener('click', (ev) => ev.stopPropagation());
  }
}

/** One dial: halo while heating, ring, ticks, target dot, temperatures, name, − and +, and the drag ring. */
function dial(t, room) {
  const end = t.current != null ? angleOf(t.current) : FROM;
  let ticks = '';
  for (let deg = 10; deg <= 30; deg += 2) {
    const a = angleOf(deg);
    const [x1, y1] = polar(100, 100, 62, a);
    const [x2, y2] = polar(100, 100, deg % 10 == 0 ? 54 : 57, a);
    ticks += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="currentColor" stroke-width="${deg % 10 == 0 ? 1.8 : 1}" opacity=".3"/>`;
  }
  let dot = '';
  if (t.target != null) {
    const [x, y] = polar(100, 100, 74, angleOf(t.target));
    dot = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="7" fill="#fff" stroke="${t.color}" stroke-width="3"/>`;
  }
  return `<div class="cell ${t.heating ? 'hot' : ''} ${t.off ? 'off' : ''}" style="--c:${t.color}">
          <svg viewBox="0 0 200 150" role="img" aria-label="${esc(room.name)}" style="overflow: visible;">
            ${t.heating ? `<circle cx="100" cy="100" r="82" fill="${t.color}" opacity=".18" style="animation:pulse 2.4s ease-in-out infinite;transform-origin:100px 100px;transform-box:view-box"/>` : ''}
            <path d="${arcPath(100, 100, 74, FROM, TO)}" fill="none" stroke="currentColor" stroke-width="12" stroke-linecap="round" opacity=".12"/>
            ${t.current != null ? `<path d="${arcPath(100, 100, 74, FROM, Math.max(end, -119))}" fill="none" stroke="${t.color}" stroke-width="12" stroke-linecap="round" style="filter:drop-shadow(0 0 6px ${t.color})"/>` : ''}
            ${ticks}${dot}
            <text x="100" y="104" text-anchor="middle" font-size="38" font-weight="300" fill="currentColor" font-family="inherit">${t.current == null ? '–' : oneDecimal(t.current)}<tspan font-size="18" dy="-14">°</tspan></text>
            <text x="100" y="124" text-anchor="middle" font-size="12" fill="currentColor" opacity=".65" font-family="inherit">${t.off ? 'OFF' : t.target != null ? 'target ' + oneDecimal(t.target) + '°' : ''}</text>

          <path d="${arcPath(100, 100, 74, FROM, TO)}" fill="none" stroke="transparent" stroke-width="34" stroke-linecap="round" pointer-events="stroke" class="hit"></path></svg>
          <div class="nm">${esc(room.name)}</div>
          <div class="pm"><button class="pb" data-act="temp" data-ent="${esc(room.entity)}" data-delta="-1" aria-label="Lower">−</button><button class="pb" data-act="temp" data-ent="${esc(room.entity)}" data-delta="1" aria-label="Raise">+</button></div>
        </div>`;
}

export const climate = ['fancy-climate-card', ClimateCard, { name: 'Fancy climate dials', description: 'Round thermostat dials' }];
