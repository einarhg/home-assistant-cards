// How a piece of furniture is drawn: seen from above, in plan units round its middle, with its back at the top.

/** A shape without its look, such as `circle cx="0" cy="0" r="9"`. */
export type Shape = string;
export interface Piece {
  /** All the floor that it covers: its lowest layer, its shadow, and what hides the rug below. */
  body: Shape;
  /** What is on top of that, from the lowest up. */
  parts: string;
}
/** Draws a piece `w` wide and `h` deep. `cm` is a centimetre on the plan. */
export type Draw = (w: number, h: number, cm: number) => Piece;
/** A corner, with a rounding of its own if it has one. */
type Corner = readonly [x: number, y: number, r?: number];

const n = (value: number) => String(Number(value.toFixed(1)));

export const rect = (x: number, y: number, w: number, h: number, r = 0): Shape =>
  `rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}"${r > 0 ? ` rx="${n(Math.min(r, w / 2, h / 2))}"` : ''}`;
export const disc = (x: number, y: number, rx: number, ry = rx): Shape =>
  (rx === ry ? `circle cx="${n(x)}" cy="${n(y)}" r="${n(rx)}"` : `ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}"`);
/** An SVG path, with its numbers rounded. */
export const path = (words: TemplateStringsArray, ...numbers: number[]): Shape => `path d="${String.raw({ raw: words }, ...numbers.map(n))}"`;
/** Several paths as one, for lines that look the same. */
export const paths = (all: readonly Shape[]): Shape => `path d="${all.map((one) => one.slice('path d="'.length, -1)).join('')}"`;

/** A shape through corners, each of them rounded by `r` or by its own. */
export function rounded(corners: readonly Corner[], r: number): Shape {
  const towards = (from: Corner, to: Corner, by: number) => {
    const far = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1, part = Math.min(by, far / 2) / far;
    return [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part] as const;
  };
  return paths([...corners.map((corner, i) => {
    const by = corner[2] ?? r;
    const [ax, ay] = towards(corner, corners[(i || corners.length) - 1]!, by), [zx, zy] = towards(corner, corners[(i + 1) % corners.length]!, by);
    const turn = path`${ax} ${ay}Q${corner[0]} ${corner[1]} ${zx} ${zy}`;
    return turn.replace('"', i ? '"L' : '"M');
  }), 'path d="Z"']);
}
/** A rectangle that `paths` can join to other shapes. */
export const box = (x: number, y: number, w: number, h: number, r: number) => rounded([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], r);

/** Gives shapes their look: the classes in artwork-styles.ts. */
export const draw = (look: string, ...shapes: Shape[]) => shapes.map((shape) => `<${shape} class="${look ? `f ${look}` : 'f'}"/>`).join('');
/** Parts of a piece, turned and moved. */
export const placed = (x: number, y: number, turn: number, parts: string) => `<g transform="translate(${n(x)} ${n(y)}) rotate(${n(turn)})">${parts}</g>`;

/** The point that is `far` from the middle, `turn` degrees clockwise from the top. */
export const around = (turn: number, far: number) => [far * Math.sin(turn * Math.PI / 180), -far * Math.cos(turn * Math.PI / 180)] as const;
/** How many parts of about this width go side by side. */
export const fit = (width: number, each: number) => Math.max(1, Math.round(width / each));
/** Equal parts side by side: where each starts, and its width. */
export function row(count: number, start: number, width: number, gap = 0) {
  const each = (width - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => [start + i * (each + gap), each] as const);
}

/** Where a line of the grain begins and ends, in parts of the way from the middle to the edge. */
const GRAIN = [[-1, 0.4], [-0.5, 1], [-0.9, 0.75], [-0.3, 1], [-1, 0.6], [-0.7, 0.95]] as const;
/** The grain of wood, along its longer side. */
export function grain(x: number, y: number, w: number, h: number, cm: number) {
  const [cx, cy] = [x + w / 2, y + h / 2], half = Math.max(w, h) / 2 - 4 * cm;
  return draw('fine', paths(row(fit(Math.min(w, h), 14 * cm), -Math.min(w, h) / 2, Math.min(w, h)).map(([start, each], i) => {
    const off = start + each / 2, [from, to] = GRAIN[i % GRAIN.length]!;
    return w >= h ? path`M${cx + from * half} ${cy + off}H${cx + to * half}` : path`M${cx + off} ${cy + from * half}V${cy + to * half}`;
  })));
}
