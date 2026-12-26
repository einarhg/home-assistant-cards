// Robot vacuums, whatever their brand. The cards read and command a robot here.

import { ALERT_RED, AMBER, BLUE, GREEN, VIOLET } from '../../ui/colors.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';
import type { CardHost } from '../../ui/host.ts';
import type { Word } from '../../core/languages.ts';
import { say, sayList } from '../../core/say.ts';
import { areaText } from '../../core/units.ts';
import type { Units } from '../../core/units.ts';
import { floorOf } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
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
  mapChange(hass, vacuum)?.another ? {} : moduleOf(vacuum).zones(hass, vacuum, home.floors.length > 1 ? floorOf(home, vacuum)!.rooms : home.rooms);
/** Every room behind some of a robot's zones, in the order of the plan: it may know two rooms as one, and then it cleans both. */
export function roomsBehind(hass: Hass, home: Home, vacuum: Vacuum, zones: ReadonlySet<string>) {
  const zoneOf = roomZones(hass, home, vacuum);
  const drawn = home.floors.flatMap(({ rooms }): Room[] => rooms);
  return [...drawn, ...home.rooms.filter(({ id }) => !drawn.some((room) => room.id === id))].filter(({ id }) => zones.has(zoneOf[id] ?? ''));
}
/** What a button says that sends a robot to clean this room, by all that it cleans then. */
export function cleanRoomText(hass: Hass, home: Home, vacuum: Vacuum, zone: string) {
  const rooms = roomsBehind(hass, home, vacuum, new Set([zone]));
  return rooms.length > 1 ? say('Vacuum {rooms:lower}', { rooms: sayList(rooms.map(({ name }) => name)) }) : say('Vacuum this room');
}
/** A text about cleaning everywhere. A robot doesn't climb stairs: in a home with several floors it says which one. */
export const everywhereText = (home: Home, vacuum: Vacuum, text = say('Clean everywhere')) =>
  (home.floors.length > 1 ? `${text} · ${floorOf(home, vacuum)!.name}` : text);
/** What waits for a second tap when a robot is to clean everywhere. */
export const everywhereKey = ({ id }: Vacuum) => 'everywhere ' + id;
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
  if (minutes != null && minutes > 0) out.push(say('{n} min', { n: Math.max(1, Math.round(minutes)) }));
  return out;
}

/** The line under the status: this clean or the last one, or where the robot is. */
export function vacuumSummary(v: VacuumState, units: Pick<Units, 'area'>) {
  const bits = cleanedWords(v, units);
  if (v.cleaning && v.progress != null && v.progress > 0) bits.push(say('{n}% done', { n: Math.round(v.progress) }));
  const facts = bits.join(' · ');
  if (facts) return v.cleaning || v.paused ? facts : say('Last clean · {facts}', { facts });
  return v.docked && !v.cleaning ? say('On the dock') : v.cleaning ? say('Cleaning') : v.returning ? say('On its way to the dock') : v.text;
}

/** What moves the robot, and what the cards say until it answers. */
const PRESSED: Partial<Record<VacuumCommand['do'], Word>> = {
  start: 'Starting…', rooms: 'Starting…', resume: 'Resuming…', pause: 'Pausing…', home: 'Heading home…',
};

type Confirm = Pick<ConfirmTap, 'tap'>;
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

  /** Sends the robot home while it cleans, and lets it go on when it is paused. Else it starts, in the given zones or everywhere. */
  toggle(vacuum: Vacuum, zones: string[], confirm: Confirm) {
    const { cleaning, paused } = readVacuum(this.card.hass, vacuum);
    if (cleaning || paused) return this.run(vacuum, { do: cleaning ? 'home' : 'resume' });
    return zones.length ? this.run(vacuum, { do: 'rooms', zones }) : this.everywhere(vacuum, confirm);
  }

  /** Cleans everywhere. That is more than a tap by mistake should start, so on every card it takes two. False after the first. */
  everywhere(vacuum: Vacuum, confirm: Confirm): Promise<boolean> {
    if (readVacuum(this.card.hass, vacuum).offline) return Promise.resolve(false);
    if (confirm.tap(everywhereKey(vacuum))) return this.run(vacuum, { do: 'start' });
    this.card.redraw();
    return Promise.resolve(false);
  }

  /** Whether Home Assistant took the command. A robot without a connection is sent nowhere: it would go later, or never. */
  async run(vacuum: Vacuum, command: VacuumCommand) {
    const { card, pending } = this;
    if (command.do in PRESSED && readVacuum(card.hass, vacuum).offline) return false;
    if (command.do === 'rooms') {
      const change = mapChange(card.hass, vacuum);
      if (!command.zones.length || change?.another || change && command.zones.some((id) => !change.now.zones.includes(id))) return false;
    }
    const call = moduleOf(vacuum).call(card.hass, vacuum, command);
    if (!call) return false;
    const request = card.call(...call);
    const word = PRESSED[command.do];
    if (!word) return request;
    const text = say(word);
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
