// A room with its light as a tile: a bulb in the light's colour, the readings, and how many of its lights are on.

import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { clamp, oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { roomLamp } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { bulbSvg } from '../../ui/bulb.ts';
import { attributes, html } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { toggleRoom } from './controls.ts';
import type { LightHost } from './controls.ts';

type LitRoom = Home['lit'][number];

/**
 * What a room tile shows: light on, glow colour and brightness (0.25–1), temperature, humidity,
 * and for a room with several lights how many of them are on.
 */
function readRoom(hass: HassStates | undefined, room: LitRoom) {
  const ids = [room.light, ...room.moreLights];
  const lights = ids.map((id) => stateObj(hass, id));
  const lit = lights.find((light) => light?.state === 'on');
  const a = (lit ?? lights[0])?.attributes ?? {};
  // Of a group in the room's group its lights count, as on every other screen.
  const bulbs = ids.length > 1 || Array.isArray(attrOf(hass, room.light, 'entity_id')) ? lightMembers(hass, ids) : null;
  return {
    on: !!lit,
    offline: ids.every((id) => isMissing(stateOf(hass, id))),
    glow: Array.isArray(a.rgb_color) ? `rgb(${a.rgb_color.join(',')})` : '#ffc861',
    level: a.brightness != null ? clamp(Number(a.brightness) / 255, 0.25, 1) : 0.85,
    ...roomReadings(hass, room),
    bulbs: bulbs?.length ?? null,
    bulbsOn: bulbs?.filter((id) => stateOf(hass, id) === 'on').length ?? null,
  };
}

/** `tap`: the attributes by which the card knows a tap on it. `ink`: the colour of the outline. */
export function roomTile(hass: HassStates | undefined, room: LitRoom, tap: Attributes, ink?: string) {
  const r = readRoom(hass, room);
  const facts = [
    r.temp != null && `${oneDecimal(r.temp)}°`, r.humidity != null && `${Math.round(r.humidity)}%`,
    r.offline ? say('Offline') : r.bulbsOn != null ? say('{n}/{all} on', { n: r.bulbsOn, all: r.bulbs! }) : say(r.on ? 'On' : 'Off'),
  ].filter(Boolean);
  return html`<div class="rt${r.on ? ' on' : r.offline ? ' na' : ''}" style="--g:${r.glow}" ${attributes(tap)} role="button" tabindex="0" aria-pressed=${r.on}>
    <div class="ic">${haIcon(room.icon || 'mdi:home')}</div>
    ${bulbSvg(r.on ? r.glow : null, { shine: 0.15 + 0.25 * r.level, ...(ink && { ink }) })}
    <div class="rn">${room.name}</div><div class="rm">${facts.map((fact) => html`<span>${fact}</span>`)}</div></div>`;
}

/** A tap on the tile of a room: anything on goes off, also what is in no group. By the room's ID, because two rooms may share a light. */
export function toggleTile(card: LightHost, id?: string) {
  const room = card.home.lit.find((r) => r.id === id);
  if (room) toggleRoom(card, { name: room.name, lamps: [roomLamp(room)] });
}

/** Every entity that a tile shows, for the card to watch. */
export const tileEntities = (hass: HassStates | undefined, { light, moreLights, temperature, humidity, climate }: LitRoom) =>
  [light, temperature, humidity, climate, ...lightMembers(hass, [light, ...moreLights])];
