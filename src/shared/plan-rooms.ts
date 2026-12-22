// The rooms on the floor plan: their outline, sensors and lamps. Used by the Home Map and the Lights page, so
// both count and switch the same lamps.

import { profile } from './profile.ts';

const { devices, home, plan, rooms } = profile;

export const PLAN_ROOMS = Object.entries(plan.rooms).map(([id, shape]) => ({
  id, ...rooms[id], fixtures: [], ...shape,
  laundry: !!devices.washer && plan.roles.laundry === id,
  shower: home.features.shower && plan.roles.shower === id,
  entrance: !!devices.lock && plan.roles.entry === id,
  curtains: plan.roles.curtains === id,
  hotTub: !!devices.hot_tub && plan.roles.hotTub === id,
}));

export type PlanRoom = typeof PLAN_ROOMS[number] & { hum?: string };
export type PlanFixture = PlanRoom['fixtures'][number];
