// What the weather looks like at this hour: the colours of the sky, the light on the clouds, and how much of each there is.

import { between, smooth } from '../../../core/num.ts';
import type { BackgroundStyle } from '../../../home/settings.ts';
import { blend, graded, inHueOf, noDarker, rgba } from '../../../ui/blend.ts';
import type { Rgb } from '../../../ui/blend.ts';
import { rgbOf } from '../../../ui/colors.ts';
import { downwards, halo, skyColours, subtleSky } from '../../../ui/sky.ts';
import type { SkyColours } from '../../../ui/sky.ts';
import type { MoonOrSun, Way } from './place.ts';
import type { Outside } from './outside.ts';

export interface Look {
  colours: SkyColours;
  /** 1 by day, 0 at night. */
  day: number;
  /** 1 while the sun is near the horizon and its light is warm. */
  warm: number;
  /** How much of the sun or the moon gets through the clouds. */
  clear: number;
  /** How bright the sky makes a room by its windows, 0 to 1: a little from dawn on, most on a clear day in summer. */
  daylight: number;
  /** How much of its own colour a floor shows, 0 to 1. Eyes see it by day in any weather, and hardly at dusk. */
  colourful: number;
  /** The sunny and the shaded side of a cloud, and how solid it is. */
  cloud: { light: Rgb; dark: Rgb; alpha: number };
}

const STORM: Rgb = [38, 28, 74];
/** Snow and fog hold the light of a town: a night in them is never quite dark. */
const PALE: SkyColours = [[38, 42, 66], [52, 55, 82], [66, 64, 90]];

export function lookOf(outside: Outside, moonlight: number): Look {
  const { sun: { height }, cover, rain, snow, fog } = outside;
  const thunder = outside.thunder ? 1 : 0;
  const day = smooth(-7, 12, height), night = 1 - smooth(-9, 2, height), warm = smooth(16, 2, height) * smooth(-9, -1, height);
  const grey = smooth(0.35, 1, cover), wet = Math.max(rain, thunder * 0.9);

  const light = between(1, 0.93, grey) * between(1, 0.86, rain) * between(1, 1.06, snow) * between(1, 0.8, thunder);
  const chroma = between(1, 0.52, grey) * between(1, 0.8, snow) * between(1, 0.55, fog);
  const pale = 0.62 * (1 - day) * Math.max(snow, fog * 0.7, rain * 0.25);
  const mist = graded([112, 128, 150], between(0.36, 0.86, day));
  const clearSky = skyColours(height);
  const through = (n: 0 | 1 | 2) => blend(blend(blend(graded(clearSky[n], light, chroma), STORM, 0.4 * thunder), PALE[n], pale), mist, 0.45 * fog);

  const sunny = blend(blend(rgbOf('#e9f2ff'), rgbOf('#ffbf8c'), warm), blend(rgbOf('#7f93c4'), rgbOf('#b9caf2'), moonlight), night);
  const shaded = blend(blend(rgbOf('#5b7fae'), rgbOf('#56447a'), warm), rgbOf('#0e1735'), night);
  const soft = Math.max(snow, fog);
  const lit = blend(graded(blend(sunny, rgbOf('#93a5bf'), 0.55 * wet * (1 - night)), between(1, 0.86, wet)), [226, 232, 244], 0.35 * soft * day);
  return {
    colours: [through(0), through(1), through(2)],
    day, warm,
    clear: 1 - 0.9 * smooth(0.25, 1, cover),
    // The sky is light before the sun is up, and gets brighter the higher that is
    daylight: (0.37 * smooth(-6, 5, height) + 0.63 * smooth(4, 37, height)) * between(1, 0.62, grey) * between(1, 0.65, wet) * between(1, 0.6, fog),
    colourful: smooth(7, 20, height),
    cloud: {
      light: lit,
      dark: blend(graded(shaded, between(1, 0.62, wet), between(1, 0.8, wet)), lit, 0.5 * soft),
      alpha: between(between(0.46, 0.52, warm), between(0.24, 0.5, moonlight), night) * between(1, 1.12, wet),
    },
  };
}

/** A soft light around the sun or the moon, on the side of the page where it is. */
function glow(way: Way, [width, height]: readonly [number, number], far: number, size: number, colour: Rgb, strength: number) {
  const radius = Math.hypot(width, height) / 2;
  const at = [width / 2 + way[0] * radius * far, height / 2 + way[1] * radius * far].map((v) => `${Math.round(v)}px`).join(' ');
  const alpha = (share: number) => rgba(colour, strength * share);
  return `radial-gradient(${Math.round(size * radius)}px circle at ${at},${alpha(1)},${alpha(0.42)} 28%,${alpha(0.12)} 60%,${alpha(0)})`;
}

/** The sky as the background of the page. */
export function skyCss(
  { colours, warm, clear, cloud }: Look, { cover, sun: { height } }: Outside,
  sun: Way, moon: MoonOrSun, page: readonly [number, number], style: BackgroundStyle,
) {
  if (style === 'subtle') {
    const night = height < -5;
    const at = (night ? moon.way : sun).map((v) => Math.round(50 + 45 * v) + '%').join(' ');
    const light = night ? cloud.light : blend([185, 224, 246], [255, 186, 142], warm);
    const strength = night ? 0.23 * moon.light : smooth(-5, 1, height) * (0.32 + 0.18 * warm);
    return subtleSky(colours, at, light, strength * clear);
  }
  const abstract = style === 'abstract';
  const glows: string[] = [];
  const shineAt = (way: Way, distance: number, size: number, colour: Rgb, strength: number) => {
    if (abstract) {
      // Keep the disc in the frame even on a tall phone.
      const edge = 40 / Math.max(Math.abs(way[0]), Math.abs(way[1]));
      const at = way.map((part) => Math.round(50 + part * edge) + '%').join(' ');
      glows.push(halo(at, Math.round(Math.min(...page) * 0.33) + 'px', colour, Math.min(1, strength * 1.6)));
    }
    glows.push(glow(way, page, distance, size, colour, abstract ? strength * 0.6 : strength));
  };
  const shine = (height < 0 ? smooth(-9, 0, height) * 0.7 : between(0.72, 0.42, smooth(3, 30, height))) * between(1, 0.12, smooth(0.3, 1, cover));
  if (shine > 0.01) {
    const high = smooth(0, 50, height);
    shineAt(sun, between(0.86, 0.42, high), between(1.2, 1.4, high), blend(rgbOf('#ff9a5a'), rgbOf('#fff0cc'), smooth(2, 28, height)), shine);
  }
  if (moon.light > 0.02) shineAt(moon.way, 0.86, 1.05, rgbOf('#a8c2ff'), 0.34 * moon.light * between(1, 0.3, cover));
  return [...glows, downwards(colours)].join();
}

/**
 * The floors: as dark as the sky, in the hue of its top, as the red of a low sun stays outside. By day they show their own `colour`, the
 * lighter the more light there is, and never darker than at dusk.
 */
export function floorOf({ colours: [top, middle, bottom], daylight, colourful }: Look, colour: Rgb) {
  const dark = inHueOf(top, blend(graded(middle, 0.8, 0.82), graded(bottom, 0.66, 0.7), 0.35));
  return blend(dark, noDarker(graded(colour, between(0.66, 0.86, daylight), 1.25), graded(dark, 0.95)), colourful);
}

/** Nearly solid, so that no weather shows in the rooms. */
export const floorCss = (look: Look, colour: Rgb) => rgba(floorOf(look, colour), 0.95);

/** How dark the glass over the sky has to be, for white text on it. */
export const glassOf = ({ day }: Look) => between(0.3, 0.5, day);
