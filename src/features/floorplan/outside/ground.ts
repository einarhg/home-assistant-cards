// What the home throws on what is around it: its shadow, and after dark the light of its lamps, out of the windows. Still, and painted
// again only when the sun, the weather or a lamp changes. It lies below the plan and is larger, so that it reaches past its edges.

import { between, clamp, smooth } from '../../../core/num.ts';
import type { Floor, MapRoom } from '../../../home/home.ts';
import { inside } from '../../../home/plan.ts';
import type { Point } from '../../../home/plan.ts';
import type { Rgb } from '../../../ui/blend.ts';
import { lightGrid, veiled } from '../light-grid.ts';
import type { Segment } from '../light-grid.ts';
import type { LampShape } from '../lightmap.ts';
import { k as units } from '../../../ui/styles.ts';
import { blurred, paint, shade } from './picture.ts';
import type { MoonOrSun } from './place.ts';

/** In metres: how far the picture goes past the plan, and how wide its cells are. */
const PAST = 3, CELL = 0.105;

/** A lamp that is on: where it is, how bright in per cent, and its colour. */
export interface Lit { f: LampShape; pct: number; rgb: readonly number[] }

/** The ground around a floor as cells, the way the plan lies on the screen. */
interface Ground {
  width: number;
  height: number;
  /** A cell in plan units. */
  cell: number;
  /** 1 where the home is, blurred a little further out. */
  home: Float32Array;
  around: Float32Array;
  /** The windows of each room: how much of its light gets to each cell, with some curtains closed or none. Rooms open to each other share theirs. */
  windows: { room: string; reach: (cloths: Segment[]) => Float32Array }[];
}

/** Rooms without a wall between them have the same light in their windows. */
const lightOf = (room: MapRoom) => (room.joined ? 'joined' : room.id);

const grounds = new WeakMap<Floor, Map<boolean, Ground>>();

function groundOf(floor: Floor, turned: boolean): Ground {
  const known = grounds.get(floor) ?? new Map<boolean, Ground>();
  grounds.set(floor, known);
  const old = known.get(turned);
  if (old) return old;
  const { view, unitsPerMetre: metre, rooms } = floor;
  const cell = CELL * metre, past = PAST * metre;
  const [across, down] = turned ? [view.h, view.w] : [view.w, view.h];
  const width = Math.ceil((across + 2 * past) / cell), height = Math.ceil((down + 2 * past) / cell);
  /** The middle of a cell on the plan. */
  const placeOf = (k: number): Point => {
    const [x, y] = [((k % width) + 0.5) * cell - past, (Math.floor(k / width) + 0.5) * cell - past];
    return turned ? [view.x + view.w - y, view.y + x] : [view.x + x, view.y + y];
  };
  const indoors = rooms.filter((room) => !room.outdoor);
  const roomAt = (p: Point) => rooms.find(({ outline }) => inside(p, outline));
  const places = Array.from({ length: width * height }, (_, k) => placeOf(k));
  const home = Float32Array.from(places, (p) => (indoors.some(({ outline }) => inside(p, outline)) ? 1 : 0));
  const windows = floor.windows.flatMap(([from, to], i) => {
    const { nx, ny } = lightGrid(floor).openings[i]!;
    const middle: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
    const room = roomAt([middle[0] - nx * 8, middle[1] - ny * 8]);
    if (!room || room.outdoor) return [];
    const length = Math.hypot(to[0] - from[0], to[1] - from[1]), parts = Math.max(3, Math.round(length / (0.2 * metre)));
    const spots = Array.from({ length: parts }, (_, n): Point => [between(from[0], to[0], (n + 0.5) / parts), between(from[1], to[1], (n + 0.5) / parts)]);
    // From each part of the window most goes straight out, and it gets weaker over the first metres
    const lightFrom = (open: readonly Point[]) => Float32Array.from(places, ([x, y], k) => (home[k] ? 0 : open.reduce((sum, [sx, sy]) => {
      const [dx, dy] = [x - sx, y - sy], away = Math.hypot(dx, dy) || 1, straight = (dx * nx + dy * ny) / away;
      return straight <= 0 ? sum : sum + (straight ** 1.5 * length) / parts / metre / (1 + (away / (0.73 * metre)) ** 2.2);
    }, 0)));
    const all = lightFrom(spots);
    const reach = (cloths: Segment[]) => {
      const open = spots.filter((spot) => !veiled(cloths, spot, { nx, ny }, metre));
      return open.length === parts ? all : lightFrom(open);
    };
    return [{ room: lightOf(room), reach }];
  });
  const made = { width, height, cell, home, around: blurred(home, width, height, 2.2), windows };
  known.set(turned, made);
  return made;
}

