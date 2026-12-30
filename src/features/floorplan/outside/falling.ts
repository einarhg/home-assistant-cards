// Rain and snow all round the flat, as the wind drives them. In calm air they come straight down the screen. The stronger the wind, the
// more they go with it, the faster they are and the longer the streaks they leave, until a storm chases them sideways in squalls.

import { between, clamp, smooth } from '../../../core/num.ts';
import type { BackgroundStyle } from '../../../home/settings.ts';
import type { Look } from './look.ts';
import { drifting } from './clouds.ts';
import { BEAT, nearestBeats } from '../../../ui/beat.ts';
import { gliding } from './motion.ts';
import { FIELD, field, randoms, valueAt } from './noise.ts';
import type { Outside } from './outside.ts';
import { canvas, free } from './picture.ts';
import type { Way } from './place.ts';

type Kind = 'rain' | 'snow';
/** What falls in one layer. The nearer it is, the larger, the faster and the fewer. */
export interface Layer {
  kind: Kind;
  style: BackgroundStyle;
  /** Degrees from straight down, to the right. */
  angle: number;
  /** Pixels in a second. */
  pace: number;
  /** How many on a page of 1660 × 620 pixels, how wide each is and how strong, 0 to 1. */
  count: number;
  size: number;
  alpha: number;
  /** As far as it goes from one step to the next: a streak in fast air, a dot in calm. */
  long: number;
  /** After so many pixels the picture repeats. */
  loop: number;
  /** Pixels on the page for one of the picture. What is near is out of focus anyway, and a quarter of the memory does. */
  scale: number;
  /** 0: spread evenly, 1: in squalls, with next to nothing between them. */
  squalls: number;
}

const DEPTHS: Readonly<Record<Kind, readonly Pick<Layer, 'count' | 'size' | 'alpha' | 'pace' | 'loop' | 'scale'>[]>> = {
  rain: [{ count: 330, size: 1.1, alpha: 0.36, pace: 600, loop: 590, scale: 1 }, { count: 140, size: 1.6, alpha: 0.48, pace: 860, loop: 670, scale: 1 }],
  snow: [
    { count: 420, size: 2.5, alpha: 0.62, pace: 26, loop: 540, scale: 1 }, { count: 190, size: 4.4, alpha: 0.85, pace: 44, loop: 620, scale: 2 },
    { count: 48, size: 9, alpha: 0.55, pace: 74, loop: 700, scale: 2 },
  ],
};
/** The wind, in m/s, that turns something falling two thirds of the way into its own direction. Snow is light. */
const TURNS: Readonly<Record<Kind, number>> = { rain: 11, snow: 5.5 };
/** Never up the screen: people take that for a mistake, however the wind lies on the plan. */
const STEEPEST = 84;

/** Degrees from straight down, to the right, for a wind that blows `along` the screen. */
export function slant(kind: Kind, wind: number, along: Way) {
  const across = (Math.atan2(along[0], along[1]) * 180) / Math.PI;
  return clamp(across, -STEEPEST, STEEPEST) * (1 - Math.exp(-wind / TURNS[kind]));
}
/** How many times as fast as in calm air. */
export const haste = (kind: Kind, wind: number) => (kind === 'snow' ? 1 + (wind / 5.5) ** 1.7 : 1 + 0.9 * (wind / 20) ** 1.5);

/** Everything that falls, layer by layer from the furthest. */
export function layersOf({ rain, snow, wind: { speed } }: Pick<Outside, 'rain' | 'snow' | 'wind'>, along: Way, style: BackgroundStyle = 'classic'): Layer[] {
  const storm = smooth(8, 20, speed);
  const layers = (kind: Kind, much: number) => (!much ? [] : DEPTHS[kind].map((depth, n): Layer => {
    const pace = depth.pace * haste(kind, speed);
    // What is far is light, and goes with the wind a little more
    const angle = clamp(slant(kind, speed, along) * (1 + 0.04 * (1 - n)), -STEEPEST - 3, STEEPEST + 3);
    const size = depth.size * (kind === 'snow' ? 1 - 0.45 * storm : 1);
    const long = Math.max(size, (1.15 * pace) / BEAT);
    // Drawn out, a flake covers more of the screen, and each place of it for a shorter time
    const alpha = depth.alpha * (kind === 'snow' ? clamp((size / long) ** 0.3, 0.45, 1) : 1);
    const count = depth.count * much * (1 + speed / 16);
    // What is fast comes round again soon. Twice as long a picture hides that a squall is the same one
    const loop = depth.loop * (speed > 9 ? 2 : 1);
    const layer = { ...depth, style, kind, angle, pace, size, long, alpha, count, loop, squalls: 0.85 * smooth(7, 17, speed) };
    if (style === 'subtle') {
      // Cap the motion in a storm. Wind still sets the slant, but the sky stays in the background.
      const size = depth.size * (kind === 'snow' ? 0.75 : 1);
      return { ...layer, size, long: kind === 'snow' ? size : Math.min(27, long * 0.68),
        pace: depth.pace * (0.42 + 0.35 * smooth(0, 22, speed)), alpha: depth.alpha * 0.74, count: depth.count * much * (0.25 + storm * 0.12) };
    }
    if (style !== 'abstract') return layer;
    // Leave air between the marks. Even in high winds, flakes stay round and rain falls in short strokes.
    return { ...layer, count: count * 0.5, pace: pace * 0.6, size: size * 1.35, long: kind === 'snow' ? size : Math.min(42, long * 0.85) };
  }));
  return [...layers('rain', rain), ...layers('snow', snow)];
}

