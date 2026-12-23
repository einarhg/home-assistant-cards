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
export function warnings(hass: HassStates | undefined, home: Home, now = Date.now()): Warning[] {
  const smoke = devicesOf(home, 'smoke'), doors = devicesOf(home, 'door'), vacuums = devicesOf(home, 'vacuum');
  const on = ({ entity }: { entity: string }) => stateOf(hass, entity) === 'on';
  const offline = ({ entity }: { entity: string }) => !['on', 'off'].includes(stateOf(hass, entity));
  const place = (room?: Room) => (smoke.length > 1 && room ? ` · ${room.name}` : '');
  const { outside } = home;
  const found: (Warning | false | '' | undefined)[] = [
    ...smoke.filter(on).map(({ entity, room }): Warning => ({ level: 3, text: 'Smoke detected' + place(room), entity })),
    ...doors.filter(on).map(({ entity, name }): Warning => ({ level: 2, text: `${name} open`, entity })),
    ...smoke.filter(offline).map(({ entity, room }): Warning => ({ level: 2, text: 'Smoke detector offline' + place(room), entity })),
    ...doors.filter(offline)
      .map(({ entity, name }): Warning => ({ level: 2, text: `${doors.length > 1 ? name : 'Door'} sensor offline`, entity })),
    outside?.temperature && outsideReading(hass, home).fallback
      && { level: 2, text: `${outside.name} temperature not reporting`, entity: outside.temperature },
    ...home.rooms.map((room) => climateWarning(hass, room, now)),
    ...vacuums.filter((vacuum) => readVacuum(hass, vacuum).error)
      .map(({ entity, name }): Warning => ({ level: 2, text: `${vacuums.length > 1 ? name : 'Vacuum'} needs help`, entity })),
    ...devicesOf(home, 'appliance').filter((appliance) => isWaiting(hass, appliance))
      .map((appliance): Warning => ({ level: 1, text: wordsOf(appliance).waiting, appliance: appliance.id })),
  ];
  return found.filter((warning) => !!warning).sort((a, b) => b.level - a.level);
}
