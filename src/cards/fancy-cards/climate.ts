// fancy-climate-card: a round dial per thermostat. The ring shows the room temperature in its
// colour, the dot the target. Drag the ring, or use − and +, to change the target.

import { ThermostatTargets, readThermostat } from '../../devices/climate/thermostat.ts';
import { dialGlowCss, dialSvg, dragDial } from '../../features/climate/dial.ts';
import type { Room } from '../../home/home.ts';
import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import { FancyCard, fancyControls } from './base.ts';

class ClimateCard extends FancyCard {
  dragging = false;
  private rooms: Room[] = [];

  getGridOptions() {
    return { columns: 24, rows: 7, min_rows: 5 };
  }

  targets = new ThermostatTargets(this);

  constructor() {
    super();
    this.shadowRoot.addEventListener('pointerdown', (ev) => {
      const ring = ev.target instanceof Element ? ev.target.closest<SVGElement>('.hit') : null;
      if (ring && ev instanceof PointerEvent) dragDial(ev, ring, this.targets, ring.dataset.e!, (active) => { this.dragging = active; });
    });
  }

  override reset() {
    this.rooms = this.home.rooms.filter((room) => room.climate);
  }

  override stop(leaving: boolean) {
    if (leaving) this.targets.flush();
    else this.targets.cancel();
    this.dragging = false;
  }

  override shouldUpdate() {
    return !this.dragging;
  }

  override signature(hass: typeof this.hass) {
    return this.sigOf(hass, this.rooms.map((r) => r.climate));
  }

  /** − and +: one step down or up. */
  override onAction(d: DOMStringMap) {
    if (d.ent) this.targets.step(d.ent, Number(d.delta));
  }

  override render() {
    const cells = this.rooms.map((room) => dial(readThermostat(this.hass, room.climate, this.home, this.targets.get(room.climate!)), room));
    return html`<ha-card style="background:none;box-shadow:none;border:none"><div class="grid">${cells}</div></ha-card>`;
  }

  static override styles = `${fancyControls}
        .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        .cell{text-align:center;padding:10px 6px 12px}
        .cell.busy{border-color:color-mix(in srgb,var(--c) 78%,transparent)}
        .cell.off{opacity:.55}
        svg{width:100%;max-width:190px;height:auto;margin-bottom:-16px;overflow:visible}
        ${dialGlowCss}
        .nm{font-size:14px;font-weight:600}
        .pm{display:flex;justify-content:center;gap:14px;margin-top:8px}
        .pm .btn{font-size:22px;line-height:1}
        .hit{cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent}
        .cell.drag .hit{cursor:grabbing}
        .cell.drag{border-color:color-mix(in srgb,var(--c) 70%,transparent)}
        .cell.drag .tg{opacity:1;font-weight:700}`;
}

function dial(t: ReturnType<typeof readThermostat>, room: Room) {
  const step = (by: number, sign: string, label: string) =>
    html`<button class="btn round" data-act="temp" data-ent=${room.climate} data-delta=${by}
      aria-label=${label} ?disabled=${t.target == null}>${sign}</button>`;
  return html`<div class="cell${t.heating || t.cooling ? ' busy' : ''}${t.off ? ' off' : ''}" style="--c:${t.color}">
    ${dialSvg(t, room.climate, { ink: 'currentColor' })}
    <div class="nm">${room.name}</div>
    <div class="pm">${step(-1, '−', say('Lower'))}${step(1, '+', say('Raise'))}</div></div>`;
}

export const climate = ['fancy-climate-card', ClimateCard, { name: 'Fancy climate dials', description: 'Round thermostat dials' }] as const;
