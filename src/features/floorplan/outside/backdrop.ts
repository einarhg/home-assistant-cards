// The layers behind the plan, from the back: the sky, the stars, the clouds, a front on its way, what falls, and lightning. Each is
// painted once and then only moves as a whole. A layer is painted again when something that it shows is different, and fades in over the
// one before.

import { smooth } from '../../../core/num.ts';
import type { BackgroundStyle } from '../../../home/settings.ts';
import { endless, LARGE } from '../../../ui/beat.ts';
import { still } from '../../../ui/still.ts';
import { bankAhead, cloudBands, drifting } from './clouds.ts';
import { fallingPicture, layersOf, veil } from './falling.ts';
import { lookOf, skyCss } from './look.ts';
import type { Look } from './look.ts';
import { keepTime, motionCss } from './motion.ts';
import { randoms } from './noise.ts';
import type { Outside } from './outside.ts';
import { canvas, discard } from './picture.ts';
import { moonAt, wayTo } from './place.ts';
import type { MoonOrSun, Place, Way } from './place.ts';

const LAYERS = ['sky', 'stars', 'clouds', 'ahead', 'fall', 'flash'] as const;
type Layer = (typeof LAYERS)[number];
type Size = readonly [width: number, height: number];

export interface Scene {
  outside: Outside;
  style: BackgroundStyle;
  look: Look;
  /** The page's background as CSS. */
  sky: string;
  /** Where on the screen the wind blows to, and what lights the clouds. */
  along: Way;
  light: Way;
  sun: Pick<MoonOrSun, 'way' | 'height'>;
  moon: MoonOrSun;
  page: Size;
}

/** The same sky seen from the map or a page without a plan. */
export function sceneOf(outside: Outside, page: Size, now: number, place: Place, lies: { north: number; turned: boolean }, style: BackgroundStyle): Scene {
  const sun = { way: wayTo(outside.sun.from, lies), height: outside.sun.height };
  const moon = moonAt(now, place, sun.height, lies);
  const look = lookOf(outside, moon.light);
  const sky = skyCss(look, outside, sun.way, moon, page, style);
  return { outside, style, look, sky, sun, moon, page, along: wayTo(outside.wind.from + 180, lies), light: moon.light > 0.05 ? moon.way : sun.way };
}

const FADE = 1500;
/** Pictures are a little larger than the page, so that dragging the window's edge doesn't paint them anew all the time. */
const roomy = ([width, height]: Size): Size => [Math.ceil(width / 64) * 64, Math.ceil(height / 64) * 64];

/** Stars, the fewer the more clouds there are. */
function starsOver([width, height]: Size, share: number, abstract: boolean) {
  const picture = canvas(width, height), context = picture.getContext('2d');
  const random = randoms(77);
  for (let i = 0; context && i < (width * height) / 6200; i++) {
    const [x, y, large, tint] = [random() * width, random() * height, random() ** 3.2, random()];
    context.globalAlpha = share * (0.34 + 0.66 * large);
    context.fillStyle = tint < 0.2 ? '#ffe9cf' : tint < 0.45 ? '#cfe0ff' : '#fff';
    context.beginPath();
    if (abstract && large > 0.6) {
      const r = 5 * large;
      context.moveTo(x, y - r);
      for (const [dx, dy] of [[r, 0], [0, r], [-r, 0], [0, -r]] as const) context.quadraticCurveTo(x, y, x + dx, y + dy);
    } else context.arc(x, y, 0.6 + 1.35 * large, 0, 7);
    context.fill();
  }
  return picture;
}

const box = (look: string, background = '') => {
  const made = document.createElement('div');
  if (look) made.className = look;
  made.style.background = background;
  return made;
};

