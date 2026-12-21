// Snapshot of one HA update. Shared by the map, room sheet, header and side panel.
import { attrOf, isMissing, stateOf } from '../../shared/ha.ts';
import type { HassServices } from '../../shared/ha.ts';
import type { HassWebSocket } from '../../shared/history.ts';
import type { PlayerHass } from '../../shared/music/model.ts';
import type { ForecastHass } from '../../shared/weather.ts';
import { roomReadings } from '../../shared/house.ts';
import { findLightGroup } from '../../shared/lights.ts';
import { playerSignature } from '../../shared/music/model.ts';
import { outsideReading } from '../../shared/outside.ts';
import { MOP_PHASE } from '../../shared/vacuum.ts';
import { WASHER, readWasher, secondsLeft, timeLeft } from '../../shared/washer.ts';
import { DOWNSTAIRS, HOT_TUB_POWER, VACUUM_ROOM } from './config.ts';
import type { MapConfig, MapFixture, MapRoom } from './config.ts';
import { fixtureState } from './light.ts';
import { VIEW } from './geometry.ts';
import { positionDelayed } from './vacuum.ts';

export interface MapHass extends PlayerHass, HassServices, HassWebSocket, ForecastHass {
  locale?: { language?: string };
  config?: { latitude?: number; longitude?: number };
}

export interface RoomFixture {
  r: MapRoom;
  ri: number;
  f: MapFixture;
  fi: number;
  key: string;
}

export class PlanModel {
  hass: MapHass | undefined;
  config: MapConfig;
  portrait: boolean | null;
  room: number | null;

  constructor(hass: MapHass | undefined, config: MapConfig, portrait: boolean | null, room: number | null) {
    this.hass = hass;
    this.config = config;
    this.portrait = portrait;
    this.room = room;
  }

  // Keep all attributes of the entities in this plan. A changed coordinate or
  // sun azimuth matters even if the state string hasn't changed.
  signature(speakers: string[]) {
    const { config: c, hass, room } = this;
    const ids = new Set([MOP_PHASE, VACUUM_ROOM, c.downstairs || DOWNSTAIRS, c.hot_tub_power || HOT_TUB_POWER, ...speakers]);
    if (c.movie?.plex) {
      ids.add(c.movie.plex);
      if (c.movie.tv) ids.add(c.movie.tv);
      ids.add(c.movie.snapshot);
    }
    for (const value of Object.values(c)) {
      for (const id of Array.isArray(value) ? value : [value]) {
        if (typeof id === 'string' && /^[a-z_]+\./.test(id)) ids.add(id);
      }
    }
    for (const r of c.rooms) {
      for (const id of [r.temp, r.humidity, r.climate, ...(r.presence || [])]) if (id) ids.add(id);
      for (const f of r.fixtures || []) for (const id of f.ids) ids.add(id);
    }
    const prefix = room == null ? undefined : c.rooms[room]?.scenes;
    if (prefix) for (const id of Object.keys(hass?.states ?? {})) if (id.startsWith(`scene.${prefix}_`)) ids.add(id);
    return JSON.stringify([
      room, this.portrait, outsideReading(hass, c), this.washerText(), positionDelayed(hass, c),
      c.rooms.filter((r) => r.outdoor).map((r) => this.roomTemp(r)),
      speakers.map((id) => playerSignature(hass, id)),
      Array.from(ids, (id) => {
        const s = id ? hass?.states?.[id] : undefined;
        return [id, s?.state, s?.attributes, s?.last_changed, s?.last_updated];
      }),
    ]);
  }

  /** Every light fixture: room r (index ri), fixture f (index fi), key "ri-fi". */
  fixtures() {
    const all: RoomFixture[] = [];
    this.config.rooms.forEach((r, ri) => (r.fixtures || []).forEach((f, fi) => all.push({ r, ri, f, fi, key: `${ri}-${fi}` })));
    return all;
  }

  fixtureByKey(key?: string | null) {
    return this.fixtures().find((x) => x.key === key);
  }

  fixtureState(fixture: MapFixture) {
    return fixtureState(this.hass, fixture);
  }

  /** What to switch for a fixture: its light, or the light group with exactly its lights, else all its lights. */
  lightTarget(fixture: Pick<MapFixture, 'ids'>) {
    if (fixture.ids.length === 1) return fixture.ids;
    const group = findLightGroup(this.hass, fixture.ids);
    return group ? [group] : fixture.ids;
  }

  /** A room's temperature t and humidity hu: from its sensors, else from its thermostat (null when none). */
  roomTemp(room: MapRoom) {
    const { temp, humidity } = roomReadings(this.hass, room);
    return { t: temp, hu: humidity };
  }

  heating(room: MapRoom) {
    return !!room.climate && attrOf(this.hass, room.climate, 'hvac_action') === 'heating';
  }

  /** A positive reading is enough for presence. Only unanimous off readings mean clear. */
  occupancy(room: MapRoom) {
    if (!room.presence?.length) return null;
    const states = room.presence.map((id) => stateOf(this.hass, id));
    if (states.includes('on')) return 'occupied';
    return states.every((s) => s === 'off') ? 'clear' : 'unknown';
  }

  /** The washer: { w (readWasher), running (a program on: running, paused or waiting) }. */
  washerState() {
    const w = readWasher(this.hass, { ...WASHER, op: this.config.washer });
    return { w, running: w.run || w.pause || w.waiting };
  }

  /** The washer in a few words, for the laundry room chip and sheet. */
  washerText() {
    const h = this.hass;
    const { w, running } = this.washerState();
    if (!running && stateOf(h, this.config.laundry) === 'on') return 'Empty washer';
    if (running) {
      const left = timeLeft(secondsLeft(h, this.config.washer_left));
      return left ? `${left} left` : 'Running';
    }
    if (isMissing(stateOf(h, this.config.washer))) return 'Washer offline';
    if (w.finished) return 'Done';
    return `Washer ${w.status.toLowerCase()}`;
  }

  /** Plan x, y as [left, top] in % of the plan box (turned in portrait). */
  planPercent(x: number, y: number): [number, number] {
    const fx = (x - VIEW.x) / VIEW.w;
    const fy = (y - VIEW.y) / VIEW.h;
    return this.portrait ? [100 * fy, 100 * (1 - fx)] : [100 * fx, 100 * fy];
  }

  planStyle(x: number, y: number) {
    const p = this.planPercent(x, y);
    return `left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%`;
  }
}