/** One of them, drawn from (0, 0) downwards, as a small picture to stamp. */
function streak(layer: Layer) {
  const { kind, size, long, alpha } = layer, abstract = layer.style === 'abstract';
  const [width, height] = [Math.ceil(size + 2), Math.ceil(long + size + 2)];
  const stamp = canvas(width, height);
  const context = stamp.getContext('2d');
  if (!context) return stamp;
  const colour = kind === 'rain' ? '200,226,255' : '250,252,255';
  if (abstract && kind === 'snow') {
    context.fillStyle = `rgba(${colour},${alpha * 0.86})`;
    context.beginPath();
    context.arc(width / 2, height / 2, size / 2, 0, Math.PI * 2);
    context.fill();
    return stamp;
  }
  if (long <= size * 1.3) {
    const middle = [width / 2, height / 2, 0, width / 2, height / 2, size / 2] as const;
    const soft = context.createRadialGradient(...middle);
    soft.addColorStop(0, `rgba(${colour},${alpha})`);
    soft.addColorStop(0.45, `rgba(${colour},${0.8 * alpha})`);
    soft.addColorStop(1, `rgba(${colour},0)`);
    context.fillStyle = soft;
    context.fillRect(0, 0, width, height);
    return stamp;
  }
  // Rain is bright where it is now, a flake in the middle of its way
  const along = context.createLinearGradient(0, 0, 0, height);
  along.addColorStop(0, `rgba(${colour},0)`);
  along.addColorStop(kind === 'rain' ? 0.9 : 0.55, `rgba(${colour},${alpha})`);
  along.addColorStop(1, `rgba(${colour},${kind === 'rain' ? alpha : 0})`);
  context.strokeStyle = abstract ? `rgba(${colour},${alpha})` : along;
  context.lineCap = 'round';
  context.lineWidth = size;
  context.beginPath();
  context.moveTo(width / 2, size / 2 + 1);
  context.lineTo(width / 2, height - size / 2 - 1);
  context.stroke();
  return stamp;
}

/**
 * Beats from one step to the next. A flake in a light wind goes three quarters of its own width in two of them, which leaves no gap. In twice
 * as many steps it looks the same, and has the whole page drawn twice as often.
 */
export const beatsOf = ({ kind, size, pace }: Pick<Layer, 'kind' | 'size' | 'pace'>) =>
  (kind === 'snow' ? nearestBeats(((0.75 * size) / pace) * BEAT, 2) : 1);

/** A layer over an area of this size: a picture that repeats the way it falls, and slides until it is where it was. */
export function fallingPicture(layer: Layer, [width, height]: readonly [number, number], seed: number) {
  const { angle, loop, pace, count, squalls, scale } = layer;
  const [sin, cos] = [Math.sin((angle * Math.PI) / 180), Math.cos((angle * Math.PI) / 180)];
  const across = Math.ceil(Math.abs(width * cos) + Math.abs(height * sin)), down = Math.ceil(Math.abs(width * sin) + Math.abs(height * cos));
  const stamp = streak(layer);
  const once = canvas(across / scale, loop / scale), context = once.getContext('2d');
  context?.scale(1 / scale, 1 / scale);
  const ranks = squalls ? field(layer.style).ranks : undefined;
  const random = randoms(seed);
  const all = Math.round((count * (1 + 0.7 * squalls) * across * loop) / (1660 * 620));
  for (let i = 0; i < all; i++) {
    const [x, y, chance] = [random() * across, random() * loop, random()];
    // Squalls are drawn out along the wind. They repeat with the picture.
    if (ranks && chance < squalls * (1 - smooth(0.35, 0.75, valueAt(ranks, Math.round(x / 3.4), Math.round((y / loop) * FIELD))))) continue;
    for (const again of y + stamp.height > loop ? [0, loop] : [0]) context?.drawImage(stamp, x - stamp.width / 2, y - again);
  }
  const picture = canvas(across / scale, (down + loop) / scale), whole = picture.getContext('2d');
  for (let y = 0; y < picture.height; y += loop / scale) whole?.drawImage(once, 0, y);
  free([stamp, once]);
  const at = (y: number) => `translate(${Math.round(width / 2)}px,${Math.round(height / 2)}px) rotate(${(-angle).toFixed(2)}deg)`
    + ` translate(${-across / 2}px,${(-down / 2 + y).toFixed(1)}px) scale(${scale})`;
  const beats = beatsOf(layer);
  picture.className = 'gliding';
  picture.style.cssText = gliding({ from: at(-loop), to: at(0), length: loop, pace, beats });
  return picture;
}

/** Veils of blown snow or spray that sweep over the page, from a fresh wind on. */
export function veil({ rain, snow, wind: { speed } }: Outside, layers: readonly Layer[], { cloud: { light }, day }: Look, area: readonly [number, number]) {
  const strength = smooth(9, 20, speed) * Math.max(snow, 0.6 * rain);
  const layer = layers[layers.length - 2];
  if (strength < 0.05 || !layer) return undefined;
  const angle = (layer.angle * Math.PI) / 180;
  const colour = snow ? shadeOfSnow(day) : light;
  const band = { cover: 0.5, light: colour, dark: colour, alpha: between(0, snow ? 0.42 : 0.26, strength), soft: 0.6, relief: 0 };
  return drifting({ ...band, scale: 3.2, stretch: 4.5, pace: layer.pace * 1.15 }, [Math.sin(angle), Math.cos(angle)], [0, 0], area);
}
const shadeOfSnow = (day: number) => [between(150, 236, day), between(162, 242, day), between(196, 250, day)] as const;