/** What is on each layer, by what it depends on. Rounded, so that it isn't painted again for a change that nobody sees. */
function layersIn(scene: Scene): Record<Layer, [key: string, paint: () => Element[]]> {
  const { outside, look, sky, along, light, style } = scene;
  const abstract = style === 'abstract', subtle = style === 'subtle';
  const page = roomy(scene.page);
  const { sun: { height }, cover, rain, snow, fog, thunder, wind: { speed }, ahead } = outside;
  const near = (v: number, step: number) => Math.round(v / step);
  const lit = [near(height, height < 20 ? 1 : 5), near(scene.moon.light, 0.1), light.map((v) => near(v, 0.1))];
  const wind = [near(speed, 1), along.map((v) => near(v, 0.05))];
  const starry = smooth(-5, -12, height) * (1 - smooth(0.1, 0.85, cover)) * (1 - fog) * (subtle ? 0.32 : 1);
  return {
    sky: [sky, () => [box('', sky)]],
    stars: [starry < 0.02 ? '' : String([page, near(starry, 0.1)]), () => [starsOver(page, starry, abstract)]],
    clouds: [String([page, lit, wind, near(cover, 0.04), rain, snow, fog, thunder]), () =>
      cloudBands(outside, look, style).map((band) => drifting(band, along, light, page))],
    ahead: [ahead ? String([page, wind, ahead.snow, near(ahead.hours, 0.25), near(look.day, 0.1)]) : '', () =>
      (ahead ? [bankAhead(ahead, along, look, page, style)] : [])],
    fall: [rain || snow ? String([page, wind, rain, snow, near(look.day, 0.2)]) : '', () => {
      const layers = layersOf(outside, along, style);
      const blown = style === 'classic' && veil(outside, layers, look, page);
      return [...(blown ? [blown] : []), ...layers.map((layer, n) => fallingPicture(layer, page, 991 + 77 * n))];
    }],
    flash: [thunder && !subtle ? 'on' : '', () => [box('lightning')]],
  };
}

export class Backdrop {
  private shown = new Map<Layer, string>();
  private place: Element | null = null;

  /** Nobody sees it any more. */
  clear() {
    [...(this.place?.children ?? [])].forEach(discard);
    this.place = null;
    this.shown.clear();
  }

  /** `into`: an empty place on the page. */
  draw(into: HTMLElement, scene: Scene) {
    if (this.place !== into) {
      this.clear();
      this.place = into;
      into.replaceChildren(...LAYERS.map((name) => box(`layer-${name}`)));
    }
    const atOnce = still(into);
    Object.entries(layersIn(scene)).forEach(([name, [key, paint]], n) => {
      const before = this.shown.get(name as Layer);
      if (before === key) return;
      this.shown.set(name as Layer, key);
      const layer = into.children[n]!, old = [...layer.children];
      const fresh = key ? paint() : [];
      layer.prepend(...fresh);
      keepTime(layer);
      if (atOnce || before === undefined) old.forEach(discard);
      else {
        // The sky stays whole below the one that goes. What has gaps takes turns.
        if (name !== 'sky') fresh.forEach((element) => element.animate({ opacity: [0, 1] }, FADE));
        for (const element of old) {
          // One that is on its way out already doesn't wait for the next
          if (element.classList.contains('leaving')) discard(element);
          else element.animate({ opacity: [1, 0] }, { duration: FADE, fill: 'forwards' }).onfinish = () => discard(element);
          element.classList.add('leaving');
        }
      }
    });
  }
}

/** Twice in a moment, and then a long time nothing. */
const LIGHTNING = endless('lightning', LARGE, 'opacity:0',
  [10, 'opacity:0'], [0.03, 'opacity:.85'], [0.04, 'opacity:.15'], [0.04, 'opacity:.6'], [0.2, 'opacity:0'], [0.7, 'opacity:0']);

export const backdropCss = (sky: string) => `
  ${sky}{overflow:hidden;contain:strict}
  ${sky}>*,${sky}>*>*{position:absolute;inset:0}
  ${sky} canvas{inset:auto;left:0;top:0}
  .lightning{opacity:0;background:radial-gradient(70% 90% at 68% 12%,rgba(214,206,255,.6),rgba(150,140,255,.22) 45%,transparent 80%)!important;
    animation:${LIGHTNING.run}}
  ${LIGHTNING.keyframes}
  ${motionCss}`;
