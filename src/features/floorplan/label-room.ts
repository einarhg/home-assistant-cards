// Where there is no room on the plan for everything on it: which labels say less, step aside or get smaller, and which buttons step aside or
// hide. A small screen, long names or a phone's larger text can each make the labels too big for their rooms. in-room.ts finds a label's
// place in its room.

import type { Point } from '../../home/plan.ts';
import { largestIn, placeIn } from './in-room.ts';
import type { Placed, Size } from './in-room.ts';

interface Spot extends Placed { id: string }
export interface Label extends Spot {
  /** Its size with only the line that matters most, if it has two. */
  short?: Size | undefined;
  /** How large its letters are, in pixels. */
  letters: number;
  /** How much of its width is a mark that comes and goes, such as for somebody in the room. */
  mark?: number;
  /** The corners of its room. */
  outline?: readonly Point[];
  /** Its room is outside. Those are often strips, and there a label may stand upright. */
  outdoor?: boolean;
  /**
   * On a cramped plan: its size as a name in as many lines as it can have. It goes into its room, however small that makes it. One that can't be
   * split has the same size as with one line.
   */
  split?: Size;
}
export interface Button extends Spot {
  /** It has nothing to say now, and can be found elsewhere: a crowded plan does without it. */
  quiet?: boolean;
}
export interface Space {
  /** Where the screen ends to the left and right of the plan's corner. */
  left?: number;
  right?: number;
  /** The size of the plan, where quiet buttons may hide. */
  area?: number;
}

/** Letters don't get smaller than this to make room. */
const SMALLEST = 11;
/** Two things may touch, and one steps aside to this far from the other, or from the edge of the screen. */
export const GAP = 2;
const TOUCH = 1;
/** A button moves at most this much of its own size, so that it is still where the device is, and a label this much of its height. */
const FAR = 1.25, FAR_LABEL = 0.6;
/** Once this many labels, and this part of them, have too little room, all of them make do with less: a plan with some of each looks untidy. */
const MANY = 3, MANY_PART = 1 / 3;
/** An upright label is harder to read. Outside it is worth it once its letters are this much larger. */
const UPRIGHT = 1.25;
/** A plan is crowded once names and buttons would cover more of it than this. */
const CROWDED = 1 / 5;

const isMany = (some: number, all: number) => some >= Math.max(MANY, MANY_PART * all);
const apart = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2);
const collide = (a: Spot, b: Spot) => apart(a, b) < -TOUCH;
const areaOf = ({ w, h }: Size) => w * h;

export interface Room {
  /** Labels that keep one line. */
  short: Set<string>;
  /** Labels whose name is split into lines. */
  split: Set<string>;
  /** Labels that stand upright, where it is too narrow for them. */
  upright: Set<string>;
  /** Labels that are drawn smaller, as a part of their size. */
  smaller: Map<string, number>;
  /** How far labels and buttons step aside. */
  aside: Map<string, readonly [x: number, y: number]>;
  /** Buttons that aren't drawn. */
  hidden: Set<string>;
  /** Where everything that is drawn ends up, by its middle. */
  places: Map<string, Placed>;
}

/** Whether many names are too wide for their rooms. */
export const isCramped = (names: readonly (Spot & Pick<Label, 'outline'>)[]) =>
  isMany(names.filter((name) => name.outline && !placeIn(name.outline, name, [name.x, name.y])).length, names.length);

const upright = ({ w, h }: Size) => ({ w: h, h: w });

/** The way a name is largest in its room: in one line, split, or else upright. */
function intoRoom({ outline, outdoor, split, letters, x, y, w, h }: Label) {
  if (!outline || !split) return undefined;
  const smallest = Math.min(1, SMALLEST / letters);
  const [one, lines, up] = [{ w, h }, split, upright({ w, h })].map((size, way) => {
    const found = largestIn(outline, size, [x, y], smallest);
    return found && { ...found, way, w: size.w * found.part, h: size.h * found.part };
  });
  const level = one && lines ? (lines.part > one.part ? lines : one) : one ?? lines;
  return level && !(outdoor && up && up.part >= UPRIGHT * level.part) ? level : up;
}

