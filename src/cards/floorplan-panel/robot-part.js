// The robot vacuum on the plan: its dot (hidden at the dock), the room it is in, and the track of the
// current clean from HA's history.

import { stateObj, stateOf } from '../../shared/ha.js';
import { inPolygon } from './geometry.js';
import { atDock, toPlan } from './vacuum.js';

export class RobotPart {
  constructor(card) {
    this.card = card;
    this.point = null; // where the robot is on the plan, or null at the dock
    this.track = null; // [time, plan point or null while at the dock]
    this.trackKey = null;
  }

  /** Moves the dot to the robot's position (hidden at the dock) and marks the room it is in. */
  move() {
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
    this.point = pt;
    const dot = sr.getElementById('vdot');
    const at = pt || c.vac_dock || [356, 238];
    const p = this.card.planPercent(at[0], at[1]);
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

  /** Fetches the robot's track of the last 3 hours from HA's history (once per position update), then draws it. */
  loadTrack(pos, cx, cy, pt) {
    const c = this.card.config;
    const h = this.card.hass;
    const tf = c.vac_tf;
    const key = pos ? pos.last_updated : '';
    if (pos && tf && h.callWS && this.trackKey !== key) {
      this.trackKey = key;
      h.callWS({
        type: 'history/history_during_period',
        start_time: new Date(Date.now() - 108e5).toISOString(),
        entity_ids: [c.vacuum_pos],
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      })
        .then((r) => {
          this.track = ((r && r[c.vacuum_pos]) || [])
            .map((o) => {
              let j;
              try {
                j = JSON.parse(o.s);
              } catch (err) {
                return null;
              }
              const x = +j.x;
              const y = +j.y;
              if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
              return [1e3 * o.lu, atDock(x, y, cx, cy) ? null : toPlan(tf, x, y)];
            })
            .filter(Boolean);
          this.drawTrack(this.point);
        })
        .catch(() => {});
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
