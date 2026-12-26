// A room with its light as a tile: a bulb in the light's colour, the readings, and how many of its lights are on.

import type { HassStates } from '../../core/ha.ts';
import { clamp, oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { WARM_RGB, lightMembers } from '../../devices/light/lights.ts';
import { lightRow } from '../../devices/light/room-lights.ts';
import type { Home } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { bulbSvg } from '../../ui/bulb.ts';
import { attributes, html } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { toggleRoom } from './controls.ts';
import type { LightHost } from './controls.ts';
import { lampsShown, together } from './model.ts';

type LitRoom = Home['lit'][number];

/**
 * What a room tile shows: light on, glow colour and brightness (0.25–1), temperature, humidity,
 * and for a room with several lights how many of them are on.
 */
function readRoom(hass: HassStates | undefined, home: Home, room: LitRoom) {
  const row = lightRow(hass, home, room);
  const lamps = lampsShown(hass, row.lamps);
  const { lit, level, rgb = WARM_RGB } = together(hass, lamps);
  return {
    on: lit > 0,
    offline: row.lamps.length > 0 && lamps.every((lamp) => lampState(hass, lamp).na),
    /** Nothing goes with a tap on the room: the home has taken each lamp out of that. */
    apart: !row.lamps.length,
    glow: `rgb(${rgb.join(',')})`,
    level: clamp(level / 100, 0.25, 1),
    ...roomReadings(hass, room),
    lit,
    all: lamps.length,
  };
}

/** `tap`: the attributes by which the card knows a tap on it. `ink`: the colour of the outline. */
export function roomTile(hass: HassStates | undefined, home: Home, room: LitRoom, tap: Attributes, ink?: string) {
  const r = readRoom(hass, home, room);
  const facts = [
    r.temp != null && `${oneDecimal(r.temp)}°`, r.humidity != null && `${Math.round(r.humidity)}%`,
    r.apart ? say('Each light on its own') : r.offline ? say('Offline') : r.all > 1 ? say('{n}/{all} on', { n: r.lit, all: r.all }) : say(r.on ? 'On' : 'Off'),
  ].filter(Boolean);
  // What a tap does, and what the tile says: read aloud, a name alone sounds like the way to the room.
  const name = `${say('Toggle {name} lights', { name: room.name })} (${facts.join(', ')})`;
  const button: Attributes = r.apart ? {} : { ...tap, role: 'button', tabindex: 0, 'aria-pressed': r.on, 'aria-label': name };
  return html`<div class="rt${r.apart ? ' apart' : r.on ? ' on' : r.offline ? ' na' : ''}" style="--g:${r.glow}" ${attributes(button)}>
    ${r.apart ? '' : html`<div class="pw">${haIcon('mdi:power')}</div>`}<div class="ic">${haIcon(room.icon || 'mdi:home')}</div>
    ${bulbSvg(r.on ? r.glow : null, { shine: 0.15 + 0.25 * r.level, ...(ink && { ink }) })}
    <div class="rn">${room.name}</div><div class="rm">${facts.map((fact) => html`<span>${fact}</span>`)}</div></div>`;
}

/** A tap on the tile of a room: anything on goes off, also what is in no group. By the room's ID, because two rooms may share a light. */
export function toggleTile(card: LightHost, id?: string) {
  const room = card.home.lit.find((r) => r.id === id);
  if (room) toggleRoom(card, lightRow(card.hass, card.home, room));
}

/** Every entity that a tile shows, for the card to watch. */
export const tileEntities = (hass: HassStates | undefined, home: Home, room: LitRoom) => {
  const { light, temperature, humidity, climate } = room;
  return [light, temperature, humidity, climate, ...lightMembers(hass, lightRow(hass, home, room).lamps.flatMap(({ lights }) => lights))];
};
