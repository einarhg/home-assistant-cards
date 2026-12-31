// Snapshot of one HA update on one floor. Shared by the map, room sheet, header and side panel.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassRegistry, HassServices } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { applianceText } from '../../devices/appliance/index.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { readThermostat } from '../../devices/climate/thermostat.ts';
import type { Target } from '../../devices/climate/thermostat.ts';
import { readHeater } from '../../devices/heater/heater.ts';
import { lampState, lampTarget } from '../../devices/light/lamps.ts';
import { timedReadings } from '../../devices/other/index.ts';
import { filmPlayers, filmSetup } from '../../devices/player/film.ts';
import { playerSignature } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import type { ForecastHass } from '../../devices/weather.ts';
import { watched } from '../../features/device-list/watched.ts';
import { watchedLights } from '../../features/lights/model.ts';
import type { LightList } from '../../features/lights/model.ts';
import { devicesIn, devicesOf, floorOf } from '../../home/home.ts';
import type { Device, Floor, Home, Lamp, MapRoom } from '../../home/home.ts';
import { outsideReading, roomReadings } from '../../home/rooms.ts';
import { isDelayed } from './track.ts';

export interface MapHass extends PlayerHass, HassServices, HassWebSocket, ForecastHass, HassRegistry {
  locale?: { language?: string };
  config?: { latitude?: number; longitude?: number; time_zone?: string };
  user?: { is_admin?: boolean };
  /** Home Assistant's own kiosk mode, which hides its menu on purpose. */
  kioskMode?: boolean;
}

/** A lamp on the plan: lamp `li` of room `ri`, key "ri-li". */
export interface PlacedLamp { room: MapRoom; ri: number; lamp: Lamp; li: number; key: string }

export class PlanModel {
  readonly hass: MapHass | undefined;
  readonly home: Home;
  readonly floor: Floor;
  readonly portrait: boolean | null;
  /** The room whose sheet is open. */
  readonly room: MapRoom | undefined;

  constructor(hass: MapHass | undefined, home: Home, floor: Floor, portrait: boolean | null, room?: MapRoom) {
    this.hass = hass;
    this.home = home;
    this.floor = floor;
    this.portrait = portrait;
    this.room = room;
  }

  // Keep all attributes of the entities in this plan. A changed coordinate or
  // sun azimuth matters even if the state string hasn't changed.
  // `close`: devices are shown with all they say. Otherwise a heater is a badge, and only what it is doing counts: that is another thing a few
  // times a day, and its power another number every few seconds. The badge has that in its name, which the card keeps up by itself.
  signature(speakers: string[], close: boolean, list?: LightList) {
    const { hass, home, room } = this;
    const { saved, mode, script, lamps = [] } = home.films ?? {};
    const devices = home.devices.flatMap((device) => (close || device.kind !== 'heater' ? watched(device) : [device.entity]));
    const ids = new Set<string | undefined>([home.sun, home.weather, home.weatherWarnings, home.guestMode, ...filmPlayers(filmSetup(home)), saved, mode, script,
      ...lamps.flatMap(({ lights }) => lights), ...speakers,
      ...devices, ...home.actions.map(({ run }) => run), ...watchedLights(hass, home, room, list?.row)]);
    for (const r of home.rooms) for (const id of [r.temperature, r.humidity, r.climate, ...r.presence]) ids.add(id);
    return JSON.stringify([
      timedReadings(hass, devicesOf(home, 'other'), home),
      this.floor.id, room?.id, list?.row.id, this.portrait, outsideReading(hass, home),
      devicesOf(home, 'heater').map((heater) => {
        const { on, heating, hot, word, short, attention } = readHeater(hass, heater);
        const reported = close && heater.manual_reset && [Math.floor(Date.now() / 30000), stateObj(hass, heater.power)?.last_reported];
        return [on, heating, hot, word, short, attention, reported];
      }),
      devicesOf(home, 'appliance').map((appliance) => this.applianceText(appliance)),
      devicesOf(home, 'vacuum').map((vacuum) => isDelayed(hass, vacuum)),
      home.rooms.filter((r) => r.outdoor).map((r) => roomReadings(hass, r).temp),
      speakers.map((id) => playerSignature(hass, id)),
      Array.from(ids, (id) => {
        const s = id ? hass?.states?.[id] : undefined;
        return [id, s?.state, s?.attributes, s?.last_changed, s?.last_updated];
      }),
    ]);
  }

  /** The devices on this floor. */
  here() {
    return this.home.devices.filter((device) => floorOf(this.home, device) === this.floor);
  }

  /** The ones of a kind on this floor. */
  placed<K extends Device['kind']>(kind: K) {
    return devicesOf(this.home, kind).filter((device) => floorOf(this.home, device) === this.floor);
  }

  lamps(): PlacedLamp[] {
    return this.floor.rooms.flatMap((room, ri) => room.lamps.map((lamp, li) => ({ room, ri, lamp, li, key: `${ri}-${li}` })));
  }

  lampByKey(key?: string | null) {
    return this.lamps().find((x) => x.key === key);
  }

  lampState(lamp: Pick<Lamp, 'lights' | 'colours'>) {
    return lampState(this.hass, lamp);
  }

  lampTarget(lamp: Pick<Lamp, 'lights'>) {
    return lampTarget(this.hass, lamp);
  }

  /** A room's temperature and humidity: from its sensors, else from its thermostat (null when none). */
  readings(room: MapRoom) {
    return roomReadings(this.hass, room);
  }

  /** `pending`: a target just set here. */
  thermostat(room: MapRoom, pending?: Target | null) {
    return readThermostat(this.hass, room.climate, this.home, pending);
  }

  /** Any of its sensors notices somebody. */
  isOccupied(room: MapRoom) {
    return room.presence.some((id) => stateOf(this.hass, id) === 'on');
  }

  /** An appliance in a few words. `named`: not on its room's label, or where its name is beside them. */
  applianceText(appliance: Appliance, named = true) { return applianceText(this.hass, appliance, named); }

  appliances(room: MapRoom) {
    return devicesIn(this.home, room.id, 'appliance');
  }

  /** A room with appliances and nothing else to use: a tap opens them at once. A detector or a door only says how it is. */
  isLaundry(room: MapRoom) {
    const lit = room.lamps.length || room.light || room.moreLights.length;
    return !lit && !room.climate && this.appliances(room).length > 0
      && !(['camera', 'lock', 'cover', 'heater', 'other', 'player'] as const).some((kind) => devicesIn(this.home, room.id, kind).length);
  }

  /** Whether a device on the plan also shows elsewhere on Home: a robot in the side panel, any other where a tap on its room leads. */
  isElsewhere(device: Device) {
    const { kind } = device;
    const room = this.floor.rooms.find(({ id }) => id === device.room?.id);
    return kind === 'vacuum' || !!room && (kind === 'appliance' || !this.isLaundry(room));
  }

  /** Plan x, y as it lies on the screen (turned in portrait), from the corner of the plan box. */
  placeOnScreen(x: number, y: number): [number, number] {
    const { view } = this.floor;
    return this.portrait ? [y - view.y, view.x + view.w - x] : [x - view.x, y - view.y];
  }

  /** The same as [left, top] in % of the plan box. */
  planPercent(x: number, y: number): [number, number] {
    const { view } = this.floor;
    const [left, top] = this.placeOnScreen(x, y);
    const [width, height] = this.portrait ? [view.h, view.w] : [view.w, view.h];
    return [100 * (left / width), 100 * (top / height)];
  }

  planStyle(x: number, y: number) {
    const p = this.planPercent(x, y);
    return `left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%`;
  }
}
