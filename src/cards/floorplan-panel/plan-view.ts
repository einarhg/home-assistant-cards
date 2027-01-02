// The plan for the current orientation: the drawings, and on top of them chips, buttons and badges. It is drawn once. What on it changes
// is changed by map-part.ts, badges.ts and robot-part.ts, each on the elements that it is about.

import { say } from '../../core/say.ts';
import { filmTv } from '../../devices/player/film.ts';
import { railPath } from '../../features/floorplan/curtain.ts';
import { furniture, RADIATOR_GLOW, wallsSvg } from '../../features/floorplan/drawing.ts';
import { bulbPaths, lampPath } from '../../features/floorplan/lamp-shape.ts';
import { gridPlace } from '../../features/floorplan/light-grid.ts';
import { flooringSvg } from '../../features/floorplan/flooring.ts';
import { isDrawn, TV_LIGHT, tvLight, tvScreen } from '../../features/floorplan/tv.ts';
import { devicesOf } from '../../home/home.ts';
import type { Device, Floor, Lamp, MapRoom } from '../../home/home.ts';
import { points } from '../../home/plan.ts';
import { html, keyed, nothing, rawSvg, svg } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { nameHtml } from '../../ui/room-name.ts';
import { badgesHtml } from './badges.ts';
import { cameraCones } from './camera-cones.ts';
import type { PlanModel } from './model.ts';

type Door = Floor['doors'][number];

/** The shape that the glow of a radiator or a TV stays inside: its room, or all the rooms open to each other. */
const clipOf = (room: MapRoom) => (room.joined ? 'cl-open' : `cl-${room.id}`);

function clipPaths(rooms: readonly MapRoom[]) {
  const clip = (id: string, list: readonly MapRoom[]) =>
    svg`<clipPath id=${id}>${list.map(({ outline }) => svg`<polygon points=${points(outline)}></polygon>`)}</clipPath>`;
  return [
    clip('cl-open', rooms.filter((room) => room.joined)), ...rooms.filter((room) => !room.joined).map((room) => clip(clipOf(room), [room])),
    clip('cl-floor', rooms),
  ];
}

/** The light of the TVs that the card draws, each inside its room. */
function tvLights({ floor }: PlanModel, tvs: Parameters<typeof tvLight>[0][]) {
  const lights = tvs.map((tv) => {
    const room = floor.rooms.find(({ id }) => id === tv.room?.id);
    return svg`<g class="glow" clip-path="url(#${room ? clipOf(room) : 'cl-floor'})">${rawSvg(tvLight(tv, floor.unitsPerMetre))}</g>`;
  });
  return lights.length ? [rawSvg(TV_LIGHT), lights] : '';
}

/** Light on the floor: two pictures, the new one fades in over the old one. */
function lightImages(floor: Floor) {
  const { x, y, w, h, cell } = gridPlace(floor);
  return [0, 1].map((n) =>
    svg`<image class="lm" id="lm${n}" x=${x} y=${y} width=${w * cell} height=${h * cell} preserveAspectRatio="none" opacity="0"></image>`);
}

function radiatorSvg(room: MapRoom) {
  if (!room.radiator) return '';
  const [x1, y1, x2, y2] = room.radiator;
  return svg`<ellipse clip-path="url(#${clipOf(room)})" class="radglow" cx=${(x1 + x2) / 2} cy=${(y1 + y2) / 2}
      rx=${Math.abs(x2 - x1) / 2 + 28} ry=${Math.abs(y2 - y1) / 2 + 28} fill="url(#rgl)"></ellipse>
    <path class="rad" d="M${x1} ${y1}L${x2} ${y2}"></path>`;
}

/**
 * A string of lights, a light strip, or the spots or spotlights of a lamp, with a halo below. map-part.ts gives them their light. Hidden ones
 * are there too: only the browser knows where the light of a string comes from. One that becomes another kind of lamp starts over: its light
 * is on other parts of it.
 */
function lampSvg({ key, lamp }: { key: string; lamp: Lamp }) {
  const line = lampPath(lamp);
  if (!line) return '';
  const unseen = lamp.hideBulbs ? ' unseen' : '';
  // Bulbs in several places can each have a colour, and twinkle or shine on their own.
  const bulbs = bulbPaths(lamp)?.map((d) => svg`<path d=${d}></path>`);
  if (bulbs) {
    const look = (lamp.beams ? ' beams' : lamp.twinkle && !unseen ? ' spots twinkle' : ' spots') + unseen;
    return keyed(look + !!lamp.colours, svg`<g class="bulbh${look}" id="sh${key}">${bulbs}</g><g class="bulbs${look}" id="st${key}">${bulbs}</g>`);
  }
  const look = (lamp.strip ? ' strip' : '') + unseen;
  const tap = lamp.strip ? svg`<path class="strip-tap" data-fx=${key} d=${line}></path>` : '';
  return svg`<path class="bulbh${look}" id="sh${key}" d=${line}></path><path class="bulbs${look}" id="st${key}" d=${line}></path>${tap}`;
}

/** `sensed`: a sensor says whether it is open, so it turns on its hinge. */
const doorSvg = ({ id, hinge, turn, arc, leaf }: Door, sensed: boolean) =>
  svg`<g id="dr-${id}" class=${sensed ? 'sensed' : nothing} style=${sensed ? `--hinge:${hinge[0]}px ${hinge[1]}px;--turn:${turn}deg` : nothing}>
    <path class="swing" d=${arc}></path><path class="leaf" d=${leaf}></path></g>`;

