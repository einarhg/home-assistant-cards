// The light on the floor: lamps and sun or moon added up into a small picture (lightmap.js) that fades in
// over the last one. Redrawn only when a lamp, its level or colour, or the sun changes.

import { moonPosition } from './moon.js';
import { CELL, GRID, lampReach, lightGrid, paintLight, sunlight } from './lightmap.js';

export { CELL, GRID };

export class GlowPart {
  constructor(card) {
    this.card = card;
    this.grid = null; // the plan as a light grid (lightmap.js)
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
    this.grid = lightGrid(this.card.config.rooms);
    this.drawn = null;
    this.sunKey = null;
  }

  /** The lamps that are on, read by the plan. */
  setLamps(lamps) {
    this.lamps = lamps;
    this.queue();
  }

  /** Sunlight (from sun.sun) or moonlight falling through the windows, dimmed by cloud. North is up. */
  drawSun() {
    const h = this.card.hass;
    const c = this.card.config;
    if (!this.grid) return;
    const a = (h.states[c.sun] || {}).attributes || {};
    let az = +a.azimuth;
    let el = +a.elevation;
    const w = String((h.states[c.weather] || {}).state || '');
    const clear = /sunny|clear/.test(w) ? 1 : /partly/.test(w) ? 0.55 : /rain|snow|pour|hail|lightning/.test(w) ? 0.08 : /fog|cloudy/.test(w) ? 0.12 : 0.35;
    let k = 0;
    let rgb = [255, 199, 125];
    if (el > 0) {
      k = Math.min(1, el / 6) * 0.5 * clear;
      if (el >= 12) rgb = [255, 241, 207];
    } else if (!(el > -6) && h.config && h.config.latitude != null) {
      const m = moonPosition(Date.now(), h.config.latitude, h.config.longitude);
      if (m.alt > 0) {
        az = m.az;
        el = m.alt;
        k = Math.min(1, m.alt / 8) * m.frac * 0.26 * clear;
        rgb = [180, 205, 255];
      }
    }
    const key = k > 0.004 ? `${Math.round(az)}|${Math.round(el * 2)}|${k.toFixed(3)}|${rgb}` : 'off';
    if (this.sunKey === key) return;
    this.sunKey = key;
    const sun = { sx: Math.sin((az * Math.PI) / 180), sy: -Math.cos((az * Math.PI) / 180), el, k };
    this.sun = key === 'off' ? null : { key, rgb, a: sunlight(this.grid, sun) };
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
    const key = `${lamps.map((l) => `${l.key}:${l.pct}:${l.rgb}`).join(',')}|${this.sun ? this.sun.key : ''}`;
    if (this.drawn === key) return;
    this.drawn = key;
    if (!this.canvas) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = GRID.w;
      this.canvas.height = GRID.h;
    }
    const ctx = this.canvas.getContext('2d');
    const img = ctx.createImageData(GRID.w, GRID.h);
    paintLight(
      g,
      lamps.map((l) => ({
        cells: lampReach(g, l.key, l.f),
        r: l.f.r * (0.7 + (l.pct / 100) * 0.3),
        op: 0.35 + (l.pct / 100) * 0.65,
        rgb: l.rgb,
      })),
      this.sun,
      img.data,
    );
    ctx.putImageData(img, 0, 0);
    this.front = this.front ? 0 : 1;
    const back = sr.getElementById(`lm${this.front}`);
    back.setAttribute('href', this.canvas.toDataURL());
    back.setAttribute('opacity', '1');
    front.setAttribute('opacity', '0');
  }
}
