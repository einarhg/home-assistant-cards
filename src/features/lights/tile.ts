// A room with its light as a tile: a bulb in the light's colour, the readings, and how many of its lights are on.

import type { HassStates } from '../../core/ha.ts';
import { oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { roomLamp } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { readRoom } from '../../home/rooms.ts';
import { bulbSvg } from '../../ui/bulb.ts';
import { toggleRoom } from './controls.ts';
import type { LightHost } from './controls.ts';

type LitRoom = Home['lit'][number];

/** `tap`: the attributes by which the card knows a tap on it. `ink`: the colour of the outline. */
export function roomTile(hass: HassStates | undefined, room: LitRoom, tap: string, ink?: string) {
  const r = readRoom(hass, room);
  const facts = [
    r.temp != null && `${oneDecimal(r.temp)}°`, r.humidity != null && `${Math.round(r.humidity)}%`,
    r.bulbsOn != null && say('{n}/{all} on', { n: r.bulbsOn, all: r.bulbs! }),
  ].filter(Boolean);
  return [
    `<div class="rt${r.on ? ' on' : ''}" style="--g:${r.glow}" ${tap} role="button" tabindex="0">`,
    `<div class="ic"><ha-icon icon="${esc(room.icon || 'mdi:home')}"></ha-icon></div>`,
    bulbSvg(r.on ? r.glow : null, { shine: 0.15 + 0.25 * r.level, ...(ink && { ink }) }),
    `<div class="rn">${esc(room.name)}</div><div class="rm">${facts.map((fact) => `<span>${fact}</span>`).join('')}</div></div>`,
  ].join('');
}

/** A tap on the tile of a room, by its light: anything on goes off, also what is in no group. */
export function toggleTile(card: LightHost, light?: string) {
  const room = card.home.lit.find((r) => r.light === light);
  if (room) toggleRoom(card, { name: room.name, lamps: [roomLamp(room)] });
}

/** Every entity that a tile shows, for the card to watch. */
export const tileEntities = (hass: HassStates | undefined, { light, moreLights, temperature, humidity, climate }: LitRoom) =>
  [light, temperature, humidity, climate, ...lightMembers(hass, [light, ...moreLights])];
