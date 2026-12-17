// The robot vacuum on the map: from its map coordinates (the position sensors) to plan units.

import { attrOf, stateOf } from '../../shared/ha.js';
import { clamp } from '../../shared/num.js';
import { MOP_PHASE, jobName } from '../../shared/vacuum.js';
import { VIEW } from './geometry.js';

/** Robot map x, y to plan x, y with the config's vac_tf, kept on the plan. */
export const toPlan = (tf, x, y) => [clamp(tf[0] * x + tf[1] * y + tf[2], VIEW.x, VIEW.x + VIEW.w), clamp(tf[3] * x + tf[4] * y + tf[5], VIEW.y, VIEW.y + VIEW.h)];

/** Whether robot map x, y is at the charger (cx, cy; NaN when unknown). */
export const atDock = (x, y, cx, cy) => Number.isFinite(cx) && Math.hypot(x - cx, y - cy) < 300;

/** Out cleaning, dock trips of a multitask clean included; `status` is the status sensor's state ('' when missing). */
export const vacuumBusy = (vac, status) => vac === 'cleaning' || /multitask/i.test(status) || (/sweep|mop|clean/i.test(status) && !/wash|dry|return/i.test(status));

/** The vacuum's status in words (shared jobName, using its clean type and mop phase), or null. */
export function vacuumJob(hass, c, status) {
  const type = Number(attrOf(hass, c.vacuum, 'vacuum.sweep_mop_type'));
  return jobName(status || '', Number.isFinite(type) ? type : 0, stateOf(hass, MOP_PHASE) === 'on');
}
