// The power that a device measures, in watts and in one direction for every home. What a sensor's plus and minus mean, and whether it has one sensor
// for each direction, is in the settings of the device or in its module, and nobody guesses it from a name.

import { silentFor, stateOf, isMissing } from '../../core/ha.ts';
import { wattsOf } from '../../core/power.ts';
import { MINUTE } from '../../core/time.ts';
import type { Hass, Other } from './types.ts';

export const FLOWS = ['grid', 'solar', 'battery', 'home', 'load'] as const;
export type FlowKind = typeof FLOWS[number];

/** Why there is no reading: the sensor doesn't answer, has said nothing for too long, or measures no power, such as one in kWh. */
export type NoReading = 'missing' | 'stale' | 'no power';
export interface Flow {
  is: FlowKind;
  /** What it is called where there are several. The device's name unless set. */
  name?: string | undefined;
  /**
   * Now, in watts, or null when nobody knows. Grid: above 0 the home takes power, below it gives some back. Battery: above 0 it charges, below it
   * gives. Solar: what it makes. Home: all that the home uses. Load: what this one thing uses.
   */
  watts: number | null;
  why?: NoReading | undefined;
  /** For a load that the home's meter doesn't see. Any other one is a part of what the home uses. */
  apart?: boolean | undefined;
}

type Setting = NonNullable<Other['flows']>[number];
/** A reading that is still as the settings say. One that a module made by itself has none: nobody knows what it is made from. */
const madeFrom = new WeakMap<Flow, Setting>();

/** Two independent sums, each using an entity at most once. Loads never enter either sum. By where each is. */
function repeatedIn(all: readonly { path: string; flow: Setting }[]) {
  const seen = new Map<string, string>(), repeated = new Map<string, { entity: string; measured: boolean }>();
  for (const { path: place, flow: { entity, other_way, is } } of all) {
    if (is === 'load') continue;
    const measured = is === 'home';
    const add = (id: string, field: string) => {
      const key = measured + '/' + id, path = `${place}.${field}`, first = seen.get(key);
      if (first) {
        repeated.set(first, { entity: id, measured });
        repeated.set(path, { entity: id, measured });
      } else seen.set(key, path);
    };
    add(entity, 'entity');
    if (other_way && (is === 'grid' || is === 'battery')) add(other_way, 'other_way');
  }
  return repeated;
}
/**
 * In the settings, where no module runs. One of the home's own may read its meters in another way, and only the cards find out what counts.
 */
export const repeatedMeters = (devices: readonly { kind: string; flows?: Other['flows'] }[]) => repeatedIn(devices.flatMap((device, i) =>
  (device.kind === 'other' ? device.flows ?? [] : []).map((flow, j) => ({ path: `devices[${i}].flows[${j}]`, flow }))));
/** Among the readings that count, whichever module gave them. */
export const repeatedReadings = (flows: readonly Flow[]) => [...repeatedIn(flows.flatMap((one, i) => {
  const flow = madeFrom.get(one);
  return flow ? [{ path: String(i), flow }] : [];
})).values()];

/** One sensor now. */
function read(hass: Hass, id: string, minutes: number | undefined, now: number): Pick<Flow, 'watts' | 'why'> {
  if (isMissing(stateOf(hass, id))) return { watts: null, why: 'missing' };
  if (minutes && (silentFor(hass, id, now) ?? 0) > minutes * MINUTE) return { watts: null, why: 'stale' };
  const watts = wattsOf(hass, id);
  return watts === null ? { watts, why: 'no power' } : { watts };
}

/** What the settings say that a device measures. */
export function flowsInSettings(hass: Hass, { flows = [], report_minutes: minutes }: Other, now = Date.now()): Flow[] {
  return flows.map((flow) => {
    const reading = readingOf(hass, flow, minutes, now);
    madeFrom.set(reading, flow);
    return reading;
  });
}
function readingOf(hass: Hass, flow: Setting, minutes: number | undefined, now: number): Flow {
  const { is, entity, above_zero: means = 'takes', other_way: other, name, apart } = flow;
  const one = read(hass, entity, minutes, now), two = other === undefined ? { watts: 0 } : read(hass, other, minutes, now);
  const about = { is, ...(name && { name }), ...(apart && { apart }) };
  if (one.watts === null || two.watts === null) return { ...about, watts: null, why: one.why ?? ('why' in two ? two.why : undefined) };
  const isTwoWay = is === 'grid' || is === 'battery', net = one.watts - (isTwoWay ? two.watts : 0);
  return { ...about, watts: (isTwoWay && means === 'gives' ? -net : net) || 0 };
}

/** Only what the cards can work with: a module may have a slip in one of its answers, and the others still count. */
export const soundFlows = (all: readonly Flow[]) => all.filter((one) => FLOWS.includes(one?.is))
  .map((one): Flow => (one.watts === null || Number.isFinite(one.watts) ? one : { ...one, watts: null, why: 'missing' }));

/** The sensors of these readings, for whoever has to watch them. */
export const flowEntities = ({ flows = [] }: Other) => flows.flatMap(({ entity, other_way: other }) => (other ? [entity, other] : [entity]));
