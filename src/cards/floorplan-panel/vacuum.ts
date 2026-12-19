// The robot vacuum on the map: from its map coordinates (the position sensors) to plan units.

import { profile } from '../../shared/profile.ts';
import { attrOf, stateOf } from '../../shared/ha.ts';
import { clamp } from '../../shared/num.ts';
import { MOP_PHASE, jobName } from '../../shared/vacuum.ts';
import type { HassStates } from '../../shared/ha.ts';
import type { MapConfig } from './config.ts';
import { VIEW } from './geometry.ts';

/** Robot map x, y to plan x, y with the config's vac_tf, kept on the plan. */
export const toPlan = (tf: NonNullable<MapConfig['vac_tf']>, x: number, y: number): [number, number] => [clamp(tf[0] * x + tf[1] * y + tf[2], VIEW.x, VIEW.x + VIEW.w), clamp(tf[3] * x + tf[4] * y + tf[5], VIEW.y, VIEW.y + VIEW.h)];

/** Whether robot map x, y is at the charger (cx, cy; NaN when unknown). */
export const atDock = (x: number, y: number, cx: number, cy: number) => Number.isFinite(cx) && Math.hypot(x - cx, y - cy) < (profile.plan.vacuum.dockRadius ?? 300);

/** The vacuum's status in words (shared jobName, using its clean type and mop phase), or null. */
export function vacuumJob(hass: HassStates | undefined, c: Pick<MapConfig, 'vacuum'>, status?: string) {
  const type = Number(attrOf(hass, c.vacuum, 'vacuum.sweep_mop_type'));
  return jobName(status || '', Number.isFinite(type) ? type : 0, stateOf(hass, MOP_PHASE) === 'on');
}
