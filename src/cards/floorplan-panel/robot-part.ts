import { HistoryRequest } from '../../core/history.ts';
// The robot vacuum on the plan: its dot (hidden at the dock), the room it is in, and the track of the
// current clean from HA's history.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassState, HassStates } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { inPolygon } from '../../features/floorplan/geometry.ts';
import { crossesWall } from '../../features/floorplan/lightmap.ts';
import type { Point } from '../../features/floorplan/geometry.ts';
import type { MapConfig } from './config.ts';
import type { PlanModel } from './model.ts';
import { atDock, planDirection, positionDelayed, POSITION_GAP, readPosition, toPlan } from './vacuum.ts';

interface RobotHost {
  config: MapConfig;
  hass?: (HassStates & Partial<HassWebSocket>) | undefined;
  shadowRoot: Pick<ShadowRoot, 'getElementById' | 'querySelector'>;
  model: Pick<PlanModel, 'planPercent'>;
  portrait: boolean | null;
}

type TrackPoint = [time: number, position: Point | null];

/** Break the line at the dock, gaps in telemetry and walls. Keep short mid-clean dock visits. */
export function route(track: TrackPoint[]) {
  let d = '';
  let docked = 0;
  let previous: Point | null = null;
  let lastTime = 0;
  let direction: Point | null = null;
  for (const [time, pt] of track) {
    if (!pt) {
      if (previous) docked = time;
      previous = direction = null;
      continue;
    }
    if (docked && time - docked > 15 * 60_000) d = '';
    docked = 0;
    const join = previous && time - lastTime < POSITION_GAP && !crossesWall(previous, pt);
    if (previous && join) {
      const dx = pt[0] - previous[0], dy = pt[1] - previous[1];
      if (Math.hypot(dx, dy) > 4) direction = [dx, dy];
    } else direction = null;
    d += (join ? 'L' : 'M') + pt[0].toFixed(0) + ' ' + pt[1].toFixed(0);
    previous = pt;
    lastTime = time;
  }
  return { d, docked, direction };
}

export class RobotPart {
  card: RobotHost;
  history: HistoryRequest;
  point: Point | null = null;
  track: TrackPoint[] = [];
  trackKey: string | null = null;
  loadedAt: number | null = null;
  dock: Point | null = null;
  private direction: Point | null = null;
  private marker: Point | null = null;
  private pathData: ReturnType<typeof route> | undefined;
  rendered = new WeakMap<SVGElement, string>();

  constructor(card: RobotHost) {
    this.card = card;
    this.history = new HistoryRequest();
  }

  reset() {
    this.history.cancel();
    this.point = null;
    this.track = [];
    this.trackKey = null;
    this.loadedAt = null;
    this.dock = null;
    this.direction = null;
    this.marker = null;
    this.pathData = undefined;
  }

  /** Moves the dot to the robot's position (hidden at the dock) and marks the room it is in. */
  move() {
    const h = this.card.hass;
    const c = this.card.config;
    if (!c.vacuum || !c.vac_dock) return;
    const sr = this.card.shadowRoot;
    const pos = stateObj(h, c.vacuum_pos);
    const charger = stateObj(h, c.charger_pos);
    const base = readPosition(charger?.state, charger?.attributes);
    // Small calibration changes at each charge shouldn't discard the current clean.
    if (base && (!this.dock || !atDock(base.x, base.y, ...this.dock))) {
      this.reset();
      this.dock = [base.x, base.y];
    }
    const [cx, cy] = this.dock ?? [NaN, NaN];
    const sample = readPosition(pos?.state, pos?.attributes);
    const pt = sample && c.vac_tf && !atDock(sample.x, sample.y, cx, cy) &&
      (this.dock || stateOf(h, c.vacuum) !== 'docked') ? toPlan(c.vac_tf, sample.x, sample.y) : null;
    const delayed = !!pt && positionDelayed(h, c);
    this.direction = sample && c.vac_tf && Number.isFinite(sample.yaw) ? planDirection(c.vac_tf, sample.yaw) : null;
    const dot = sr.getElementById('vdot');
    const at = pt || c.vac_dock;
    const p = this.card.model.planPercent(at[0], at[1]);
    if (dot) {
      dot.classList.toggle('on', !!pt);
      dot.classList.toggle('delayed', delayed);
      dot.style.left = p[0].toFixed(3) + '%';
      dot.style.top = p[1].toFixed(3) + '%';
    }
    const icon = sr.querySelector('#b-vac ha-icon');
    const name = pt ? 'mdi:home-lightning-bolt-outline' : 'mdi:robot-vacuum';
    if (icon && icon.getAttribute('icon') !== name) icon.setAttribute('icon', name);
    this.point = delayed ? null : pt;
    c.rooms.forEach((r, ri) => {
      const floor = sr.getElementById('fl-' + ri);
      if (floor) floor.classList.toggle('vac', !!this.point && inPolygon(this.point, r.poly));
    });
    this.loadTrack(sample ? pos : undefined, cx, cy, pt);
  }

