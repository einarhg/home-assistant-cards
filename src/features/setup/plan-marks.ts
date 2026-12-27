// What can be picked on the floor plan: every lamp and device with its place, its kind and its room, as marks on the drawing, as a list
// to search, and the ones that are too close to each other for a finger.

import { say } from '../../core/say.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { usualName } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import type { Settings } from '../../home/settings.ts';
import { html, svg } from '../../ui/html.ts';
import { optionHtml } from '../../ui/option.ts';
import { NAVY } from '../../ui/styles.ts';
import type { SetupHass } from './inventory.ts';

/** What is picked: a lamp of a room by its number, or a device by its ID. */
export type Picked = { room: string; lamp: number } | { device: string };
export const keyOf = (picked: Picked) => ('device' in picked ? `device ${picked.device}` : `lamp ${picked.room} ${picked.lamp}`);
/** `kind`: what sort of thing it is, in words. `room`: the name of its room. */
export interface Mark { picked: Picked; floor: number; at: readonly [number, number]; name: string; kind: string; room: string; look: string }

export function marksOf(hass: SetupHass, home: Home, draft: Settings): Mark[] {
  return home.floors.flatMap((floor, n) => [
    ...floor.rooms.flatMap(({ id, name: room, lamps }) => lamps.map(({ name, x, y, lights }, lamp): Mark => ({
      picked: { room: id, lamp }, floor: n, at: [x, y], name, kind: say('Lamp'), room, look: lampState(hass, { lights }).na ? 'lamp na' : 'lamp',
    }))),
    ...home.devices.flatMap(({ id, name, at, room }): Mark[] => {
      if (!at || (room ? !floor.rooms.some((one) => one.id === room.id) : n > 0)) return [];
      const set = draft.devices?.find((one) => one.id === id), kind = set ? usualName(set) : '';
      return [{ picked: { device: id }, floor: n, at, name, kind: kind === name ? '' : kind, room: room?.name ?? '', look: 'device' }];
    }),
  ]);
}

/** A mark in one line: its name, kind and room. */
export const aboutMark = ({ name, kind, room }: Mark) => html`<b>${name}</b>${[kind, room].filter(Boolean).map((word) => ` · ${word}`)}`;

const dataOf = ({ picked }: Mark) =>
  ('device' in picked ? { device: picked.device, room: '', lamp: '' } : { device: '', room: picked.room, lamp: picked.lamp });
const isPicked = (mark: Mark, picked: Picked | undefined) => !!picked && keyOf(mark.picked) === keyOf(picked);

/** How far around a mark a finger still finds it. `size`: how large the marks are drawn. */
const reach = (size: number) => size * 1.1;
/** The areas for fingers are below all marks, so that what a finger is on wins over what is only near it. */
export function marksSvg(marks: readonly Mark[], size: number, picked: Picked | undefined) {
  return svg`${marks.map((mark) => {
    const { device, room, lamp } = dataOf(mark);
    return svg`<circle class="reach" aria-hidden="true" cx=${mark.at[0]} cy=${mark.at[1]} r=${reach(size)}
      data-do="pick" data-device=${device} data-room=${room} data-lamp=${lamp}></circle>`;
  })}${marks.map((mark) => {
    const { device, room, lamp } = dataOf(mark), on = isPicked(mark, picked);
    return svg`<g class="mark ${mark.look}${on ? ' on' : ''}" role="button" tabindex="0" aria-pressed=${on} aria-label=${mark.name} data-do="pick"
      data-device=${device} data-room=${room} data-lamp=${lamp}><circle cx=${mark.at[0]} cy=${mark.at[1]} r=${size * (on ? 0.62 : 0.46)}></circle></g>`;
  })}`;
}

/** The others that a finger may have meant: two lamps in one place, or a TV and the light behind it. */
export function closeTo(marks: readonly Mark[], mark: Mark, size: number) {
  return marks.filter((one) => one !== mark && one.floor === mark.floor && Math.hypot(one.at[0] - mark.at[0], one.at[1] - mark.at[1]) < reach(size));
}
export function closeHtml(others: readonly Mark[]) {
  if (!others.length) return '';
  return html`<nav class="close-by"><span>${say('Also in this place:')}</span>${others.map((mark) => {
    const { device, room, lamp } = dataOf(mark), { name, kind } = mark;
    return html`<button data-do="pick" data-device=${device} data-room=${room} data-lamp=${lamp}>${name}${kind && html`<small>${kind}</small>`}</button>`;
  })}</nav>`;
}

/** So many marks are found on the plan without a search. */
const MANY = 12;
/** Every mark of every floor by its room, for whoever can't find it on the drawing or hit it there. */
export function markListHtml(marks: readonly Mark[], picked: Picked | undefined, query: string) {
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
  .reach{fill:transparent;cursor:pointer}
  .mark{cursor:pointer;outline:none}
  .mark circle{fill:#ffc861;stroke:${NAVY};stroke-width:2;vector-effect:non-scaling-stroke}
  .mark.device circle{fill:#9fb4d8}
  .mark.na circle{fill:none;stroke:#ffb347;stroke-dasharray:3 2;pointer-events:all}
  .mark.on circle,.mark:focus-visible circle{stroke:#fff;stroke-width:3}
  .close-by{align-items:center;margin:0 0 8px}
  .close-by button{min-height:46px;padding:4px 14px;border-radius:14px;overflow-wrap:anywhere}
  .close-by small{display:block}
`;
