import { HistoryRequest } from '../../shared/history.js';
// The robot vacuum on the plan: its dot (hidden at the dock), the room it is in, and the track of the
// current clean from HA's history.

import { stateObj, stateOf } from '../../shared/ha.js';
import { inPolygon } from './geometry.js';
import { atDock, toPlan } from './vacuum.js';

export class RobotPart {
  constructor(card) {
    this.card = card;
    this.history = new HistoryRequest();
    this.reset();
  }

  reset() {
    this.history.cancel();
    this.point = null;
    this.track = [];
    this.trackKey = null;
    this.loadedAt = null;
    this.dock = null;
  }

  /** Moves the dot to the robot's position (hidden at the dock) and marks the room it is in. */
  move() {
    if (!this.card.config.vacuum || !this.card.config.vac_dock) return;
    const h = this.card.hass;
    const c = this.card.config;
    const sr = this.card.shadowRoot;
    const pos = stateObj(h, c.vacuum_pos);
    let pt = null;
    const charger = stateObj(h, c.charger_pos);
    const cx = charger ? parseFloat(charger.attributes.x) : NaN;
    const cy = charger ? parseFloat(charger.attributes.y) : NaN;
    if (pos && !atDock(parseFloat(pos.attributes.x), parseFloat(pos.attributes.y), cx, cy)) {
      const vx = parseFloat(pos.attributes.x);
      const vy = parseFloat(pos.attributes.y);
      if (Number.isFinite(vx) && Number.isFinite(vy) && c.vac_tf) pt = toPlan(c.vac_tf, vx, vy);
    }
    const dot = sr.getElementById('vdot');
    const at = pt || c.vac_dock;
    const p = this.card.model.planPercent(at[0], at[1]);
    if (dot) {
      dot.classList.toggle('on', !!pt);
      dot.style.left = p[0].toFixed(3) + '%';
      dot.style.top = p[1].toFixed(3) + '%';
    }
    c.rooms.forEach((r, ri) => {
      const floor = sr.getElementById('fl-' + ri);
      if (floor) floor.classList.toggle('vac', !!pt && inPolygon(pt, r.poly));
    });
    this.loadTrack(pos, cx, cy, pt);
  }

  // Seed once from history, append live positions, then reconcile every 10 minutes.
  // Keep live points received while the history request was in flight.
  loadTrack(pos, cx, cy, pt) {
    const { config: c, hass } = this.card;
    const tf = c.vac_tf;
    if (!pos || !tf || !hass.callWS) return this.drawTrack(pt);
    const dock = `${cx},${cy}`;
    if (dock !== this.dock) {
      this.reset();
      this.dock = dock;
    }
    this.point = pt;
    const now = Date.now();
    const key = [pos.last_updated, pos.attributes.x, pos.attributes.y].join('|');
    if (key !== this.trackKey) {
      this.trackKey = key;
      const timestamp = Date.parse(pos.last_updated);
      if (Number.isFinite(timestamp)) this.track.push([timestamp, pt]);
    }
    const duration = 3 * 3600e3;
    this.track = this.track.filter(([time]) => time >= now - duration);
    if (this.loadedAt == null || now - this.loadedAt >= 600000) {
      this.loadedAt = now;
      this.history.load(hass, [c.vacuum_pos], duration, ({ r, err }) => {
        if (err) {
          this.loadedAt = now - 540000; // retry after a minute
          return;
        }
        const points = new Map();
        for (const row of r[c.vacuum_pos] || []) {
          let point;
          try {
            point = JSON.parse(row.s);
          } catch {
            continue;
          }
          const x = Number(point?.x);
          const y = Number(point?.y);
          const time = Math.round(1000 * (row.lu ?? row.lc));
          if (![time, x, y].every(Number.isFinite)) continue;
          points.set(time, atDock(x, y, cx, cy) ? null : toPlan(tf, x, y));
        }
        for (const [time, point] of this.track) points.set(time, point);
        this.track = [...points].sort(([a], [b]) => a - b);
        this.drawTrack(this.point);
      });
    }
    this.drawTrack(pt);
  }

  /**
   * Draws the track of the current clean and turns the dot toward where it is heading. A stay of more than
   * 15 min at the dock starts a new track; after a clean the track fades out over 90 s.
   */
  drawTrack(pt) {
    const sr = this.card.shadowRoot;
    const path = sr.getElementById('vtrail');
    const dot = sr.getElementById('vdot');
    this.point = pt;
    const now = Date.now();
    let run = [];
    let docked = 0; // when the current stay at the dock began (0: out)
    for (const [tm, p] of this.track || []) {
      if (p) {
        if (docked && tm - docked > 9e5) run = [];
        docked = 0;
        run.push(p);
      } else if (run.length && !docked) docked = tm;
    }
    if (pt) {
      if (docked && now - docked > 9e5) run = [];
      const q = run[run.length - 1];
      if (!q || Math.hypot(q[0] - pt[0], q[1] - pt[1]) > 5) run = run.concat([pt]);
    }
    const mid = /multitask/i.test(String(stateOf(this.card.hass, this.card.config.vacuum_status)));
    const on = !!pt || (mid && run.length > 0);
    const age = docked ? now - docked : Infinity;
    const op = on ? 1 : age < 9e4 ? 1 - age / 9e4 : 0;
    if (path) {
      path.setAttribute('d', op > 0 && run.length > 1 ? 'M' + run.map((q) => q[0].toFixed(0) + ' ' + q[1].toFixed(0)).join('L') : '');
      const k = on ? 'on' : op > 0 ? String(docked) : 'off';
      if (path._k !== k) {
        path._k = k;
        path.style.transition = 'none';
        path.style.opacity = op;
        path.getBoundingClientRect();
        if (!on && op > 0) {
          path.style.transition = 'opacity ' + ((9e4 - age) / 1e3).toFixed(1) + 's linear';
          path.style.opacity = 0;
        }
      }
    }
    if (dot) {
      const n = run.length;
      if (pt && n > 1) {
        const s0 = run[n - 2];
        const s1 = run[n - 1];
        let dx = s1[0] - s0[0];
        let dy = s1[1] - s0[1];
        if (Math.hypot(dx, dy) > 4) {
          if (this.card.portrait) {
            const t = dx;
            dx = dy;
            dy = -t;
          }
          dot.style.setProperty('--h', ((180 * Math.atan2(dy, dx)) / Math.PI + 90).toFixed(0) + 'deg');
          dot.classList.add('hd');
        }
      }
      if (!pt) dot.classList.remove('hd');
    }
  }
}
