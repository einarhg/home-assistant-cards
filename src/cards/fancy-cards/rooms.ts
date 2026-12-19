// fancy-rooms-card: a tile per room with a bulb that glows in the light's colour, the room's
// temperature and humidity, and how many of its bulbs are on. Tap a tile to toggle the light.

import { attrOf } from '../../shared/ha.ts';
import { ROOMS, readRoom } from '../../shared/house.ts';
import { oneDecimal } from '../../shared/num.ts';
import { esc } from '../../shared/text.ts';
import { FancyCard, fancyCss } from './base.ts';

class RoomsCard extends FancyCard<typeof RoomsCard.defaults> {
  protected override get defaults() { return RoomsCard.defaults; }
  static defaults = { rooms: ROOMS };

  getGridOptions() {
    return { columns: 24, rows: 5, min_rows: 3 };
  }

  override signature(hass: typeof this._hass) {
    const ids: string[] = [];
    (this.config.rooms || []).forEach((room) => {
      [room.light, room.temp, room.humidity, room.climate].forEach((id) => {
        if (id) ids.push(id);
      });
      const members = attrOf(hass, room.light, 'entity_id');
      if (Array.isArray(members)) members.forEach((id: unknown) => { if (typeof id === 'string') ids.push(id); });
    });
    return this.sigOf(hass, ids);
  }

  override onAction(d: DOMStringMap) {
    this.call('light', 'toggle', { entity_id: d.ent });
  }

  override render() {
    const hass = this._hass;
    const tiles = (this.config.rooms || []).map((room) => tile(room, readRoom(hass, room))).join('');
    this.shadowRoot.innerHTML = `<style>${fancyCss}
        .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px}
        .tile{position:relative;overflow:hidden;cursor:pointer;text-align:center;padding:12px 8px 12px;border-radius:22px;color:var(--primary-text-color,#fff);background:color-mix(in srgb,var(--primary-text-color,#fff) 5%,transparent);border:1px solid color-mix(in srgb,var(--primary-text-color,#fff) 10%,transparent);transition:transform .15s,box-shadow .25s}
        .tile.on{background:linear-gradient(180deg,color-mix(in srgb,var(--g) 24%,transparent),color-mix(in srgb,var(--g) 5%,transparent));border-color:color-mix(in srgb,var(--g) 45%,transparent);box-shadow:0 0 20px color-mix(in srgb,var(--g) 20%,transparent)}
        .tile:hover{transform:translateY(-2px)}.tile:active{transform:scale(.97)}
        .ic{position:absolute;top:10px;left:12px;opacity:.55}
        .bulb{width:58px;height:58px;margin:6px auto 0;display:block}
        .nm{font-size:14px;font-weight:600;margin-top:4px}
        .meta{display:flex;justify-content:center;flex-wrap:wrap;gap:4px 10px;margin-top:4px;font-size:12px;opacity:.78}
      </style><ha-card style="background:none;box-shadow:none;border:none"><div class="grid">${tiles}</div></ha-card>`;
  }
}

function tile(room: typeof ROOMS[number], r: ReturnType<typeof readRoom>) {
  const bulb = `<svg viewBox="0 0 64 64" class="bulb">
          ${r.on ? `<circle cx="32" cy="27" r="26" fill="${r.glow}" opacity="${(0.25 * r.level + 0.15).toFixed(2)}" style="animation:pulse 3s ease-in-out infinite;transform-origin:32px 27px;transform-box:view-box"/>` : ''}
          <path d="M32 6 C20 6 12 15 12 26 c0 7 4 11 8 15 c2 2 3 4 3 7 h18 c0 -3 1 -5 3 -7 c4 -4 8 -8 8 -15 C52 15 44 6 32 6z" fill="${r.on ? r.glow : 'none'}" ${r.on ? `style="filter:drop-shadow(0 0 7px ${r.glow})"` : ''} stroke="currentColor" stroke-width="2.4" opacity="${r.on ? 1 : 0.45}"/>
          <rect x="23" y="52" width="18" height="4" rx="2" fill="currentColor" opacity=".5"/><rect x="26" y="58" width="12" height="3" rx="1.5" fill="currentColor" opacity=".5"/>
        </svg>`;
  return `<div class="tile ${r.on ? 'on' : ''}" style="--g:${r.glow}" data-act="toggle" data-ent="${esc(room.light)}" role="button" tabindex="0">
          <div class="ic"><ha-icon icon="${esc(room.icon || 'mdi:home')}"></ha-icon></div>${bulb}
          <div class="nm">${esc(room.name)}</div>
          <div class="meta">${r.temp != null ? `<span>${oneDecimal(r.temp)}°</span>` : ''}${r.humidity != null ? `<span>${Math.round(r.humidity)}%</span>` : ''}${r.bulbsOn != null ? `<span class="lc">${r.bulbsOn}/${r.bulbs} on</span>` : ''}</div>
        </div>`;
}

export const rooms = ['fancy-rooms-card', RoomsCard, { name: 'Fancy room tiles', description: 'Room tiles with glowing bulbs' }] as const;