export function makeRoom(labels: readonly Label[], buttons: readonly Button[], { left = -Infinity, right = Infinity, area = Infinity }: Space = {}): Room {
  const room: Room = { short: new Set(), split: new Set(), upright: new Set(), smaller: new Map(), aside: new Map(), hidden: new Set(), places: new Map() };
  /** Where something this wide is whole on the screen. */
  const onScreen = (x: number, w: number) => Math.max(left + GAP + w / 2, Math.min(right - GAP - w / 2, x));
  const fits = ({ x, w }: Spot) => Math.abs(onScreen(x, w) - x) < 0.01;

  // The same whatever the labels say at the moment, so that no button comes and goes with a reading or with people.
  const names = labels.map(({ mark = 0, short, w, h }) => ({ w: (short?.w ?? w) - mark, h: short?.h ?? h }));
  const covered = [...names, ...buttons].reduce((sum, one) => sum + areaOf(one), 0);
  const isCrowded = covered > CROWDED * area || (area < Infinity && labels.some(({ split }) => split));
  if (isCrowded) for (const { id, quiet } of buttons) if (quiet) room.hidden.add(id);

  const boxes = labels.map((label) => ({ ...label }));
  const pairs = boxes.flatMap((a, i) => boxes.slice(i + 1).map((b) => [a, b] as const));
  const long = boxes.filter((label) => label.short);
  const shorten = (label: Label) => {
    if (!label.short || room.short.has(label.id)) return false;
    Object.assign(label, room.upright.has(label.id) ? upright(label.short) : label.short);
    room.short.add(label.id);
    return true;
  };
  const from = new Map<string, Spot>([...labels, ...buttons].map((one) => [one.id, one]));
  /** A label that has a place in its room goes there, as near as can be to its own. Any other is at least whole on the screen. */
  const settle = (box: Label) => {
    const { x, y } = from.get(box.id)!;
    const place = (size: Size) => box.outline && placeIn(box.outline, size, [x, y]);
    // One that stood upright may lie again, now that it says less.
    if (room.upright.delete(box.id)) Object.assign(box, upright(box));
    const level = place(box), up = !level && box.outdoor && place(upright(box));
    if (up) {
      room.upright.add(box.id);
      Object.assign(box, upright(box));
    }
    const [px, py] = level ?? (up || [x, y]);
    Object.assign(box, { x: onScreen(px, box.w), y: py });
  };
  for (const box of boxes) {
    const way = intoRoom(box);
    if (!way) {
      settle(box);
      continue;
    }
    const [x, y] = way.place;
    Object.assign(box, { w: way.w, h: way.h, x: onScreen(x, way.w), y });
    if (way.part < 1) room.smaller.set(box.id, way.part);
    if (way.way) (way.way === 1 ? room.split : room.upright).add(box.id);
  }

  // First they say less: one of the two if that is enough, or else both.
  for (const [a, b] of pairs) {
    if (!collide(a, b)) continue;
    const enough = collide({ ...a, ...a.short }, b) ? collide(a, { ...b, ...b.short }) ? [a, b] : [b] : [a];
    enough.forEach(shorten);
  }
  if (isMany(room.short.size, long.length)) long.forEach(shorten);
  // A shorter one has room nearer to its place.
  for (const box of boxes) if (room.short.has(box.id)) settle(box);
  // Then both step apart, up and down or to the sides.
  for (const [a, b] of pairs) {
    if (!collide(a, b)) continue;
    const dx = ((a.w + b.w) / 2 + GAP - Math.abs(a.x - b.x)) / 2, dy = ((a.h + b.h) / 2 + GAP - Math.abs(a.y - b.y)) / 2;
    const step = (x: number, y: number) => [{ ...a, x: a.x - x, y: a.y - y }, { ...b, x: b.x + x, y: b.y + y }] as const;
    const free = (label: Spot) => fits(label) && boxes.every((other) => other === a || other === b || !collide(label, other));
    const ways = [{ far: dy, to: step(0, a.y > b.y ? -dy : dy) }, { far: dx, to: step(a.x > b.x ? -dx : dx, 0) }].sort((p, q) => p.far - q.far);
    const way = ways.find(({ far, to }) => far <= FAR_LABEL * Math.min(a.h, b.h) && to.every(free));
    if (way) [a, b].forEach((label, i) => Object.assign(label, { x: way.to[i]!.x, y: way.to[i]!.y }));
  }
  // Then their letters get smaller, as far as these can still be read.
  for (const [a, b] of pairs) {
    if (!collide(a, b)) continue;
    const enough = Math.max((2 * Math.abs(a.x - b.x)) / (a.w + b.w), (2 * Math.abs(a.y - b.y)) / (a.h + b.h));
    for (const box of [a, b]) {
      const now = room.smaller.get(box.id) ?? 1;
      const part = Math.max(enough * now, Math.min(1, SMALLEST / box.letters));
      if (part >= now) continue;
      room.smaller.set(box.id, part);
      box.w *= part / now;
      box.h *= part / now;
    }
  }

  // A button on a label or on another button steps the shortest way to where nothing else is. If there is no such place, the label says less,
  // or goes elsewhere in its room, and else is on top.
  const placed = buttons.filter(({ id }) => !room.hidden.has(id)).map((button) => ({ ...button, x: onScreen(button.x, button.w) }));
  const stepOff = (button: Spot) => {
    const others = [...boxes, ...placed.filter((other) => other !== button)];
    if (!others.some((other) => collide(button, other))) return;
    const reach = FAR * Math.max(button.w, button.h);
    const near = others.filter((other) => apart(button, other) < reach);
    const xs = [button.x, ...near.flatMap(({ x, w }) => [x - (w + button.w) / 2 - GAP, x + (w + button.w) / 2 + GAP])];
    const ys = [button.y, ...near.flatMap(({ y, h }) => [y - (h + button.h) / 2 - GAP, y + (h + button.h) / 2 + GAP])];
    const [way] = xs.flatMap((x) => ys.map((y) => ({ x, y, far: Math.hypot(x - button.x, y - button.y) })))
      .filter(({ far }) => far <= reach).sort((a, b) => a.far - b.far)
      .filter(({ x, y }) => fits({ ...button, x, y }) && near.every((other) => !collide({ ...button, x, y }, other)));
    if (way) Object.assign(button, { x: way.x, y: way.y });
  };
  for (const button of placed) {
    stepOff(button);
    const under = () => boxes.filter((label) => collide(button, label));
    if (under().filter(shorten).length) stepOff(button);
    for (const label of under()) {
      const others = [...boxes.filter((other) => other !== label), ...placed];
      const [x, y] = (label.outline && placeIn(label.outline, label, [label.x, label.y], others)) ?? [];
      if (x !== undefined && y !== undefined && fits({ ...label, x })) Object.assign(label, { x, y });
    }
  }

  for (const { id, x, y, w, h } of [...boxes, ...placed]) {
    const start = from.get(id)!;
    room.places.set(id, { x, y, w, h });
    if (x !== start.x || y !== start.y) room.aside.set(id, [x - start.x, y - start.y]);
  }
  return room;
}
