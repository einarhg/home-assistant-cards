// The light on the floor: lamps, sun or moon, and the light of the sky by day, added up into a small picture (lightmap.ts) that
// fades in over the last one. Redrawn only when a lamp, its level or colour, the sun or the daylight changes.

import { daylight } from '../../features/floorplan/daylight.ts';
import { lightGrid } from '../../features/floorplan/light-grid.ts';
import type { LightGrid } from '../../features/floorplan/light-grid.ts';
import { lampReach, paintLight, sunlight } from '../../features/floorplan/lightmap.ts';
import type { LampShape, SkyPixels } from '../../features/floorplan/lightmap.ts';
import { floorColours, thrownBack } from '../../features/floorplan/flooring.ts';
import { skyLight } from '../../features/floorplan/sky-light.ts';
import type { HomeMap } from './card.ts';
import { stateObj } from '../../core/ha.ts';

/** The colour of the light of the sky, and how strong it is at a window on the brightest day. */
const DAYLIGHT = [250, 244, 230], BRIGHTEST = 1;

export interface ActiveLamp {
  key: string;
  f: LampShape;
  pct: number;
  rgb: number[];
}

export class GlowPart {
  card: HomeMap;
  grid: LightGrid | null;
  sun: (SkyPixels & { key: string }) | null;
  sunKey: string | null;
  /** What the sky gives each spot of this plan, worked out the first time it is day, and how much there is of it now. */
  private day: Float32Array | undefined;
  private daylight = 0;
  lamps: ActiveLamp[];
  drawn: string | null;
  front: number;
  canvas: HTMLCanvasElement | null;
  queued: boolean;
  /** A lamp is being dimmed: its light follows at once, instead of fading. */
  live = false;

  constructor(card: HomeMap) {
    this.card = card;
    this.grid = null; // the plan as a light grid (lightmap.ts)
    this.sun = null; // { key, rgb, a: light per cell } or null
    this.sunKey = null;
    this.lamps = []; // lamps that are on: { key, f, pct, rgb }
    this.drawn = null; // key of what the picture shows
    this.front = 0; // which of the two pictures shows
    this.canvas = null;
    this.queued = false;
  }

  /** A new plan: work out its grid, and draw everything again. */
  reset() {
    this.grid = lightGrid(this.card.floor);
    this.canvas = null;
    this.drawn = null;
    this.front = 0;
    this.sunKey = null;
    this.day = undefined;
  }

  /** The lamps that are on, read by the plan. */
  setLamps(lamps: ActiveLamp[]) {
    this.lamps = lamps;
    this.queue();
  }

  /** Sunlight (from sun.sun) or moonlight falling through the windows, dimmed by cloud. */
  drawSun() {
    const h = this.card.hass;
    const { sun, weather } = this.card.home;
    if (!this.grid) return;
    const a = stateObj(h, sun)?.attributes || {};
    const sky = skyLight({
      azimuth: a.azimuth,
      elevation: a.elevation,
      weather: stateObj(h, weather)?.state,
      lat: h?.config?.latitude,
      lon: h?.config?.longitude,
      now: Date.now(),
      north: this.card.floor.north,
    });
    const key = sky ? sky.key : 'off';
    if (this.sunKey === key) return;
    this.sunKey = key;
    this.sun = sky ? { key, rgb: sky.rgb, a: sunlight(this.grid, sky.sun) } : null;
    this.queue();
  }

  /** How much light the sky gives, 0 to 1. In steps, so that it isn't drawn again for every little. */
  setDaylight(much: number) {
    const now = Math.round(much * 25) / 25;
    if (now === this.daylight) return;
    this.daylight = now;
    this.queue();
  }

  /** Draws the light map once the lamps and the sun are both read (they change in the same update). */
  queue() {
    if (this.queued) return;
    this.queued = true;
    Promise.resolve().then(() => {
      this.queued = false;
      this.draw();
    });
  }

  draw() {
    const sr = this.card.shadowRoot;
    const g = this.grid;
    const front = sr.getElementById(`lm${this.front}`);
    if (!g || !front) return;
    const lamps = this.lamps;
    const key = `${lamps.map((l) => `${l.key}:${l.pct}:${l.rgb}`).join(',')}|${this.sun ? this.sun.key : ''}|${this.daylight}`;
    if (this.drawn === key) return;
    this.drawn = key;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = g.w;
      this.canvas.height = g.h;
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(g.w, g.h), skies: SkyPixels[] = this.sun ? [{ ...this.sun, shine: 0.42 }] : [];
    if (this.daylight) skies.push({ a: this.day ??= daylight(g), rgb: DAYLIGHT, much: this.daylight * BRIGHTEST });
    paintLight(
      g,
      lamps.map((l) => ({
        cells: lampReach(g, l.key, l.f),
        r: l.f.r * (0.7 + (l.pct / 100) * 0.3),
        op: (0.35 + (l.pct / 100) * 0.65) * (l.f.strength ?? 1),
        rgb: l.rgb,
      })),
      skies,
      img.data,
      this.daylight ? floorColours(this.card.floor).map((colour) => colour && thrownBack(colour)) : [],
    );
    ctx.putImageData(img, 0, 0);
    sr.getElementById('plan')?.classList.toggle('live', this.live);
    this.front = this.front ? 0 : 1;
    const back = sr.getElementById(`lm${this.front}`);
    if (!back) return;
    back.setAttribute('href', this.canvas.toDataURL());
    back.setAttribute('opacity', '1');
    front.setAttribute('opacity', '0');
  }
}
