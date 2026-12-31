// How power flows in the home now: what it uses, and what the grid, the sun and the battery have to do with it. Only from readings that a home has
// said what they are (devices/other/flows.ts). What isn't known is said, a sum needs every one of its readings, and no load is ever added to it.

import type { HassStates } from '../../core/ha.ts';
import { wattsOf } from '../../core/power.ts';
import { flowsOf } from '../../devices/other/index.ts';
import type { Flow, FlowKind } from '../../devices/other/index.ts';
import { devicesOf, devicesOn } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';

type Hass = HassStates | undefined;
/** A reading with the name that it has on the screen. `own`: somebody gave it that, or there are several of its kind.
 *  `inHome`: a load that the home says is behind its meter, so a part of what the home uses. */
export interface Reading extends Flow { name: string; own: boolean; inHome?: boolean }
type Known = Reading & { watts: number };
/** A part of what comes in or goes out. `is`: 'home' is what the home uses. */
export interface Share { is: Exclude<FlowKind, 'load'>; watts: number }

export interface EnergyNow {
  /** What the home uses. `measured`: a meter says so. Otherwise it is worked out, from the grid, the sun and the battery. */
  uses?: { watts: number; measured: boolean };
  /** Why nobody can say it, where the home has all of the readings: one is silent, or they contradict each other. */
  unsure?: 'missing' | 'wrong';
  /** The grid, the solar panels and the battery, each with what it says. */
  sources: Reading[];
  /** What single things use, the most first, and at the end what doesn't answer. */
  loads: Reading[];
  /** All that comes in and all that goes out. The two are the same, and only there when every part of them is known. */
  balance?: { from: Share[]; to: Share[] };
}

const isKnown = (one: Reading): one is Known => one.watts !== null;
/** The sum of these, or null when there are none or one of them isn't known. */
const sumOf = (some: readonly Reading[]) => (some.length && some.every(isKnown) ? some.reduce((sum, { watts }) => sum + watts!, 0) : null);
/** Meters don't all tell at the same moment: so much may be between two that are right, in watts and as a part of the larger one. */
const SLACK = 50, PART = 0.05;
const isLess = (watts: number, than: number) => watts < than - Math.max(SLACK, than * PART);

function readingsOf(hass: Hass, home: Home): Reading[] {
  const all = devicesOf(home, 'other').flatMap((device) => flowsOf(hass, device).map((flow) => ({ flow, device })));
  const isOnly = ({ is }: Flow) => all.filter(({ flow }) => flow.is === is).length === 1;
  return all.map(({ flow, device }) => ({ ...flow, name: flow.name ?? device.name, own: !!flow.name || flow.is === 'load' || !isOnly(flow) }));
}
/** A heater on this tab that measures its power is a load, and says already that it is. Which meter it is behind nobody has said. */
const heaters = (hass: Hass, home: Home): Reading[] => devicesOn(home, 'energy').flatMap((device) => {
  if (device.kind !== 'heater' || !device.power) return [];
  const watts = wattsOf(hass, device.power);
  return [{ is: 'load' as const, name: device.name, own: true, watts, ...(watts === null && { why: 'missing' as const }) }];
});

/** What the readings say together. Nothing in a home that has said of none what it is. */
export function energyNow(hass: Hass, home: Home): EnergyNow | undefined {
  const all = readingsOf(hass, home), of = (...kinds: FlowKind[]) => all.filter(({ is }) => kinds.includes(is));
  if (!all.length) return undefined;
  const grid = of('grid'), solar = of('solar'), battery = of('battery'), sources = [...grid, ...solar, ...battery];
  const measured = sumOf(of('home')), known = home.flowsComplete && sources.every(isKnown) && sources.length > 0;
  const total = (some: readonly Reading[]) => sumOf(some) ?? 0;
  const worked = known ? total(grid) + total(solar) - total(battery) : null;
  // A home uses no less than nothing, and no less than a load behind its own meter.
  const inside = of('load').filter((one) => !one.apart).filter(isKnown).reduce((sum, { watts }) => sum + watts, 0);
  const isWrong = worked !== null && (isLess(worked, Math.max(0, inside)) || (measured !== null && (isLess(worked, measured) || isLess(measured, worked))));
  const uses = measured !== null ? { watts: measured, measured: true }
    : worked !== null && !isWrong ? { watts: Math.max(0, worked), measured: false } : undefined;
  const loads = [...of('load').map((one) => ({ ...one, inHome: !one.apart })), ...heaters(hass, home)].sort((a, b) => (b.watts ?? -1) - (a.watts ?? -1));
  const share = (is: Share['is'], watts: number): Share[] => (Math.round(watts) > 0 ? [{ is, watts }] : []);
  const balance = worked === null || isWrong ? undefined : {
    from: [...share('solar', total(solar)), ...share('battery', -total(battery)), ...share('grid', total(grid))],
    to: [...share('home', worked), ...share('battery', total(battery)), ...share('grid', -total(grid))],
  };
  return {
    ...(uses && { uses }), ...(home.flowsComplete && (isWrong || !uses) && { unsure: isWrong ? 'wrong' as const : 'missing' as const }), sources, loads,
    ...(balance?.from.length && balance.to.length && { balance }),
  };
}
