// fancy-climate-card: a round dial per thermostat. The ring shows the room temperature in its
// colour, the dot the target. Drag the ring, or use − and +, to change the target.

import { THERMOSTATS } from '../../shared/house.ts';
import { ThermostatTargets, arcPath, dialAngle, dragDial, polar, readThermostat } from '../../shared/dial.ts';
import { oneDecimal } from '../../shared/num.ts';
import { esc } from '../../shared/text.ts';
import { FancyCard, fancyCss } from './base.ts';

// The ring runs from -120° to 120° and shows 10–30 °C.
const FROM = -120;
const TO = 120;
const angleOf = (t: number) => dialAngle(t, TO);

class ClimateCard extends FancyCard<typeof ClimateCard.defaults> {
  dragging: boolean | undefined;
  protected override get defaults() { return ClimateCard.defaults; }
  static defaults = { rooms: THERMOSTATS };

  getGridOptions() {
    return { columns: 24, rows: 7, min_rows: 5 };
  }

  targets = new ThermostatTargets(this);

  override setConfig(config?: Partial<typeof ClimateCard.defaults> | null) {
    this.targets.cancel();
    this.dragging = false;
    super.setConfig(config);
  }

  disconnectedCallback() {
    this.targets.cancel();
    this.dragging = false;
  }

  override shouldUpdate() {
    return !this.dragging;
  }

  override signature(hass: typeof this._hass) {
    return this.sigOf(
      hass,
      (this.config.rooms || []).map((r) => r.entity),
    );
  }

  /** − and +: one step down or up. */
  override onAction(d: DOMStringMap) {
    if (d.ent) this.targets.step(d.ent, Number(d.delta));
  }

  override render() {
    const hass = this._hass;
    const cells = (this.config.rooms || []).map((room) => dial(readThermostat(hass, room.entity, room.entity ? this.targets.get(room.entity) : null), room)).join('');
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
    for (const cell of this.shadowRoot.querySelectorAll('.cell')) {
      const ring = cell.querySelector<SVGElement>('.hit');
      const id = cell.querySelector<HTMLElement>('[data-ent]')?.dataset.ent;
      if (!ring || !id) continue;
      ring.addEventListener('pointerdown', (ev) => dragDial(ev, ring, this.targets, id, {
        dot: cell.querySelector('circle[r="7"]'), arc: TO, radius: 74,
        lock: (active) => { this.dragging = active; },
      }));
    }
  }
}

/** One dial: halo while heating, ring, ticks, target dot, temperatures, name, − and +, and the drag ring. */
function dial(t: ReturnType<typeof readThermostat>, room: typeof THERMOSTATS[number]) {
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

export const climate = ['fancy-climate-card', ClimateCard, { name: 'Fancy climate dials', description: 'Round thermostat dials' }] as const;
