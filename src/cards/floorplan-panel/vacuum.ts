// The robot vacuum on the map: from its map coordinates (the position sensors) to plan units.

import { profile } from '../../home/profile.ts';
import { attrOf, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { MOP_PHASE, jobName, vacuumBusy } from '../../devices/vacuum/vacuum.ts';
import type { HassState, HassStates } from '../../core/ha.ts';
import type { MapConfig } from './config.ts';
import { VIEW } from '../../features/floorplan/geometry.ts';
import type { Point } from '../../features/floorplan/geometry.ts';

type Transform = NonNullable<MapConfig['vac_tf']>;
export const POSITION_GAP = 30_000;

function coordinate(value: unknown) {
  return typeof value === 'number' || (typeof value === 'string' && value.trim()) ? Number(value) : NaN;
}

/** Live map attributes, compact history JSON, or Xiaomi MIoT's nested position property. */
export function readPosition(state: string | undefined, attributes?: HassState['attributes']) {
  if (!state || isMissing(state)) return null;
  let value: unknown = attributes;
  if (attributes?.x == null || attributes.y == null) {
    try { value = JSON.parse(state); } catch { return null; }
  }
  if (!value || typeof value !== 'object') return null;
  if ('position' in value) value = value.position;
  if (!value || typeof value !== 'object' || !('x' in value) || !('y' in value)) return null;
  const x = coordinate(value.x);
  const y = coordinate(value.y);
  const yaw = 'yaw' in value ? coordinate(value.yaw) : NaN;
  return Number.isFinite(x) && Number.isFinite(y) ? { x, y, yaw } : null;
}

export function positionDelayed(hass: HassStates | undefined, c: MapConfig) {
  const pos = stateObj(hass, c.vacuum_pos);
  const updated = Date.parse(pos?.last_updated || pos?.last_changed || '');
  if (!Number.isFinite(updated) || Date.now() - updated < POSITION_GAP) return false;
  const vac = stateOf(hass, c.vacuum);
  const status = stateOf(hass, c.vacuum_status);
  return vacuumBusy(vac, status) || vac === 'returning' || /go charging/i.test(status);
}

/** MIoT yaw is in milliradians. Transform the direction without the map's translation. */
export function planDirection(tf: Transform, yaw: number): Point {
  const x = Math.cos(yaw / 1000);
  const y = Math.sin(yaw / 1000);
  return [tf[0] * x + tf[1] * y, tf[3] * x + tf[4] * y];
}

/** Robot map x, y to plan x, y with the config's vac_tf, kept on the plan. */
export const toPlan = (tf: Transform, x: number, y: number): [number, number] => [clamp(tf[0] * x + tf[1] * y + tf[2], VIEW.x, VIEW.x + VIEW.w), clamp(tf[3] * x + tf[4] * y + tf[5], VIEW.y, VIEW.y + VIEW.h)];

/** Whether robot map x, y is at the charger (cx, cy; NaN when unknown). */
export const atDock = (x: number, y: number, cx: number, cy: number) => Number.isFinite(cx) && Math.hypot(x - cx, y - cy) < (profile.plan.vacuum.dockRadius ?? 300);

/** The vacuum's status in words (shared jobName, using its clean type and mop phase), or null. */
export function vacuumJob(hass: HassStates | undefined, c: Pick<MapConfig, 'vacuum'>, status?: string) {
  const type = Number(attrOf(hass, c.vacuum, 'vacuum.sweep_mop_type'));
  return jobName(status || '', Number.isFinite(type) ? type : 0, stateOf(hass, MOP_PHASE) === 'on');
}
