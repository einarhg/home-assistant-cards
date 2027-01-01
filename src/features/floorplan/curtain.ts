// A curtain on the plan, from above: cloth that hangs in folds from its rail. The folds come close together and deep as it opens.
// A blind has none: it is a straight band.

import type { HassStates } from '../../core/ha.ts';
import { coverPosition, coverTravel, hasFolds } from '../../devices/cover.ts';
import type { Device } from '../../home/home.ts';
import type { Line as Straight } from '../../home/plan.ts';
import { still } from '../../ui/still.ts';

/** Where it hangs, as in the settings: from its fixed end to where it ends when closed. */
type Line = readonly [x: number, y: number, dx: number, dy: number];

/** How much of its rail it still takes when it is all open. */
const GATHERED = { folds: 0.22, flat: 0.12 };
/** How long a fold is when it is closed, and how deep the folds are when closed and when open, in metres. */
const FOLD = 0.25, SHALLOW = 0.022, DEEP = 0.042;

const n = (value: number) => String(Number(value.toFixed(1)));

export const railPath = ([x, y, dx, dy]: Line) => `M${n(x)} ${n(y)}l${n(dx)} ${n(dy)}`;

/** How much of its rail the cloth takes, 0 to 1. `open`: 0–100. */
function taken(open: number, folds: boolean) {
  const gathered = folds ? GATHERED.folds : GATHERED.flat;
  return gathered + (1 - gathered) * (1 - open / 100);
}

/** Where the cloth hangs now, as a straight piece that no light gets through. */
export const hanging = ([x, y, dx, dy]: Line, open: number, folds: boolean): Straight =>
  [[x, y], [x + dx * taken(open, folds), y + dy * taken(open, folds)]];

/** `open`: 0–100. It always has as many folds, so that one path can turn into the next. */
export function clothPath([x, y, dx, dy]: Line, open: number, folds: boolean, unitsPerMetre: number) {
  const long = Math.hypot(dx, dy) || 1, reach = long * taken(open, folds);
  /** Two that meet in the middle of a window mirror each other. */
  const mirror = dx < 0 || (!dx && dy < 0) ? -1 : 1;
  /** The point so far along the rail, and so far beside it. */
  const at = (along: number, beside: number) => `${n(x + (dx * along - dy * beside * mirror) / long)} ${n(y + (dy * along + dx * beside * mirror) / long)}`;
  if (!folds) return `M${at(0, 0)}L${at(reach, 0)}`;
  const halves = 2 * Math.max(2, Math.round(long / (FOLD * unitsPerMetre))), each = reach / halves;
  const deep = (SHALLOW + (DEEP - SHALLOW) * open / 100) * unitsPerMetre;
  const side = (i: number) => (i % 2 ? deep : -deep);
  return `M${at(0, side(0))}` + Array.from({ length: halves }, (_, i) =>
    `C${at((i + 0.5) * each, side(i))} ${at((i + 0.5) * each, side(i + 1))} ${at((i + 1) * each, side(i + 1))}`).join('');
}

/** Safari can't turn one path into another. There it is drawn anew when it says where it is. */
const canMove = (el: Element) => !still(el) && CSS.supports('d', 'path("M0 0")');

/** Draws the cloth inside `el`, as far as it is open. One that is on its way goes there in the time that it takes. */
export function drawCloth(el: HTMLElement | SVGElement, hass: HassStates | undefined, cover: Device<'cover'>, unitsPerMetre: number) {
  const { line, entity } = cover, paths = el.querySelectorAll('.cloth,.fold'), [first] = paths;
  if (!line || !first) return;
  const put = (open: number, seconds?: number) => {
    const path = clothPath(line, open, hasFolds(hass, entity), unitsPerMetre);
    // It goes on by itself, also when it says that it is there a moment before.
    if (first.getAttribute('d') === path) return;
    if (seconds) el.style.setProperty('--moves', `${seconds}s linear`);
    else el.style.removeProperty('--moves');
    for (const part of paths) part.setAttribute('d', path);
  };
  const travel = canMove(el) ? coverTravel(hass, cover) : null;
  if (!travel) {
    const position = coverPosition(hass, entity);
    if (position === null) {
      for (const path of paths) path.removeAttribute('d');
      return;
    }
    return put(position);
  }
  const fresh = !first.getAttribute('d');
  if (fresh) {
    put(travel.now);
    void getComputedStyle(first).getPropertyValue('d'); // or the browser would only see where it goes
  }
  put(travel.to, fresh ? travel.left : travel.seconds);
}