/** curtain.ts draws the cloth, as far as it is open. */
const curtainSvg = ({ id, line, colour }: Device<'cover'>) => (line ? svg`<g class="curt" id="ct-${id}" data-cover=${id}
  style=${colour ? `--cloth:${colour}` : nothing}>
  <path class="curt-rail" d=${railPath(line)}></path><path class="cloth" d=""></path><path class="fold" d=""></path></g>` : '');

/**
 * A drawing as large as the plan. Firefox paints a whole SVG again, on the processor, for every frame in which anything in it moves.
 * So what moves on its own has a drawing for itself, and nothing in the large ones moves. The furniture has one too: it is the most to paint,
 * and the light below it fades whenever a lamp changes.
 */
function drawing({ floor: { view }, portrait }: PlanModel, look: string, parts: Html | '', id?: string) {
  const [size, turn] = portrait ? [`${view.h} ${view.w}`, `translate(0 ${view.w}) rotate(-90) `] : [`${view.w} ${view.h}`, ''];
  return parts && html`<svg class=${look} id=${id ?? nothing} viewBox="0 0 ${size}" preserveAspectRatio="xMidYMid meet">
    <g transform="${turn}translate(${-view.x} ${-view.y})">${parts}</g></svg>`;
}

/** From the floor up: what holds still, what moves on its own, and the walls with all that lies over it. */
function drawingsHtml(model: PlanModel) {
  const { home, floor } = model;
  const { rooms, layers } = floor;
  const sensed = new Set(devicesOf(home, 'door').map(({ opening }) => opening));
  const lamps = model.lamps();
  const tvs = model.placed('tv').filter(isDrawn);
  /** What is a drawing already: the home's own, and the project's symbols. */
  const drawn = (look: string, parts = '') => drawing(model, look, parts && rawSvg(parts));
  return [
    drawing(model, 'map', svg`<defs>${rawSvg(layers.defs ?? '')}${clipPaths(rooms)}</defs>${rawSvg(RADIATOR_GLOW)}
      ${rooms.map((room, i) => ({ room, id: room.tiles || room.plain ? `own-${i}` : nothing })).filter(({ room }) => !room.outdoor)
        .map(({ room, id }) => keyed(id, svg`<polygon class="solid" id=${id} points=${points(room.outline)}></polygon>`))}
      ${rooms.map(({ outline }, i) => svg`<polygon class="floor" id="fl-${i}" data-room=${i} points=${points(outline)}></polygon>`)}
      <g class="glow" clip-path="url(#cl-floor)">${lightImages(floor)}</g>${rawSvg(layers.tv ?? '')}${tvLights(model, tvs)}`),
    // Over the light, so that it shows the boards and tiles, and apart from it, so that they aren't painted again while it fades
    drawn('flooring', flooringSvg(floor)),
    // Snow on the floor outside. sky-part.ts paints it
    html`<canvas class="lying" id="lying" hidden></canvas>`,
    drawn('furniture', furniture(floor) + tvs.map((tv) => tvScreen(tv, floor.unitsPerMetre)).join('')),
    drawn('moves', layers.tub), drawn('moves', layers.shower),
    rooms.map((room, i) => drawing(model, 'moves', radiatorSvg(room), `rd${i}`)),
    lamps.filter(({ lamp }) => lamp.twinkle).map((lamp) => drawing(model, 'moves', lampSvg(lamp))),
    drawing(model, 'walls', svg`${lamps.filter(({ lamp }) => !lamp.twinkle).map(lampSvg)}
      ${model.placed('vacuum').map(({ id }) => svg`<path class="vtrail" id="vtrail-${id}" d=""></path>`)}
      ${rawSvg(wallsSvg(floor))}${floor.doors.map((door) => doorSvg(door, sensed.has(door.id)))}`),
    model.placed('cover').map((cover) => drawing(model, 'moves', curtainSvg(cover))),
  ];
}

/** How much of that there is. A preview draws what it needs there itself, or only has the rooms. */
export type Overlay = 'all' | 'rooms' | 'nothing';

/** On top of the drawings: the rooms' names, a button for each lamp, the menu for films on its TV, and badges. */
function overlayHtml(model: PlanModel, only: Overlay) {
  if (only === 'nothing') return '';
  const { home, floor, portrait } = model;
  const { films } = home;
  const menu = films?.name ?? say('Movie night');
  const labels = floor.rooms.map((room, i) => {
    const at = (portrait && room.labelPortrait) || room.label;
    return html`<div class="rchip" role="button" tabindex="0" id="rc${i}" data-room=${i} style=${model.planStyle(...at)}>
      <div class="n"><ha-icon class="ck" icon="mdi:check"></ha-icon><span class="dot"></span>${nameHtml(room.name, home.rooms)}</div>
      <div class="v" id="rv${i}"></div></div>`;
  });
  if (only === 'rooms') return labels;
  const screen = films && model.placed('tv').find((tv) => tv === filmTv(home))?.at;
  const cinema = screen && html`<button class="cinema" data-media="film" title=${menu} aria-label=${menu} style=${model.planStyle(...screen)}>${
    haIcon('mdi:movie-open-outline')}</button>`;
  const buttons = model.lamps().map(({ key, lamp }) => html`<div class="fx" role="button" tabindex="0" id="fx${key}" data-fx=${key}
    style=${model.planStyle(lamp.x, lamp.y)}
    title=${lamp.name}>${haIcon(lamp.icon || 'mdi:lightbulb')}</div>`);
  return [labels, cinema, buttons, badgesHtml(model)];
}

export const planHtml = (model: PlanModel, over: Overlay = 'all') =>
  html`${drawingsHtml(model)}${over === 'all' ? drawing(model, 'camera-cones', cameraCones(model)) : nothing}
    <div class="over" id="over">${overlayHtml(model, over)}</div>`;
