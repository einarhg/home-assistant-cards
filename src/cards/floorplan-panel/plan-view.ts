// The plan as HTML for the current orientation: the drawings, and on top of them chips, buttons and badges. What on it changes
// is drawn by map-part.ts, badges.ts and robot-part.ts.

import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { filmTv } from '../../devices/player/film.ts';
import { furniture, RADIATOR_GLOW, wallsSvg } from '../../features/floorplan/drawing.ts';
import { lampPath, spotPath } from '../../features/floorplan/lamp-shape.ts';
import { lightGrid } from '../../features/floorplan/light-grid.ts';
import { precipitation } from '../../features/floorplan/precipitation.ts';
import { isDrawn, TV_LIGHT, tvLight, tvScreen } from '../../features/floorplan/tv.ts';
import { devicesOf } from '../../home/home.ts';
import type { Floor, Lamp, MapRoom } from '../../home/home.ts';
import { points } from '../../home/plan.ts';
import { haIcon } from '../../ui/icon.ts';
import { nameHtml } from '../../ui/room-name.ts';
import { badgesHtml } from './badges.ts';
import type { PlanModel } from './model.ts';

type Door = Floor['doors'][number];

/** The shape that the glow of a radiator or a TV stays inside: its room, or all the rooms open to each other. */
const clipOf = (room: MapRoom) => (room.joined ? 'cl-open' : `cl-${room.id}`);

function clipPaths(rooms: readonly MapRoom[]) {
  const clip = (id: string, list: readonly MapRoom[]) =>
    `<clipPath id="${id}">${list.map(({ outline }) => `<polygon points="${points(outline)}"/>`).join('')}</clipPath>`;
  return [
    clip('cl-open', rooms.filter((room) => room.joined)), ...rooms.filter((room) => !room.joined).map((room) => clip(clipOf(room), [room])),
    clip('cl-floor', rooms),
  ].join('');
}

/** The light of the TVs that the card draws, each inside its room. */
function tvLights({ floor }: PlanModel, tvs: Parameters<typeof tvLight>[0][]) {
  const lights = tvs.map((tv) => {
    const room = floor.rooms.find(({ id }) => id === tv.room?.id);
    return `<g class="glow" clip-path="url(#${room ? clipOf(room) : 'cl-floor'})">${tvLight(tv, floor.unitsPerMetre)}</g>`;
  });
  return lights.length ? TV_LIGHT + lights.join('') : '';
}

/** Light on the floor: two pictures, the new one fades in over the old one. */
function lightImages(floor: Floor) {
  const { x, y, w, h, cell } = lightGrid(floor);
  const box = `x="${x}" y="${y}" width="${w * cell}" height="${h * cell}"`;
  return [0, 1].map((n) => `<image class="lm" id="lm${n}" ${box} preserveAspectRatio="none" opacity="0"/>`).join('');
}

function radiatorSvg(room: MapRoom) {
  if (!room.radiator) return '';
  const [x1, y1, x2, y2] = room.radiator;
  const glow = `cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" rx="${Math.abs(x2 - x1) / 2 + 28}" ry="${Math.abs(y2 - y1) / 2 + 28}"`;
  return [
    `<ellipse clip-path="url(#${clipOf(room)})" class="radglow" ${glow} fill="url(#rgl)"/>`,
    `<path class="rad" d="M${x1} ${y1}L${x2} ${y2}"/>`,
  ].join('');
}

/** A string of lights, a light strip or the spots of a lamp, with a halo below. map-part.ts gives them their light. */
function lampSvg({ key, lamp }: { key: string; lamp: Lamp }) {
  const line = lampPath(lamp);
  if (!line) return '';
  // Bulbs in several places can each have a colour, and twinkle on their own.
  if (lamp.spots) {
    const bulbs = lamp.spots.map((p) => `<path d="${spotPath(p)}"/>`).join('');
    const look = lamp.twinkle ? ' spots twinkle' : ' spots';
    return `<g class="bulbh${look}" id="sh${key}">${bulbs}</g><g class="bulbs${look}" id="st${key}">${bulbs}</g>`;
  }
  const look = lamp.strip ? ' strip' : '';
  const tap = lamp.strip ? `<path class="strip-tap" data-fx="${key}" d="${esc(line)}"/>` : '';
  return `<path class="bulbh${look}" id="sh${key}" d="${esc(line)}"/><path class="bulbs${look}" id="st${key}" d="${esc(line)}"/>${tap}`;
}

/** `sensed`: a sensor says whether it is open, so it turns on its hinge. */
const doorSvg = ({ id, hinge, turn, arc, leaf }: Door, sensed: boolean) => [
  `<g id="dr-${id}"${sensed ? ` class="sensed" style="--hinge:${hinge[0]}px ${hinge[1]}px;--turn:${turn}deg"` : ''}>`,
  `<path class="swing" d="${arc}"/><path class="leaf" d="${leaf}"/></g>`,
].join('');

