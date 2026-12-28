// The home's shadow lies below the plan and reaches past its edges. Light on outdoor floors belongs to the light map.

import { between, clamp, smooth } from '../../../core/num.ts';
import type { Floor } from '../../../home/home.ts';
import { inside } from '../../../home/plan.ts';
import type { Point } from '../../../home/plan.ts';
import type { Rgb } from '../../../ui/blend.ts';
import { k as units } from '../../../ui/styles.ts';
import { blurred, paint } from './picture.ts';
import type { MoonOrSun } from './place.ts';

/** In metres: how far the picture goes past the plan, and how wide its cells are. */
const PAST = 3, CELL = 0.105;

/** The ground around a floor as cells, the way the plan lies on the screen. */
interface Ground {
  width: number;
  height: number;
  /** A cell in plan units. */
  cell: number;
  /** 1 where the home is, blurred a little further out. */
  home: Float32Array;
  around: Float32Array;
}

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
  const home = Float32Array.from({ length: width * height }, (_, k) => {
    const p = placeOf(k);
    return indoors.some(({ outline }) => inside(p, outline)) ? 1 : 0;
  });
  const made = { width, height, cell, home, around: blurred(home, width, height, 2.2) };
  known.set(turned, made);
  return made;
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

/** The sun or moon casts the shadow. The edge of the building is darker by day. */
export function paintGround(on: HTMLCanvasElement, floor: Floor, turned: boolean, light: MoonOrSun, day: number) {
  const ground = groundOf(floor, turned);
  const shadow = shadowOf(ground, floor.unitsPerMetre, light);
  const halo = between(0.24, 0.42, day), night: Rgb = [3, 7, 20];
  on.width = ground.width;
  on.height = ground.height;
  return paint(on, (x, y) => {
    const k = y * ground.width + x;
    if (ground.home[k]) return undefined;
    const dark = 1 - (1 - halo * ground.around[k]!) * (1 - (shadow?.[k] ?? 0));
    if (dark < 0.004) return undefined;
    // At the edges of the picture everything has to be gone
    const rim = smooth(0, 6, Math.min(x, y, ground.width - 1 - x, ground.height - 1 - y));
    return [night, dark * rim];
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
