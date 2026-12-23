// Things in the home that need a look.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { isWaiting, wordsOf } from '../../devices/appliance/index.ts';
import { climateProblem } from '../../devices/climate/problems.ts';
import { readVacuum } from '../../devices/vacuum/index.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';

export interface Warning {
  /** 3 is the worst, 1 a reminder. */
  level: 1 | 2 | 3;
  text: string;
  /** What a tap opens: an entity's details, a room, or an appliance. */
  entity?: string;
  room?: string;
  appliance?: string;
}

function climateWarning(hass: HassStates | undefined, room: Room, now: number): Warning | undefined {
  const problem = climateProblem(stateObj(hass, room.climate), now);
  if (!problem) return undefined;
  // Say which device is quiet: a room without its own sensor reads the temperature from the radiator.
  const text = {
    'radiator-offline': 'radiator offline', 'thermostat-offline': 'thermostat offline', safety: 'heating in safety mode',
    silent: `${room.temperature ? 'temperature sensor' : 'radiator'} not responding for ${problem.hours} h`,
  }[problem.kind];
  return { level: 2, text: `${room.name} ${text}`, room: room.id };
}

/** Worst first. */
export function warnings(hass: HassStates | undefined, home: Home, now = Date.now()) {
  const out: Warning[] = [];
  const known = (entity: string) => ['on', 'off'].includes(stateOf(hass, entity));
  const smoke = devicesOf(home, 'smoke');
  const doors = devicesOf(home, 'door');
  const place = (room?: Room) => (smoke.length > 1 && room ? ` · ${room.name}` : '');
  for (const { entity, room } of smoke) if (stateOf(hass, entity) === 'on') out.push({ level: 3, text: 'Smoke detected' + place(room), entity });
  for (const { entity, name } of doors) if (stateOf(hass, entity) === 'on') out.push({ level: 2, text: `${name} open`, entity });
  for (const { entity, room } of smoke) if (!known(entity)) out.push({ level: 2, text: 'Smoke detector offline' + place(room), entity });
  for (const { entity, name } of doors) if (!known(entity)) out.push({ level: 2, text: doors.length > 1 ? `${name} sensor offline` : 'Door sensor offline', entity });
  const { outside } = home;
  if (outside?.temperature && outsideReading(hass, home).fallback) out.push({ level: 2, text: `${outside.name} temperature not reporting`, entity: outside.temperature });
  for (const room of home.rooms) {
    const warning = climateWarning(hass, room, now);
    if (warning) out.push(warning);
  }
  const vacuums = devicesOf(home, 'vacuum');
  for (const vacuum of vacuums) if (readVacuum(hass, vacuum).error) out.push({ level: 2, text: `${vacuums.length > 1 ? vacuum.name : 'Vacuum'} needs help`, entity: vacuum.entity });
  for (const appliance of devicesOf(home, 'appliance')) if (isWaiting(hass, appliance)) out.push({ level: 1, text: wordsOf(appliance).waiting, appliance: appliance.id });
  return out.sort((a, b) => b.level - a.level);
}
