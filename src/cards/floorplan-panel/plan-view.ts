// The plan as HTML for the current orientation: the drawing, and on top of it chips, buttons and badges. What on it changes
// is drawn by map-part.ts, badges.ts and robot-part.ts.

import { esc } from '../../core/text.ts';
import { furniture, precipitation, RADIATOR_GLOW, wallsSvg } from '../../features/floorplan/drawing.ts';
import { lampPath, spotPath } from '../../features/floorplan/lamp-shape.ts';
import { lightGrid } from '../../features/floorplan/light-grid.ts';
import { devicesOf } from '../../home/home.ts';
import type { Floor, Lamp, MapRoom } from '../../home/home.ts';
import { points } from '../../home/plan.ts';
import { haIcon } from '../../ui/icon.ts';
import { badgesHtml } from './badges.ts';
import type { PlanModel } from './model.ts';

type Door = Floor['doors'][number];

/** The shape that a room's light and weather stay inside: its own, or that of all the rooms open to each other. */
const clipOf = (room: MapRoom) => (room.joined ? 'cl-open' : `cl-${room.id}`);

function clipPaths(rooms: readonly MapRoom[]) {
  const clip = (id: string, list: readonly MapRoom[]) =>
    `<clipPath id="${id}">${list.map(({ outline }) => `<polygon points="${points(outline)}"/>`).join('')}</clipPath>`;
  return [
    clip('cl-open', rooms.filter((room) => room.joined)), ...rooms.filter((room) => !room.joined).map((room) => clip(clipOf(room), [room])),
    clip('cl-floor', rooms),
  ].join('');
}

/** Light on the floor: two pictures, the new one fades in over the old one. */
function lightImages(floor: Floor) {
  const { x, y, w, h, cell } = lightGrid(floor);
  const box = `x="${x}" y="${y}" width="${w * cell}" height="${h * cell}"`;
  return [0, 1].map((n) => `<image class="lm" id="lm${n}" ${box} preserveAspectRatio="none" opacity="0"/>`).join('');
}

function radiatorSvg(room: MapRoom, index: number) {
  if (!room.radiator) return '';
  const [x1, y1, x2, y2] = room.radiator;
  const glow = `cx="${(x1 + x2) / 2}" cy="${(y1 + y2) / 2}" rx="${Math.abs(x2 - x1) / 2 + 28}" ry="${Math.abs(y2 - y1) / 2 + 28}"`;
  return [
    `<g id="rd${index}"><ellipse clip-path="url(#${clipOf(room)})" class="radglow" ${glow} fill="url(#rgl)"/>`,
    `<path class="rad" d="M${x1} ${y1}L${x2} ${y2}"/></g>`,
  ].join('');
}

/** A string of lights, a light strip or the spots of a lamp, with a halo below. map-part.ts gives them their light. */
function lampSvg(key: string, lamp: Lamp) {
  const line = lampPath(lamp);
  if (!line) return '';
  // Bulbs in several places can each have a colour, and twinkle on their own.
  if (lamp.spots) {
    const bulbs = lamp.spots.map((p) => `<path d="${spotPath(p)}"/>`).join('');
    const look = lamp.twinkle ? ' spots twinkle' : ' spots';
    return `<g class="bulbh${look}" id="sh${key}">${bulbs}</g><g class="bulbs${look}" id="st${key}">${bulbs}</g>`;
  }
  const look = lamp.strip ? ' strip' : '';
  // The halo of a strip is wide enough for a finger.
  const tap = lamp.strip ? ` data-fx="${key}"` : '';
  return `<path class="bulbh${look}" id="sh${key}"${tap} d="${esc(line)}"/><path class="bulbs${look}" id="st${key}" d="${esc(line)}"/>`;
}

