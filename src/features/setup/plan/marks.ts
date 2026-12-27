// What can be picked on the floor plan: every lamp and device with its place, its kind and its room, as marks on the drawing, as a list
// to search, and the ones that are too close to each other for a finger.

import { say } from '../../../core/say.ts';
import { lampState } from '../../../devices/light/lamps.ts';
import { usualName } from '../../../home/home.ts';
import type { Home } from '../../../home/home.ts';
import type { Point } from '../../../home/plan.ts';
import type { Settings } from '../../../home/settings.ts';
import { html, svg } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { optionHtml } from '../../../ui/option.ts';
import { INK, NAVY } from '../../../ui/styles.ts';
import { DEVICE_ICONS } from '../fields/device-labels.ts';
import type { SetupHass } from '../inventory.ts';
import { middle } from './shapes.ts';

/** What is picked: a lamp of a room by its number, or a device by its ID. */
export type Picked = { room: string; lamp: number } | { device: string };
export const keyOf = (picked: Picked) => ('device' in picked ? `device ${picked.device}` : `lamp ${picked.room} ${picked.lamp}`);
/** `kind`: what sort of thing it is, in words. `room`: the name of its room. `fixed`: it stands where its door does. */
export interface Mark {
  picked: Picked; floor: number; at: Point; name: string; kind: string; room: string; look: string; icon: string; fixed?: boolean;
}

/** Where a device is on the plan: its place, the middle of its curtain rail, or its door. */
function placeOf(home: Home, settings: Settings, device: NonNullable<Settings['devices']>[number]) {
  if ('line' in device && device.line) {
    const [x, y, dx, dy] = device.line;
    return { at: [x + dx / 2, y + dy / 2] as const };
  }
  const opening = 'opening' in device && device.opening;
  const floor = opening ? settings.plan?.floors.findIndex(({ openings }) => openings?.some(({ id }) => id === opening)) ?? -1 : -1;
  if (floor >= 0) {
    const { from, to } = settings.plan!.floors[floor]!.openings!.find(({ id }) => id === opening)!;
    return { at: middle([from, to]), floor, fixed: true };
  }
  const own = home.floors.findIndex(({ rooms }) => rooms.some(({ id }) => id === device.room));
  return device.at && { at: device.at, floor: own < 0 ? 0 : own };
}

export function marksOf(hass: SetupHass, home: Home, draft: Settings): Mark[] {
  const lamps = home.floors.flatMap((floor, n) => floor.rooms.flatMap(({ id, name: room, lamps }) => lamps.map(({ name, x, y, lights, icon }, lamp): Mark => ({
    picked: { room: id, lamp }, floor: n, at: [x, y], name, kind: say('Lamp'), room, icon: icon ?? 'mdi:lightbulb',
    look: lampState(hass, { lights }).na ? 'lamp na' : 'lamp',
  }))));
  const devices = home.devices.flatMap(({ id, name, room, icon }): Mark[] => {
    const set = draft.devices?.find((one) => one.id === id), place = set && placeOf(home, draft, set);
    if (!place) return [];
    const kind = usualName(set), { at, floor = Math.max(0, home.floors.findIndex(({ rooms }) => rooms.some((one) => one.id === room?.id))), fixed } = place;
    return [{
      picked: { device: id }, floor, at, name: name || kind || say('Curtain or blind'), kind: kind === name ? '' : kind, room: room?.name ?? '', look: 'device',
      icon: icon ?? DEVICE_ICONS[set.kind], ...(fixed && { fixed }),
    }];
  });
  return [...lamps, ...devices];
}

const markLabel = ({ name, kind, room }: Mark) => [name, kind, room].filter(Boolean).join(' · ');

/** A mark in one line: its name, kind and room. */
export const aboutMark = ({ name, kind, room }: Mark) => html`<b>${name}</b>${[kind, room].filter(Boolean).map((word) => ` · ${word}`)}`;

const dataOf = ({ picked }: Mark) =>
  ('device' in picked ? { device: picked.device, room: '', lamp: '' } : { device: '', room: picked.room, lamp: picked.lamp });
const isPicked = (mark: Mark, picked: string) => keyOf(mark.picked) === picked;