  // Seed once from history, append live positions, then reconcile every 10 minutes.
  // Keep live points received while the history request was in flight.
  loadTrack(pos: HassState | undefined, cx: number, cy: number, pt: Point | null) {
    const { config: c, hass } = this.card;
    const tf = c.vac_tf;
    const id = c.vacuum_pos;
    const callWS = hass?.callWS;
    this.marker = pt;
    if (!pos || !tf || !id) return this.drawTrack(null);
    const now = Date.now();
    const duration = 3 * 3600e3;
    const updated = pos.last_updated || pos.last_changed || '';
    const key = [updated, pt].join('|');
    if (key !== this.trackKey) {
      this.trackKey = key;
      const timestamp = Date.parse(updated);
      const time = Number.isFinite(timestamp) ? timestamp : now;
      if (this.track[this.track.length - 1]?.[0] === time) this.track.pop();
      this.track.push([time, pt]);
      this.track = this.track.filter(([t]) => t >= now - duration);
      this.pathData = undefined;
    }
    if (callWS && (this.loadedAt == null || now - this.loadedAt >= 600000)) {
      this.loadedAt = now;
      this.history.load({ callWS: callWS.bind(hass) }, [id], duration, ({ r, err }) => {
        if (err) {
          this.loadedAt = now - 540000; // retry after a minute
          return;
        }
        const points = new Map<number, Point | null>();
        for (const row of r[id] || []) {
          const point = readPosition(row.s ?? row.state);
          const time = row.lu != null || typeof row.lc === 'number'
            ? Math.round(1000 * Number(row.lu ?? row.lc)) : Date.parse(row.last_updated || row.last_changed || '');
          if (!point || !Number.isFinite(time)) continue;
          const { x, y } = point;
          points.set(time, atDock(x, y, cx, cy) ? null : toPlan(tf, x, y));
        }
        for (const [time, point] of this.track) points.set(time, point);
        this.track = [...points].filter(([time]) => time >= now - duration).sort(([a], [b]) => a - b);
        this.pathData = undefined;
        this.drawTrack(this.marker);
      });
    }
    this.drawTrack(pt);
  }

  /**
   * Draws the track of the current clean and turns the dot toward where it is heading. A stay of more than
   * 15 min at the dock starts a new track; after a clean the track fades out over 90 s.
   */
  drawTrack(pt: Point | null) {
    const sr = this.card.shadowRoot;
    const path = sr.querySelector<SVGPathElement>('#vtrail');
    const dot = sr.getElementById('vdot');
    const { d, docked, direction } = this.pathData ??= route(this.track);
    const mid = /multitask/i.test(String(stateOf(this.card.hass, this.card.config.vacuum_status)));
    const on = !!pt || (mid && !!d);
    const age = docked ? Date.now() - docked : Infinity;
    const op = on ? 1 : age < 9e4 ? 1 - age / 9e4 : 0;
    if (path) {
      const line = op > 0 ? d : '';
      if (path.getAttribute('d') !== line) path.setAttribute('d', line);
      const k = on ? 'on' : op > 0 ? String(docked) : 'off';
      if (this.rendered.get(path) !== k) {
        this.rendered.set(path, k);
        path.style.transition = 'none';
        path.style.opacity = String(op);
        if (!on && op > 0) {
          path.getBoundingClientRect();
          path.style.transition = 'opacity ' + ((9e4 - age) / 1e3).toFixed(1) + 's linear';
          path.style.opacity = '0';
        }
      }
    }
    if (dot) {
      const facing = this.point && (this.direction ?? direction);
      dot.classList.toggle('hd', !!facing);
      if (facing) {
        const angle = Math.atan2(facing[1], facing[0]) * 180 / Math.PI;
        dot.style.setProperty('--h', (angle + (this.card.portrait ? 0 : 90)).toFixed(0) + 'deg');
      } else dot.style.removeProperty('--h');
    }
  }
}