/** `sensed`: a sensor says whether it is open, so it turns on its hinge. */
const doorSvg = ({ id, hinge, turn, arc, leaf }: Door, sensed: boolean) => [
  `<g id="dr-${id}"${sensed ? ` class="sensed" style="--hinge:${hinge[0]}px ${hinge[1]}px;--turn:${turn}deg"` : ''}>`,
  `<path class="swing" d="${arc}"/><path class="leaf" d="${leaf}"/></g>`,
].join('');

function drawingSvg(model: PlanModel) {
  const { home, floor, portrait } = model;
  const { view, rooms, layers } = floor;
  const each = <T>(list: readonly T[], draw: (item: T, index: number) => string) => list.map(draw).join('');
  const sensed = new Set(devicesOf(home, 'door').map(({ opening }) => opening));
  const [size, turn] = portrait ? [`${view.h} ${view.w}`, `translate(0 ${view.w}) rotate(-90) `] : [`${view.w} ${view.h}`, ''];
  return [
    `<svg class="map" viewBox="0 0 ${size}" preserveAspectRatio="xMidYMid meet"><defs>${layers.defs ?? ''}${clipPaths(rooms)}</defs>`,
    `<g transform="${turn}translate(${-view.x} ${-view.y})">`,
    each(rooms, ({ outline }, i) => `<polygon class="floor" id="fl-${i}" data-room="${i}" points="${points(outline)}"/>`),
    `<g class="glow" clip-path="url(#cl-floor)">${lightImages(floor)}</g>${layers.tv ?? ''}`,
    `<g pointer-events="none">${furniture(floor)}${layers.tub ?? ''}${layers.shower ?? ''}${RADIATOR_GLOW}${each(rooms, radiatorSvg)}`,
    each(model.lamps(), ({ key, lamp }) => lampSvg(key, lamp)),
    each(model.placed('vacuum'), ({ id }) => `<path class="vtrail" id="vtrail-${id}" d=""/>`), '</g>',
    wallsSvg(floor), `<g pointer-events="none">${each(floor.doors, (door) => doorSvg(door, sensed.has(door.id)))}</g>`,
    each(model.placed('cover').filter(({ line }) => line), ({ id }) => `<path class="curt" id="ct-${id}" data-cover="${id}" d=""/>`),
    each(rooms.filter(({ weather }) => weather), (room) =>
      `<g class="wxp" clip-path="url(#${clipOf(room)})" pointer-events="none">${precipitation(room.weather!)}</g>`),
    '</g></svg>',
  ].join('');
}

/** On top of the drawing: the rooms' names, a button for each lamp, the menu for films on its TV, and badges. */
function overlayHtml(model: PlanModel) {
  const { home: { films }, floor, portrait } = model;
  const place = (x: number, y: number) => `style="${model.planStyle(x, y)}"`;
  const menu = esc(films?.name ?? 'Movie night');
  const labels = floor.rooms.map((room, i) => {
    const [x, y] = (portrait && room.labelPortrait) || room.label;
    return [
      `<div class="rchip" id="rc${i}" data-room="${i}" ${place(x, y)}><div class="n"><ha-icon class="ck" icon="mdi:check"></ha-icon>`,
      `<span class="dot"></span>${esc(room.name)}</div><div class="v" id="rv${i}"></div></div>`,
    ].join('');
  });
  const screen = films && model.placed('tv').find((tv) => tv.at && (!films.tv || tv.id === films.tv))?.at;
  const cinema = screen && [
    `<button class="cinema" data-media="film" title="${menu}" aria-label="${menu}" ${place(...screen)}>`, haIcon('mdi:movie-open-outline'), '</button>',
  ].join('');
  const buttons = model.lamps().map(({ key, lamp }) =>
    `<div class="fx" id="fx${key}" data-fx="${key}" ${place(lamp.x, lamp.y)} title="${esc(lamp.name)}">${haIcon(lamp.icon || 'mdi:lightbulb')}</div>`);
  return labels.join('') + (cinema ?? '') + buttons.join('') + badgesHtml(model);
}

export const planHtml = (model: PlanModel) => `${drawingSvg(model)}<div class="over" id="over">${overlayHtml(model)}</div>`;