/** The light in the windows of each room, from its lamps: their colour together, and how bright it is. */
function lightsOf({ rooms }: Floor, lamps: readonly Lit[]) {
  const lights = new Map<string, { rgb: number[]; much: number }>();
  for (const { f: { line, strength = 1 }, pct, rgb } of lamps) {
    const room = rooms.find(({ outline }) => inside(line[0]![0], outline));
    if (!room || room.outdoor) continue;
    const light = lights.get(lightOf(room)) ?? { rgb: [0, 0, 0], much: 0 };
    const much = (pct / 100) * strength;
    light.rgb = light.rgb.map((v, n) => v + much * (rgb[n] ?? 0));
    light.much += much;
    lights.set(lightOf(room), light);
  }
  return lights;
}

/** How dark the shadow is in each cell: every step away from the light darkens a little, so it fades the further it falls. */
function shadowOf({ width, height, cell, home }: Ground, metre: number, { way, height: high, light }: MoonOrSun) {
  if (light < 0.05) return undefined;
  const steps = 18, long = clamp(0.68 / Math.tan((Math.max(9, high) * Math.PI) / 180), 0.3, PAST) * metre;
  const [right, down] = [(way[0] * long) / steps / cell, (way[1] * long) / steps / cell];
  const dark = new Float32Array(home.length);
  for (let k = 0; k < dark.length; k++) {
    const [x, y] = [k % width, Math.floor(k / width)];
    let hit = 0;
    for (let n = 1; n <= steps; n++) {
      const [i, j] = [Math.round(x + right * n), Math.round(y + down * n)];
      if (i >= 0 && j >= 0 && i < width && j < height && home[j * width + i]) hit++;
    }
    dark[k] = 0.62 * light * (1 - 0.915 ** hit);
  }
  return blurred(dark, width, height, 1.3);
}

/**
 * Paints it. `light`: what casts the shadow. `day`: 1 by day, when no lamp shows outside, 0 at night. `mist`: 0 to 1, what floats in the
 * air and catches the light. `cloths`: curtains and blinds, as far as they are closed.
 */
export function paintGround(on: HTMLCanvasElement, floor: Floor, turned: boolean, { lamps, light, day, mist, cloths = [] }: {
  lamps: readonly Lit[]; light: MoonOrSun; day: number; mist: number; cloths?: Segment[];
}) {
  const ground = groundOf(floor, turned);
  const shadow = shadowOf(ground, floor.unitsPerMetre, light);
  const lights = lightsOf(floor, day < 0.8 ? lamps : []);
  const lit = ground.windows.flatMap(({ room, reach }) => {
    const of = lights.get(room);
    if (!of?.much) return [];
    const strength = Math.min(1, 0.3 + 0.5 * of.much) * (1 - day) * (1 + 0.5 * mist);
    return [{ reach: reach(cloths), strength, rgb: of.rgb.map((v) => v / of.much) }];
  });
  const halo = between(0.24, 0.42, day), night: Rgb = [3, 7, 20];
  on.width = ground.width;
  on.height = ground.height;
  return paint(on, (x, y) => {
    const k = y * ground.width + x;
    if (ground.home[k]) return undefined;
    const dark = 1 - (1 - halo * ground.around[k]!) * (1 - (shadow?.[k] ?? 0));
    let [red, green, blue, all] = [0, 0, 0, 0];
    for (const { reach, strength, rgb } of lit) {
      const much = strength * reach[k]!;
      red += much * rgb[0]!;
      green += much * rgb[1]!;
      blue += much * rgb[2]!;
      all += much;
    }
    const glow = 0.7 * (1 - Math.exp(-all));
    const alpha = glow + dark * (1 - glow);
    if (alpha < 0.004) return undefined;
    // At the edges of the picture everything has to be gone
    const rim = smooth(0, 6, Math.min(x, y, ground.width - 1 - x, ground.height - 1 - y));
    return [all ? shade(night, [red / all, green / all, blue / all], glow / alpha) : night, alpha * rim];
  });
}

/** Where the picture is, in CSS, in a box around a plan that is in its middle. */
export function groundPlace({ view, unitsPerMetre: metre }: Pick<Floor, 'view' | 'unitsPerMetre'>, turned: boolean) {
  const [across, down] = turned ? [view.h, view.w] : [view.w, view.h];
  const place = (edge: string, size: string, length: number) => {
    const cells = Math.ceil((length + 2 * PAST * metre) / (CELL * metre)) * CELL * metre;
    return `${edge}:calc(50% + ${units(Number((-length / 2 - PAST * metre).toFixed(1)))});${size}:${units(Number(cells.toFixed(1)))}`;
  };
  return `${place('left', 'width', across)};${place('top', 'height', down)}`;
}
