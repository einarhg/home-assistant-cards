// The light on the floor: lamps, sun or moon, and the light of the sky by day, added up into a small picture (lightmap.ts) that
// fades in over the last one, once the browser has loaded it. Redrawn only when a lamp, its level or colour, the sun or the daylight changes.

import { DAYLIGHT, daylight } from '../../features/floorplan/daylight.ts';
import { lightGrid, segments } from '../../features/floorplan/light-grid.ts';
import type { LightGrid, Segment } from '../../features/floorplan/light-grid.ts';
import { behindCloths, lampReach, paintLight } from '../../features/floorplan/lightmap.ts';
import type { LampShape, SkyPixels } from '../../features/floorplan/lightmap.ts';
import { floorColours, thrownBack } from '../../features/floorplan/flooring.ts';
import { skyLight } from '../../features/floorplan/sky-light.ts';
import { sunlight } from '../../features/floorplan/sunlight.ts';
import type { HomeMap } from './card.ts';
import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { coverPosition, hasFolds } from '../../devices/cover.ts';
import { hanging } from '../../features/floorplan/curtain.ts';

/** This much of the rays of the sun any floor throws back, whatever its colour. */
const SHINE = 0.42;

export interface ActiveLamp {
  key: string;
  f: LampShape;
  pct: number;
  rgb: number[];
}

type Surface = Pick<HomeMap, 'shadowRoot' | 'home' | 'model' | 'floor' | 'hass'>;

export class GlowPart {
  card: Surface;
  grid: LightGrid | null;
  sun: (SkyPixels & { key: string }) | null;
  sunKey: string | null;
  /** What the sky gives each spot of this plan, worked out the first time it is day, and how much there is of it now. */
  private day: Float32Array | undefined;
  private daylight = 0;
  /** Curtains and blinds, as far as they are closed: no light gets through. */
  cloths: Segment[] = [];
  clothsKey = '';
  /** How much the floors swallow of the rays of the sun or the moon: all that they do by day, and nothing in the dark, where those are faint. */
  private swallowed = 0;
  lamps: ActiveLamp[];
  drawn: string | null;
  front: number;
  canvas: HTMLCanvasElement | null;
  queued: boolean;
  /** A lamp is being dimmed: its light follows at once. Fades that overlap would darken every lamp, because all are in one picture. */
  live = false;

  constructor(card: Surface) {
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

  /** The plan was built anew: neither of its pictures shows any light yet. */
  reset() {
    this.front = 0;
    this.moved();
  }

  /** Something on the plan has another place: work out its grid, and draw all light again. The picture that shows stays until then. */
  moved() {
    this.grid = lightGrid(this.card.floor);
    this.canvas = null;
    this.drawn = null;
    this.sunKey = null;
    this.day = undefined;
  }

  /** The lamps that are on, read by the plan. */
  setLamps(lamps: ActiveLamp[]) {
    this.lamps = lamps;
    this.queue();
  }

  /** Reads how far the curtains are closed, to the nearest twentieth. One that is offline hangs nowhere. */
  private readCloths(hass: HassStates | undefined) {
    const lines = this.card.model.placed('cover').flatMap(({ line, entity }) => {
      const open = line ? coverPosition(hass, entity) : null;
      return line && open !== null ? [hanging(line, Math.round(open / 5) * 5, hasFolds(hass, entity))] : [];
    });
    const key = JSON.stringify(lines);
    if (key === this.clothsKey) return;
    [this.clothsKey, this.cloths, this.day] = [key, segments(lines, 0), undefined];
    this.queue();
  }

  /** Sunlight (from sun.sun) or moonlight falling through the windows, dimmed by cloud. */
  drawSun() {
    const h = this.card.hass;
    this.readCloths(h);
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
    const key = sky ? `${sky.key}|${this.clothsKey}` : 'off';
    if (this.sunKey === key) return;
    this.sunKey = key;
    this.sun = sky ? { key, rgb: sky.rgb, a: sunlight(this.grid, sky.sun, this.cloths) } : null;
    this.queue();
  }

  /** How much light the sky gives, 0 to 1. In steps, so that it isn't drawn again for every little. */
  setDaylight(much: number, colourful: number) {
    const [now, swallowed] = [much, colourful].map((v) => Math.round(v * 25) / 25) as [number, number];
    if (now === this.daylight && swallowed === this.swallowed) return;
    [this.daylight, this.swallowed] = [now, swallowed];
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
    const key = JSON.stringify([lamps.map((l) => [l.key, l.pct, l.rgb]), this.sun?.key, this.daylight, this.swallowed, this.clothsKey]);
    if (this.drawn === key) return;
    this.drawn = key;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = g.w;
      this.canvas.height = g.h;
    }
    const ctx = this.canvas.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(g.w, g.h), skies: SkyPixels[] = this.sun ? [{ ...this.sun, shine: 1 - this.swallowed * (1 - SHINE) }] : [];
    if (this.daylight) skies.push({ ...DAYLIGHT, a: this.day ??= daylight(g, this.cloths), much: this.daylight });
    paintLight(
      g,
      lamps.map((l) => ({
        cells: behindCloths(g, lampReach(g, l.key, l.f), l.f, this.cloths),
        r: l.f.r * (0.7 + (l.pct / 100) * 0.3),
        op: (0.35 + (l.pct / 100) * 0.65) * (l.f.strength ?? 1),
        rgb: l.rgb,
      })),
      skies,
      img.data,
      floorColours(this.card.floor).map((colour) => colour && thrownBack(colour)),
    );
    ctx.putImageData(img, 0, 0);
    sr.getElementById('plan')?.classList.toggle('live', this.live);
    const next = this.front ? 0 : 1;
    const back = sr.getElementById(`lm${next}`);
    if (!back) return;
    // Shown any sooner, it would be empty for a moment, and the whole plan dark.
    back.onload = () => {
      if (sr.getElementById(back.id) !== back) return; // the plan was built anew
      this.front = next;
      back.setAttribute('opacity', '1');
      front.setAttribute('opacity', '0');
    };
    back.setAttribute('href', this.canvas.toDataURL());
  }
}
