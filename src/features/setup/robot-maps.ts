// Whether the settings still fit the map a robot has now. Its app can make another map, split rooms or join them, and nothing in
// Home Assistant tells: the robot would clean another room than the one that was tapped.

import { mapChange, mapNow } from '../../devices/vacuum/index.ts';
import type { Vacuum } from '../../devices/vacuum/index.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';

export interface RobotMaps {
  /** What no longer fits, and what to do. */
  changed: string[];
  /** The robots that this is about, by their entity. */
  moved: string[];
  /** Rooms on a robot's map that the settings don't have. */
  spare: string[];
  /** What to set, to be warned of another map. */
  unmarked: string[];
}

const setting = (id: string) => `"map_id": "${id}"`;

function changeLines(hass: HassStates, home: Home, vacuum: Vacuum) {
  const change = mapChange(hass, vacuum);
  if (!change) return [];
  const { now, gone, another } = change, { name } = vacuum;
  const rooms = gone.map((id) => `${home.rooms.find((room) => room.id === id)?.name ?? id} (${vacuum.rooms?.[id]})`);
  const again = vacuum.map ? '{name}: it has made another map. Match its rooms and its place on the plan again, then set {setting}'
    : '{name}: it has made another map. Match its rooms again, then set {setting}';
  return [
    ...(rooms.length ? [say('{name}: its map has no {rooms}. It has {others}', { name, rooms: rooms.join(', '), others: now.zones.join(', ') })] : []),
    ...(another ? [say(again, { name, setting: setting(now.id!) })] : []),
  ];
}

export function robotMaps(hass: HassStates, home: Home): RobotMaps {
  const robots = devicesOf(home, 'vacuum').flatMap((vacuum) => {
    const now = mapNow(hass, vacuum);
    return now && (vacuum.rooms || vacuum.map) ? [{ vacuum, now, known: Object.values(vacuum.rooms ?? {}).map(String) }] : [];
  });
  return {
    moved: robots.filter(({ vacuum }) => changeLines(hass, home, vacuum).length).map(({ vacuum }) => vacuum.entity),
    changed: robots.flatMap(({ vacuum }) => changeLines(hass, home, vacuum)),
    spare: robots.flatMap(({ vacuum, now, known }) => {
      const others = now.zones.filter((zone) => !known.includes(zone));
      return known.length && others.length ? [`${vacuum.name}: ${others.join(', ')}`] : [];
    }),
    unmarked: robots.flatMap(({ vacuum, now }) => (now.id && !vacuum.map_id ? [`${vacuum.name}: ${setting(now.id)}`] : [])),
  };
}
