// Robot vacuums, whatever their brand. The cards read and command a robot here.

import { ALERT_RED, AMBER, BLUE, GREEN, VIOLET } from '../../ui/colors.ts';
import type { CardHost } from '../../ui/host.ts';
import { areaText } from '../../core/units.ts';
import type { Units } from '../../core/units.ts';
import { floorOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { moduleFinder } from '../registry.ts';
import { general } from './general.ts';
import type { Hass, Vacuum, VacuumCommand, VacuumModule, VacuumState } from './types.ts';
import { xiaomiMiot } from './xiaomi-miot.ts';

export type { Place, Vacuum, VacuumCommand, VacuumState } from './types.ts';

/** The project's modules. A new brand is a file and a line here. */
export const vacuumModules: readonly VacuumModule[] = [xiaomiMiot, general];
const find = moduleFinder('vacuum', vacuumModules, general);
/** Its module: what the robot offers beyond readVacuum(). */
export const moduleOf = (vacuum: Vacuum) => find(vacuum.module);

export const readVacuum = (hass: Hass, vacuum: Vacuum) => moduleOf(vacuum).read(hass, vacuum);
/** The rooms a robot can clean on their own, each with its zone. A robot doesn't climb stairs: only those on its floor. */
export const roomZones = (hass: Hass, home: Home, vacuum: Vacuum) =>
  moduleOf(vacuum).zones(hass, vacuum, home.floors.length > 1 ? floorOf(home, vacuum)!.rooms : home.rooms);
/** The robot's own map as it is now, when it says. */
export const mapNow = (hass: Hass, vacuum: Vacuum) => moduleOf(vacuum).layout(hass, vacuum);
/** How that map no longer fits the settings: `gone` are rooms whose zone it doesn't have, `another` that it was made anew. */
export function mapChange(hass: Hass, vacuum: Vacuum) {
  const now = mapNow(hass, vacuum);
  if (!now) return undefined;
  const { rooms = {}, map_id: madeFor } = vacuum;
  const gone = Object.keys(rooms).filter((room) => !now.zones.includes(String(rooms[room])));
  const another = !!madeFor && !!now.id && madeFor !== now.id;
  return gone.length || another ? { now, gone, another } : undefined;
}
export const canDo = (hass: Hass, vacuum: Vacuum, command: VacuumCommand) => !!moduleOf(vacuum).call(hass, vacuum, command);

/** Cleaning, paused or on its way home: no new job can start. */
export const isBusy = (v: VacuumState) => v.cleaning || v.paused || v.returning;

export const vacuumColour = (v: VacuumState) =>
  v.cleaning ? BLUE : v.paused ? AMBER : v.returning ? VIOLET : v.error ? ALERT_RED : GREEN;

/** This clean's (or the last one's) area and time as words, without the ones not reported. */
export function cleanedWords({ squareMetres, minutes }: Pick<VacuumState, 'squareMetres' | 'minutes'>, units: Pick<Units, 'area'>) {
  const out: string[] = [];
  if (squareMetres != null && squareMetres > 0) out.push(areaText(squareMetres, units));
  if (minutes != null && minutes > 0) out.push(Math.max(1, Math.round(minutes)) + ' min');
  return out;
}

/** The line under the status: this clean or the last one, or where the robot is. */
export function vacuumSummary(v: VacuumState, units: Pick<Units, 'area'>) {
  const bits = cleanedWords(v, units);
  if (v.cleaning && v.progress != null && v.progress > 0) bits.push(Math.round(v.progress) + '% done');
  if (bits.length) return (v.cleaning || v.paused ? '' : 'Last clean · ') + bits.join(' · ');
  return v.docked && !v.cleaning ? 'On the dock' : v.cleaning ? 'Cleaning' : v.returning ? 'On its way to the dock' : v.text;
}

const PRESSED: Partial<Record<VacuumCommand['do'], string>> = {
  start: 'Starting…', rooms: 'Starting…', job: 'Starting…', resume: 'Resuming…', pause: 'Pausing…', home: 'Heading home…',
};

type VacuumHost = Pick<CardHost, 'hass' | 'isConnected' | 'redraw' | 'call'>;

/** Commands from a card, with a short text while the robot responds. */
export class VacuumControl {
  private pending = new Map<string, { text: string; timer: ReturnType<typeof setTimeout> }>();
  private card: VacuumHost;

  constructor(card: VacuumHost) {
    this.card = card;
  }

  /** What was just pressed for this robot, for a few seconds. */
  busy(vacuum: Vacuum) {
    return this.pending.get(vacuum.id)?.text ?? '';
  }

  /** Sends the robot home while it cleans; else starts it, in the given zones or everywhere. */
  toggle(vacuum: Vacuum, zones: string[] = []) {
    if (readVacuum(this.card.hass, vacuum).cleaning) return this.run(vacuum, { do: 'home' });
    return this.run(vacuum, zones.length ? { do: 'rooms', zones } : { do: 'start' });
  }

  async run(vacuum: Vacuum, command: VacuumCommand) {
    const { card, pending } = this;
    const call = moduleOf(vacuum).call(card.hass, vacuum, command);
    if (!call) return false;
    const request = card.call(...call);
    const text = PRESSED[command.do];
    if (!text) return request;
    clearTimeout(pending.get(vacuum.id)?.timer);
    const forget = () => {
      if (pending.get(vacuum.id) !== item) return;
      clearTimeout(item.timer);
      pending.delete(vacuum.id);
      if (card.isConnected) card.redraw();
    };
    const item = { text, timer: setTimeout(forget, 6000) };
    pending.set(vacuum.id, item);
    card.redraw();
    const accepted = await request;
    if (!accepted) forget();
    return accepted;
  }
}
