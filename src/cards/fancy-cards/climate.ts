// fancy-climate-card: a round dial per thermostat. The ring shows the room temperature in its
// colour, the dot the target. Drag the ring, or use − and +, to change the target.

import { ThermostatTargets, readThermostat } from '../../devices/climate/thermostat.ts';
import { dialSvg, dragDial } from '../../features/climate/dial.ts';
import type { Room } from '../../home/home.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { FancyCard, fancyCss } from './base.ts';

class ClimateCard extends FancyCard {
  dragging = false;
  private rooms: Room[] = [];

  getGridOptions() {
    return { columns: 24, rows: 7, min_rows: 5 };
  }

  targets = new ThermostatTargets(this);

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
    const cells = this.rooms.map((room) => dial(readThermostat(this.hass, room.climate, this.home, this.targets.get(room.climate!)), room)).join('');
    this.shadowRoot.innerHTML = `<style>${fancyCss}
        .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
        .cell{position:relative;text-align:center;padding:10px 6px 12px;border-radius:22px;
          color:var(--primary-text-color,#fff);
          background:linear-gradient(180deg,color-mix(in srgb,var(--c) 10%,transparent),color-mix(in srgb,var(--primary-text-color,#fff) 4%,transparent));
          border:1px solid color-mix(in srgb,var(--c) 22%,transparent)}
        .cell.busy{border-color:color-mix(in srgb,var(--c) 55%,transparent);box-shadow:0 0 22px color-mix(in srgb,var(--c) 22%,transparent)}
        .cell.off{opacity:.55}
        svg{width:100%;max-width:190px;height:auto;margin-bottom:-16px}
        .halo{animation:pulse 2.4s ease-in-out infinite;transform-origin:100px 100px;transform-box:view-box}
        .nm{font-size:14px;font-weight:600}
        .pm{display:flex;justify-content:center;gap:14px;margin-top:8px}
        .pb{width:38px;height:38px;border-radius:50%;border:0;font-size:22px;line-height:1;cursor:pointer;
          color:var(--primary-text-color,#fff);
          background:color-mix(in srgb,var(--primary-text-color,#fff) 11%,transparent);
          transition:transform .15s,background .2s}
        .pb:hover{background:color-mix(in srgb,var(--c) 40%,transparent);transform:scale(1.1)}
        .pb:active{transform:scale(.92)}
        .pb:disabled{opacity:.35;pointer-events:none}
        .hit{cursor:grab;touch-action:none;-webkit-tap-highlight-color:transparent}
        .cell.drag .hit{cursor:grabbing}
        .cell.drag{border-color:color-mix(in srgb,var(--c) 70%,transparent)}
        .cell.drag .tg{opacity:1;font-weight:700}
      </style><ha-card style="background:none;box-shadow:none;border:none"><div class="grid">${cells}</div></ha-card>`;
    for (const ring of this.shadowRoot.querySelectorAll<SVGElement>('.hit')) {
      ring.addEventListener('pointerdown', (ev) => dragDial(ev, ring, this.targets, ring.dataset.e!, (active) => { this.dragging = active; }));
    }
  }
}

function dial(t: ReturnType<typeof readThermostat>, room: Room) {
  const step = (by: number, sign: string, label: string) =>
    [
      `<button class="pb" data-act="temp" data-ent="${esc(room.climate)}" data-delta="${by}" aria-label="${label}"`,
      `${t.target == null ? ' disabled' : ''}>${sign}</button>`,
    ].join('');
  return [
    `<div class="cell${t.heating || t.cooling ? ' busy' : ''}${t.off ? ' off' : ''}" style="--c:${t.color}">`,
    dialSvg(t, room.climate, { ink: 'currentColor' }),
    `<div class="nm">${esc(room.name)}</div>`,
    `<div class="pm">${step(-1, '−', say('Lower'))}${step(1, '+', say('Raise'))}</div></div>`,
  ].join('');
}

export const climate = ['fancy-climate-card', ClimateCard, { name: 'Fancy climate dials', description: 'Round thermostat dials' }] as const;
