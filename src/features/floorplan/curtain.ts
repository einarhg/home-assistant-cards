// A curtain on the plan, from above: cloth that hangs in folds from its rail. The folds come close together and deep as it opens.
// A blind has none: it is a straight band.

/** Where it hangs, as in the settings: from its fixed end to where it ends when closed. */
type Line = readonly [x: number, y: number, dx: number, dy: number];

/** How much of its rail it still takes when it is all open. */
const GATHERED = { folds: 0.22, flat: 0.12 };
/** How long a fold is when it is closed, and how deep the folds are when closed and when open, in metres. */
const FOLD = 0.25, SHALLOW = 0.022, DEEP = 0.042;

const n = (value: number) => String(Number(value.toFixed(1)));

export const railPath = ([x, y, dx, dy]: Line) => `M${n(x)} ${n(y)}l${n(dx)} ${n(dy)}`;

/** `open`: 0–100. It always has as many folds, so that one path can turn into the next. */
export function clothPath([x, y, dx, dy]: Line, open: number, folds: boolean, unitsPerMetre: number) {
  const long = Math.hypot(dx, dy) || 1, gathered = folds ? GATHERED.folds : GATHERED.flat;
  const reach = long * (gathered + (1 - gathered) * (1 - open / 100));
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
