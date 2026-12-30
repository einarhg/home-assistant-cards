// fancy-rooms-card: a tile per room with a bulb that glows in the light's colour, the room's
// temperature and humidity, and how many of its lamps are on. Tap a tile to toggle the light.

import { roomTile, tileEntities, toggleTile } from '../../features/lights/tile.ts';
import { breathing } from '../../ui/beat.ts';
import { html } from '../../ui/html.ts';
import { FancyCard, fancyCss } from './base.ts';

const SHINE = breathing('pulse', 0.24, (strength) => `opacity:${+(0.36 + 0.24 * strength).toFixed(4)};transform:scale(${+(1 + 0.04 * strength).toFixed(4)})`);

class RoomsCard extends FancyCard {
  getGridOptions() {
    return { columns: 24, rows: 5, min_rows: 3 };
  }

  override signature(hass: typeof this.hass) {
    return this.sigOf(hass, this.home.lit.flatMap((room) => tileEntities(hass, this.home, room)));
  }

  override onAction(d: DOMStringMap) {
    if (d.act === 'toggle') toggleTile(this, d.id);
  }

  override render() {
    const tiles = this.home.lit.map((room) => roomTile(this.hass, this.home, room, { 'data-act': 'toggle', 'data-id': room.id }, 'currentColor'));
    return html`<ha-card style="background:none;box-shadow:none;border:none"><div class="grid">${tiles}</div></ha-card>`;
  }

  static override styles = `${fancyCss}
        .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}
        .rt{overflow:hidden;cursor:pointer;text-align:center;padding:12px 8px;transition:transform .15s,border-color .25s}
        .rt.on{border-color:color-mix(in srgb,var(--g) 78%,transparent)}
        .rt.na .bulb{opacity:.35}
        .rt.apart{cursor:default}
        .rt:not(.apart):hover{transform:translateY(-2px)}.rt:not(.apart):active{transform:scale(.97)}
        .ic,.pw{position:absolute;top:10px;left:12px;opacity:.55}
        .pw{left:auto;right:12px}
        .bulb{width:58px;height:58px;margin:6px auto 0;display:block}
        ${SHINE.keyframes}.shine{animation:${SHINE.run};transform-origin:32px 27px;transform-box:view-box}
        .rn{font-size:14px;font-weight:600;margin-top:4px}
        .rm{display:flex;justify-content:center;flex-wrap:wrap;gap:4px 10px;margin-top:4px;font-size:12px;opacity:.78}`;
}

export const rooms = ['fancy-rooms-card', RoomsCard, { name: 'Fancy room tiles', description: 'Room tiles with glowing bulbs' }] as const;
