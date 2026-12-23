// One robot vacuum on the plan: its dot (hidden at the dock), where it is, and the track of the current clean from HA's
// history.

import { stateObj } from '../../core/ha.ts';
import type { HassState, HassStates } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { moduleOf, readVacuum } from '../../devices/vacuum/index.ts';
import type { Place, Vacuum } from '../../devices/vacuum/index.ts';
import type { Floor } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';
import type { PlanModel } from './model.ts';
import { atDock, isDelayed, planDirection, route, toPlan } from './track.ts';
import type { TrackPoint } from './track.ts';

interface RobotHost {
  hass?: (HassStates & Partial<HassWebSocket>) | undefined;
  floor: Floor;
  shadowRoot: Pick<ShadowRoot, 'getElementById' | 'querySelector'>;
  model: Pick<PlanModel, 'planPercent'>;
  portrait: boolean | null;
}

export class RobotPart {
  readonly vacuum: Vacuum;
  private card: RobotHost;
  history: HistoryRequest;
  point: Point | null = null;
  track: TrackPoint[] = [];
  trackKey: string | null = null;
  loadedAt: number | null = null;
  dock: Place | null = null;
  private direction: Point | null = null;
  private marker: Point | null = null;
  private pathData: ReturnType<typeof route> | undefined;
  rendered = new WeakMap<SVGElement, string>();

  constructor(card: RobotHost, vacuum: Vacuum) {
    this.card = card;
    this.vacuum = vacuum;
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

  /** Moves the dot to the robot's position (hidden at the dock), and works out where it is. */
  move() {
    const { hass: h, floor, model, shadowRoot: sr } = this.card;
    const { vacuum } = this;
    const { map } = vacuum;
    if (!map) return;
    const track = moduleOf(vacuum).track(vacuum);
    const pos = track && stateObj(h, track.entity);
    const base = track?.read(stateObj(h, track.dock) ?? {}) ?? null;
    // Small calibration changes at each charge shouldn't discard the current clean.
    if (base && (!this.dock || !atDock(base, this.dock, map.dock_radius))) {
      this.reset();
      this.dock = base;
    }
    const sample = pos ? track.read(pos) : null;
    const pt = sample && !atDock(sample, this.dock, map.dock_radius) &&
      (this.dock || !readVacuum(h, vacuum).docked) ? toPlan(map.matrix, floor, sample) : null;
    const delayed = !!pt && isDelayed(h, vacuum);
    this.direction = sample?.heading != null ? planDirection(map.matrix, sample.heading) : null;
    const dot = sr.getElementById('vdot-' + vacuum.id);
    const p = model.planPercent(...(pt ?? vacuum.at ?? [0, 0]));
    if (dot) {
      dot.classList.toggle('on', !!pt);
      dot.classList.toggle('delayed', delayed);
      dot.style.left = p[0].toFixed(3) + '%';
      dot.style.top = p[1].toFixed(3) + '%';
    }
    const icon = sr.querySelector(`#bd-${vacuum.id} ha-icon`);
    const name = pt ? 'mdi:home-lightning-bolt-outline' : 'mdi:robot-vacuum';
    if (icon && icon.getAttribute('icon') !== name) icon.setAttribute('icon', name);
    this.point = delayed ? null : pt;
    this.loadTrack(sample ? pos : undefined, pt);
  }

  // Seed once from history, append live positions, then reconcile every 10 minutes.
  // Keep live points received while the history request was in flight.
  loadTrack(pos: HassState | undefined, pt: Point | null) {
    const { hass, floor } = this.card;
    const { map } = this.vacuum;
    const track = moduleOf(this.vacuum).track(this.vacuum);
    const callWS = hass?.callWS;
    this.marker = pt;
    if (!pos || !map || !track) return this.drawTrack(null);
    const { entity: id } = track;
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
          const place = track.read({ state: row.s ?? row.state ?? '' });
          const time = row.lu != null || typeof row.lc === 'number'
            ? Math.round(1000 * Number(row.lu ?? row.lc)) : Date.parse(row.last_updated || row.last_changed || '');
          if (place && Number.isFinite(time)) points.set(time, atDock(place, this.dock, map.dock_radius) ? null : toPlan(map.matrix, floor, place));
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
    const path = sr.querySelector<SVGPathElement>('#vtrail-' + this.vacuum.id);
    const dot = sr.getElementById('vdot-' + this.vacuum.id);
    const { d, docked, direction } = this.pathData ??= route(this.track, this.card.floor);
    const mid = readVacuum(this.card.hass, this.vacuum).resting;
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
