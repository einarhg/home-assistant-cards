// Where there is no room on the plan for everything on it: which labels say less, step aside or get smaller, and which buttons step aside or
// hide. A small screen, long names or a phone's larger text can each make the labels too big for their rooms.

interface Size { w: number; h: number }
/** Something on the plan, in pixels. x, y is its middle. */
interface Spot extends Size { id: string; x: number; y: number }
export interface Label extends Spot {
  /** Its size with only the line that matters most, if it has two. */
  short?: Size | undefined;
  /** How large its letters are, in pixels. */
  letters: number;
  /** How much of its width is a mark that comes and goes, such as for somebody in the room. */
  mark?: number;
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
const TOUCH = 1, GAP = 2;
/** A button moves at most this much of its own size, so that it is still where the device is, and a label this much of its height. */
const FAR = 1.25, FAR_LABEL = 0.6;
/** Once this many labels with two lines have room for only one, and this part of them, all get one: a plan with some of each looks untidy. */
const MANY = 3, MANY_PART = 1 / 3;
/** A plan is crowded once names and buttons would cover more of it than this. */
const CROWDED = 1 / 5;

const apart = (a: Spot, b: Spot) => Math.max(Math.abs(a.x - b.x) - (a.w + b.w) / 2, Math.abs(a.y - b.y) - (a.h + b.h) / 2);
const collide = (a: Spot, b: Spot) => apart(a, b) < -TOUCH;
const areaOf = ({ w, h }: Size) => w * h;

export interface Room {
  /** Labels that keep one line. */
  short: Set<string>;
  /** Labels that are drawn smaller, as a part of their size. */
  smaller: Map<string, number>;
  /** How far labels and buttons step aside. */
  aside: Map<string, readonly [x: number, y: number]>;
  /** Buttons that aren't drawn. */
  hidden: Set<string>;
}

export function makeRoom(labels: readonly Label[], buttons: readonly Button[], { left = -Infinity, right = Infinity, area = Infinity }: Space = {}): Room {
  const room: Room = { short: new Set(), smaller: new Map(), aside: new Map(), hidden: new Set() };
  /** Where something this wide is whole on the screen. */
  const onScreen = (x: number, w: number) => Math.max(left + GAP + w / 2, Math.min(right - GAP - w / 2, x));
  const fits = ({ x, w }: Spot) => Math.abs(onScreen(x, w) - x) < 0.01;

  // The same whatever the labels say at the moment, so that no button comes and goes with a reading or with people.
  const names = labels.map(({ mark = 0, short, w, h }) => ({ w: (short?.w ?? w) - mark, h: short?.h ?? h }));
  const covered = [...names, ...buttons].reduce((sum, one) => sum + areaOf(one), 0);
  if (covered > CROWDED * area) for (const { id, quiet } of buttons) if (quiet) room.hidden.add(id);

  const boxes = labels.map((label) => ({ ...label, x: onScreen(label.x, label.w) }));
  const pairs = boxes.flatMap((a, i) => boxes.slice(i + 1).map((b) => [a, b] as const));
  const long = boxes.filter((label) => label.short);
  const shorten = (label: Label) => {
    if (!label.short || room.short.has(label.id)) return false;
    Object.assign(label, label.short);
    room.short.add(label.id);
    return true;
  };
  const from = new Map<string, Spot>([...labels, ...buttons].map((one) => [one.id, one]));

  // First they say less: one of the two if that is enough, or else both.
  for (const [a, b] of pairs) {
    if (!collide(a, b)) continue;
    const enough = collide({ ...a, ...a.short }, b) ? collide(a, { ...b, ...b.short }) ? [a, b] : [b] : [a];
    enough.forEach(shorten);
  }
  if (room.short.size >= Math.max(MANY, MANY_PART * long.length)) long.forEach(shorten);
  // At the edge of the screen a shorter one has room nearer to its place.
  for (const box of boxes) box.x = onScreen(from.get(box.id)!.x, box.w);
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
    for (const { id, letters } of [a, b]) {
      const part = Math.max(enough, Math.min(1, SMALLEST / letters));
      if (part < (room.smaller.get(id) ?? 1)) room.smaller.set(id, part);
    }
  }
  for (const box of boxes) {
    const part = room.smaller.get(box.id) ?? 1;
    box.w *= part;
    box.h *= part;
  }

  // A button on a label or on another button steps the shortest way to where nothing else is. If there is no such place, the label says less,
  // and else is on top.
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
    if (boxes.filter((label) => collide(button, label)).filter(shorten).length) stepOff(button);
  }

  for (const { id, x, y } of [...boxes, ...placed]) {
    const start = from.get(id)!;
    if (x !== start.x || y !== start.y) room.aside.set(id, [x - start.x, y - start.y]);
  }
  return room;
}
