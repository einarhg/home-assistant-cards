// How power flows in the home now: what it uses, and what the grid, the sun and the battery have to do with it. Only from readings that a home has
// said what they are (devices/other/flows.ts). What isn't known is said, a sum needs every one of its readings, and no load is ever added to it.

import type { HassStates } from '../../core/ha.ts';
import { powerText, wattsOf } from '../../core/power.ts';
import { repeatedReadings } from '../../devices/other/flows.ts';
import { flowsOf } from '../../devices/other/index.ts';
import type { Flow, FlowKind } from '../../devices/other/index.ts';
import { devicesOf, devicesOn } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';

type Hass = HassStates | undefined;
/** A reading with the name that it has on the screen. `own`: somebody gave it that, or there are several of its kind.
 *  `inHome`: a load that the home says is behind its meter, so a part of what the home uses. */
export interface Reading extends Flow { name: string; own: boolean; inHome?: boolean }
type Known = Reading & { watts: number };
/** A part of what comes in or goes out. `is`: 'home' is what the home uses, and 'inverter' what solar panels take while they make nothing. */
export interface Share { is: Exclude<FlowKind, 'load'> | 'inverter'; watts: number }

export interface EnergyNow {
  /** What the home uses. `measured`: a meter says so. Otherwise it is worked out, from the grid, the sun and the battery. */
  uses?: { watts: number; measured: boolean };
  /** One of the readings that would say it is silent, or they contradict each other. */
  unsure?: 'missing' | 'wrong';
  /** The home's own meters, where they don't say it: at least one is silent and says why, or is below zero. */
  meters: Reading[];
  /** The grid, the solar panels and the battery, each with what it says. */
  sources: Reading[];
  /** What single things use, the most first, and at the end what doesn't answer. */
  loads: Reading[];
  /** All that comes in and all that goes out. The two are the same, and only there when every part of them is known and the home's is what `uses` says. */
  balance?: { from: Share[]; to: Share[] };
  /** The entities whose reading is in here by itself, so nobody has to read it a second time. */
  told: ReadonlySet<string>;
}

const isKnown = (one: Reading): one is Known => one.watts !== null;
/** The sum of these, or null when there are none or one of them isn't known. */
const sumOf = (some: readonly Reading[]) => (some.length && some.every(isKnown) ? some.reduce((sum, { watts }) => sum + watts!, 0) : null);
/** Meters don't all tell at the same moment: so much may be between two that are right, in watts and as a part of the larger one. */
const SLACK = 50, PART = 0.05;
const isLess = (watts: number, than: number) => watts < than - Math.max(SLACK, than * PART);

const flowsIn = (hass: Hass, home: Home) => devicesOf(home, 'other').flatMap((device) => flowsOf(hass, device).map((flow) => ({ flow, device })));
function readingsOf(all: ReturnType<typeof flowsIn>): Reading[] {
  const isOnly = ({ is }: Flow) => all.filter(({ flow }) => flow.is === is).length === 1;
  return all.map(({ flow, device }) => ({ ...flow, name: flow.name ?? device.name, own: !!flow.name || flow.is === 'load' || !isOnly(flow) }));
}
/** A heater on this tab that measures its power is a load, and says already that it is. Which meter it is behind nobody has said. */
const heaters = (hass: Hass, home: Home): Reading[] => devicesOn(home, 'energy').flatMap((device) => {
  if (device.kind !== 'heater' || !device.power) return [];
  const watts = wattsOf(hass, device.power);
  return [{ is: 'load' as const, name: device.name, own: true, watts, ...(watts === null && { why: 'missing' as const }) }];
});
/** Which entities say no more than a reading here. A module makes its own readings, and what it says elsewhere is its own too. */
function toldBy(hass: Hass, home: Home, hasUses: boolean) {
  const flows = devicesOf(home, 'other').filter(({ module }) => !module).flatMap(({ flows = [] }) => flows)
    .filter(({ is, other_way: other }) => !other && (is !== 'home' || hasUses)).map(({ entity }) => entity);
  const heated = devicesOn(home, 'energy').flatMap((device) => (device.kind === 'heater' && device.power ? [device.power] : []));
  return new Set([...flows, ...heated].filter((id) => wattsOf(hass, id) !== null));
}

/** What the readings say together. Nothing in a home that has said of none what it is. */
export function energyNow(hass: Hass, home: Home): EnergyNow | undefined {
  const flows = flowsIn(hass, home), all = readingsOf(flows), of = (...kinds: FlowKind[]) => all.filter(({ is }) => kinds.includes(is));
  if (!all.length) return undefined;
  const grid = of('grid'), solar = of('solar'), battery = of('battery'), sources = [...grid, ...solar, ...battery];
  const repeated = repeatedReadings(flows.map(({ flow }) => flow));
  const own = of('home'), measured = repeated.some((one) => one.measured) ? null : sumOf(own);
  const known = home.flowsComplete && !repeated.some((one) => !one.measured) && sources.every(isKnown) && sources.length > 0;
  const total = (some: readonly Reading[]) => sumOf(some) ?? 0;
  const worked = known ? total(grid) + total(solar) - total(battery) : null;
  // A home uses no less than nothing, and no less than the largest load behind its own meter. Not than all of them: a charger may be behind the
  // garage's meter, and then it is measured twice.
  const inside = Math.max(0, ...of('load').filter((one) => !one.apart).filter(isKnown).map(({ watts }) => watts));
  // No home gives power by using it: such a meter counts the other way round, or is another one.
  const isBelow = own.some(({ watts }) => watts !== null && watts < 0);
  const isWrong = isBelow || [worked, measured].some((watts) => watts !== null && isLess(watts, inside))
    || (worked !== null && measured !== null && (isLess(worked, measured) || isLess(measured, worked)));
  const uses = isBelow ? undefined : measured !== null ? { watts: measured, measured: true }
    : worked !== null && !isWrong ? { watts: Math.max(0, worked), measured: false } : undefined;
  const loads = [...of('load').map((one) => ({ ...one, inHome: !one.apart })), ...heaters(hass, home)].sort((a, b) => (b.watts ?? -1) - (a.watts ?? -1));
  const share = (is: Share['is'], watts: number): Share[] => (Math.round(watts) > 0 ? [{ is, watts }] : []);
  // A drawing with another number than the one above it helps nobody, nor one where less goes out than comes in.
  const isSame = worked !== null && uses && Math.round(worked) >= 0 && powerText(uses.watts) === powerText(worked);
  const made = solar.filter(isKnown).map(({ watts }) => watts), above = (all: number[]) => all.reduce((sum, watts) => sum + Math.max(0, watts), 0);
  const inverters = above(made.map((watts) => -watts));
  const balance = !isSame || isWrong ? undefined : {
    from: [...share('solar', above(made)), ...share('battery', -total(battery)), ...share('grid', total(grid))],
    to: [...share('home', worked), ...share('inverter', inverters), ...share('battery', total(battery)), ...share('grid', -total(grid))],
  };
  const unsure = isWrong || repeated.length ? 'wrong' : !uses && (own.length || (home.flowsComplete && sources.length)) ? 'missing' : undefined;
  return {
    ...(uses && { uses }), ...(unsure && { unsure }), meters: measured === null || isBelow ? own : [], sources, loads,
    ...(balance?.from.length && balance.to.length && { balance }), told: toldBy(hass, home, own.length === 1),
  };
}