/** How far around a mark a finger still finds it. `size`: how large the marks are drawn. */
const reach = (size: number) => size * 1.1;
/** The areas for fingers are below all marks, so that what a finger is on wins over what is only near it. */
export function marksSvg(marks: readonly Mark[], size: number, picked: string) {
  return svg`${marks.map((mark) => {
    const { device, room, lamp } = dataOf(mark);
    return svg`<circle class="reach" aria-hidden="true" cx=${mark.at[0]} cy=${mark.at[1]} r=${reach(size)}
      data-do="pick" data-device=${device} data-room=${room} data-lamp=${lamp} data-handle=${keyOf(mark.picked)}></circle>`;
  })}${marks.map((mark) => {
    const { device, room, lamp } = dataOf(mark), on = isPicked(mark, picked);
    return svg`<g class="mark ${mark.look}${mark.fixed ? ' fixed' : ''}${on ? ' on' : ''}" role="button" tabindex="0" aria-pressed=${on}
      aria-label=${markLabel(mark)}
      data-do="pick" data-device=${device} data-room=${room} data-lamp=${lamp} data-handle=${keyOf(mark.picked)}><title>${mark.name}</title>
      <circle cx=${mark.at[0]} cy=${mark.at[1]} r=${size * (on ? 0.66 : 0.54)}></circle></g>`;
  })}`;
}
/** The icons of the marks, over the drawing. `view`: the part of the plan that shows. */
export const markIconsHtml = (marks: readonly Mark[], size: number, { x, y, w, h }: { x: number; y: number; w: number; h: number }) =>
  html`<div class="mark-icons"
  aria-hidden="true" style=${`--mdc-icon-size:${(size * 0.66 / w * 100).toFixed(2)}cqw`}>${marks.map(({ at, icon, look }) => html`<span class=${look}
    style=${`left:${((at[0] - x) / w * 100).toFixed(2)}%;top:${((at[1] - y) / h * 100).toFixed(2)}%`}>${haIcon(icon)}</span>`)}</div>`;

/** The others that a finger may have meant: two lamps in one place, or a TV and the light behind it. */
export function closeTo(marks: readonly Mark[], mark: Mark, size: number) {
  return marks.filter((one) => one !== mark && one.floor === mark.floor && Math.hypot(one.at[0] - mark.at[0], one.at[1] - mark.at[1]) < reach(size));
}
export function closeHtml(others: readonly Mark[]) {
  if (!others.length) return '';
  return html`<nav class="btns close-by"><span>${say('Also in this place:')}</span>${others.map((mark) => {
    const { device, room, lamp } = dataOf(mark), { name, kind } = mark;
    return html`<button class="btn" data-do="pick" aria-label=${markLabel(mark)}
      data-device=${device} data-room=${room} data-lamp=${lamp}>${name}${kind
      && html`<small>${kind}</small>`}</button>`;
  })}</nav>`;
}

/** So many marks are found on the plan without a search. */
const MANY = 12;
/** Every mark of every floor by its room, for whoever can't find it on the drawing or hit it there. */
export function markListHtml(marks: readonly Mark[], picked: string, query: string) {
  const words = query.toLowerCase().split(/\s+/);
  const shown = marks.filter((mark) => isPicked(mark, picked) || words.every((word) => `${mark.name} ${mark.kind} ${mark.room}`.toLowerCase().includes(word)));
  const rooms = [...new Set(shown.map(({ room }) => room))];
  const option = (mark: Mark) => optionHtml(keyOf(mark.picked), [mark.name, mark.kind].filter(Boolean).join(' · '), isPicked(mark, picked));
  const listed = rooms.map((room) => {
    const ones = shown.filter((mark) => mark.room === room).map(option);
    return room ? html`<optgroup label=${room}>${ones}</optgroup>` : ones;
  });
  return html`<div class="room">${marks.length > MANY ? html`<label>${say('Find a lamp or device')}<input type="search" name="find" value=${query}
      autocomplete="off" placeholder=${say('Name, kind or room')}></label>` : ''}
    <label>${say('Or pick it from the list')}<select name="pick">${optionHtml('', say('Choose one'), !picked)}${listed}</select></label></div>`;
}

export const marksCss = `
  .plan .reach{fill:transparent;stroke:none;cursor:grab;touch-action:none}
  .mark{cursor:grab;outline:none;touch-action:none}
  .mark.fixed{cursor:pointer}
  .mark circle{fill:#ffc861;stroke:${NAVY};stroke-width:2;vector-effect:non-scaling-stroke}
  .mark.device circle{fill:#9fb4d8}
  .mark.na circle{fill:#3a2410;stroke:#ffb347;stroke-dasharray:3 2}
  .mark.on circle,.mark:focus-visible circle{stroke:#fff;stroke-width:3}
  .mark-icons{position:absolute;inset:0;pointer-events:none;color:${INK}}
  .mark-icons span{position:absolute;display:grid;translate:-50% -50%}
  .mark-icons .na{color:#ffb347}
  .close-by{align-items:center;margin:0 0 8px}
  .close-by small{display:block}
`;
