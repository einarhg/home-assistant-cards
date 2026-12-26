// Pictures that are worked out cell by cell. They are small: the graphics card enlarges them, which makes them soft.

import { between } from '../../../core/num.ts';
import type { Rgb } from '../../../ui/blend.ts';

export function canvas(width: number, height: number) {
  const made = document.createElement('canvas');
  made.width = Math.max(1, Math.ceil(width));
  made.height = Math.max(1, Math.ceil(height));
  return made;
}

/** Gives back the memory of pictures at once. Left to the browser, they pile up. */
export const free = (pictures: Iterable<HTMLCanvasElement>) => { for (const picture of pictures) picture.width = picture.height = 0; };

/** Takes something off the page, with its pictures. The screen may still show the last frame with them, so they are freed a little later. */
export function discard(element: Element) {
  element.remove();
  const pictures = element instanceof HTMLCanvasElement ? [element] : [...element.querySelectorAll('canvas')];
  if (pictures.length) setTimeout(() => free(pictures), 500);
}

/** Fills a canvas. `cell` gives the colour and the strength (0 to 1) of a place, or nothing where the picture is see-through. */
export function paint(on: HTMLCanvasElement, cell: (x: number, y: number) => readonly [colour: Rgb, alpha: number] | undefined) {
  const { width, height } = on;
  const context = on.getContext('2d');
  if (!context) return on;
  const image = context.createImageData(width, height);
  for (let y = 0, k = 0; y < height; y++) {
    for (let x = 0; x < width; x++, k += 4) {
      const drawn = cell(x, y);
      if (!drawn) continue;
      const [[red, green, blue], alpha] = drawn;
      image.data[k] = red;
      image.data[k + 1] = green;
      image.data[k + 2] = blue;
      image.data[k + 3] = 255 * alpha;
    }
  }
  context.putImageData(image, 0, 0);
  return on;
}

/** Two colours side by side, mixed for each cell. Quick, and near enough to each other for that. */
export const shade = (dark: Rgb, light: Rgb, t: number): Rgb => [between(dark[0], light[0], t), between(dark[1], light[1], t), between(dark[2], light[2], t)];

/** Values on a grid, blurred over so many cells to each side: three times a plain average, which is as good as round. */
export function blurred(values: Float32Array, width: number, height: number, radius: number) {
  const reach = Math.max(1, Math.round(radius / 1.7));
  let from = values;
  const along = (lines: number, length: number, next: number, step: number) => {
    const to = new Float32Array(from.length);
    for (let line = 0; line < lines; line++) {
      const at = (i: number) => line * next + Math.min(length - 1, Math.max(0, i)) * step;
      let sum = 0;
      for (let i = -reach; i <= reach; i++) sum += from[at(i)]!;
      for (let i = 0; i < length; i++) {
        to[at(i)] = sum / (2 * reach + 1);
        sum += from[at(i + reach + 1)]! - from[at(i - reach)]!;
      }
    }
    from = to;
  };
  for (let times = 0; times < 3; times++) {
    along(height, width, width, 1);
    along(width, height, 1, width);
  }
  return from;
}