/**
 * A drawing as large as the plan. Firefox paints a whole SVG again, on the processor, for every frame in which anything in it moves.
 * So what moves on its own has a drawing for itself, and nothing in the large ones moves. The furniture has one too: it is the most to paint,
 * and the light below it fades whenever a lamp changes.
 */
function drawing({ floor: { view }, portrait }: PlanModel, name: string, parts: string) {
  const [size, turn] = portrait ? [`${view.h} ${view.w}`, `translate(0 ${view.w}) rotate(-90) `] : [`${view.w} ${view.h}`, ''];
  return parts && [
    `<svg ${name} viewBox="0 0 ${size}" preserveAspectRatio="xMidYMid meet">`,
    `<g transform="${turn}translate(${-view.x} ${-view.y})">${parts}</g></svg>`,
  ].join('');
}

/** Snow and rain over the part of a room that is under the sky. */
function weatherHtml(model: PlanModel, { weather, outline }: MapRoom) {
  if (!weather) return '';
  const [x, y, w, h] = weather;
  const corners = [model.placeOnScreen(x, y), model.placeOnScreen(x + w, y + h)] as const;
  return `<div class="wxp">${precipitation(corners, outline.map((corner) => model.placeOnScreen(...corner)))}</div>`;
}

/** From the floor up: what holds still, what moves on its own, and the walls with all that lies over it. */
function drawingsHtml(model: PlanModel) {
  const { home, floor } = model;
  const { rooms, layers } = floor;
  const each = <T>(list: readonly T[], draw: (item: T, index: number) => string) => list.map(draw).join('');
  const sensed = new Set(devicesOf(home, 'door').map(({ opening }) => opening));
  const lamps = model.lamps();
  const tvs = model.placed('tv').filter(isDrawn);
  return [
    drawing(model, 'class="map"', [
      `<defs>${layers.defs ?? ''}${clipPaths(rooms)}</defs>${RADIATOR_GLOW}`,
      each(rooms, ({ outline }, i) => `<polygon class="floor" id="fl-${i}" data-room="${i}" points="${points(outline)}"/>`),
      `<g class="glow" clip-path="url(#cl-floor)">${lightImages(floor)}</g>${layers.tv ?? ''}${tvLights(model, tvs)}`,
    ].join('')),
    drawing(model, 'class="furniture"', furniture(floor) + each(tvs, (tv) => tvScreen(tv, floor.unitsPerMetre))),
    each([layers.tub, layers.shower], (layer) => drawing(model, 'class="moves"', layer ?? '')),
    each(rooms, (room, i) => drawing(model, `class="moves" id="rd${i}"`, radiatorSvg(room))),
    each(lamps.filter(({ lamp }) => lamp.twinkle), (lamp) => drawing(model, 'class="moves"', lampSvg(lamp))),
    drawing(model, 'class="walls"', [
      each(lamps.filter(({ lamp }) => !lamp.twinkle), lampSvg),
      each(model.placed('vacuum'), ({ id }) => `<path class="vtrail" id="vtrail-${id}" d=""/>`),
      wallsSvg(floor), each(floor.doors, (door) => doorSvg(door, sensed.has(door.id))),
      each(model.placed('cover').filter(({ line }) => line), ({ id }) => `<path class="curt" id="ct-${id}" data-cover="${id}" d=""/>`),
    ].join('')),
    each(rooms, (room) => weatherHtml(model, room)),
  ].join('');
}

/** On top of the drawings: the rooms' names, a button for each lamp, the menu for films on its TV, and badges. */
function overlayHtml(model: PlanModel) {
  const { home, floor, portrait } = model;
  const { films } = home;
  const place = (x: number, y: number) => `style="${model.planStyle(x, y)}"`;
  const menu = esc(films?.name ?? say('Movie night'));
  const labels = floor.rooms.map((room, i) => {
    const [x, y] = (portrait && room.labelPortrait) || room.label;
    return [
      `<div class="rchip" id="rc${i}" data-room="${i}" ${place(x, y)}><div class="n"><ha-icon class="ck" icon="mdi:check"></ha-icon>`,
      `<span class="dot"></span>${nameHtml(room.name, home.rooms)}</div><div class="v" id="rv${i}"></div></div>`,
    ].join('');
  });
  const screen = films && model.placed('tv').find((tv) => tv === filmTv(home))?.at;
  const cinema = screen && [
    `<button class="cinema" data-media="film" title="${menu}" aria-label="${menu}" ${place(...screen)}>`, haIcon('mdi:movie-open-outline'), '</button>',
  ].join('');
  const buttons = model.lamps().map(({ key, lamp }) =>
    `<div class="fx" id="fx${key}" data-fx="${key}" ${place(lamp.x, lamp.y)} title="${esc(lamp.name)}">${haIcon(lamp.icon || 'mdi:lightbulb')}</div>`);
  return labels.join('') + (cinema ?? '') + buttons.join('') + badgesHtml(model);
}

export const planHtml = (model: PlanModel) => `${drawingsHtml(model)}<div class="over" id="over">${overlayHtml(model)}</div>`;
