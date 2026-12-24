// Things in the home that need a look.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { isWaiting, wordsOf } from '../../devices/appliance/index.ts';
import { climateProblem } from '../../devices/climate/problems.ts';
import { detectorsOf } from '../../devices/detector.ts';
import { troubleOf } from '../../devices/other/index.ts';
import { mapChange, readVacuum } from '../../devices/vacuum/index.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';

export interface Warning {
  /** 3 is danger, 1 a reminder. */
  level: 1 | 2 | 3;
  text: string;
  /** Of a danger. */
  icon?: string;
  /** What a tap opens: an entity's details, a room, an appliance, or the page of the settings, which says more. */
  entity?: string;
  room?: string;
  appliance?: string;
  settings?: true;
  /** A door is open, so what it is like outside matters. */
  open?: true;
}

function climateWarning(hass: HassStates | undefined, room: Room, now: number): Warning | undefined {
  const problem = climateProblem(stateObj(hass, room.climate), now);
  if (!problem) return undefined;
  // Say which device is quiet: a room without its own sensor reads the temperature from the radiator.
  const named = { room: room.name }, silent = { ...named, n: problem.hours ?? 0 };
  const text = {
    'radiator-offline': say('{room} radiator offline', named), 'thermostat-offline': say('{room} thermostat offline', named),
    safety: say('{room} heating in safety mode', named),
    silent: say(room.temperature ? '{room} temperature sensor not responding for {n} h' : '{room} radiator not responding for {n} h', silent),
  }[problem.kind];
  return { level: 2, text, room: room.id };
}

/** Worst first. */
export function warnings(hass: HassStates | undefined, home: Home, now = Date.now()): Warning[] {
  const detectors = detectorsOf(hass, home), doors = devicesOf(home, 'door'), vacuums = devicesOf(home, 'vacuum');
  const on = ({ entity }: { entity: string }) => stateOf(hass, entity) === 'on';
  const offline = ({ entity }: { entity: string }) => !['on', 'off'].includes(stateOf(hass, entity));
  const { outside } = home;
  const robotName = ({ name }: { name: string }) => (vacuums.length > 1 ? name : say('Vacuum'));
  const found: (Warning | false | '' | undefined)[] = [
    ...detectors.filter(({ says }) => says === 'danger').map(({ detector: { entity }, text, icon }): Warning => ({ level: 3, text, entity, icon })),
    // A door between rooms may stay open.
    ...doors.filter((door) => on(door) && !door.inside)
      .map(({ entity, name }): Warning => ({ level: 2, text: say('{name} open', { name }), entity, open: true })),
    ...detectors.filter(({ says }) => says === 'offline').map(({ detector: { entity }, text }): Warning => ({ level: 2, text, entity })),
    ...doors.filter(offline)
      .map(({ entity, name }): Warning => ({ level: 2, text: say('{name} sensor offline', { name: doors.length > 1 ? name : say('Door') }), entity })),
    outside?.temperature && outsideReading(hass, home).fallback
      && { level: 2, text: say('{room} temperature not reporting', { room: outside.name }), entity: outside.temperature },
    ...home.rooms.map((room) => climateWarning(hass, room, now)),
    ...vacuums.filter((vacuum) => readVacuum(hass, vacuum).error)
      .map((vacuum): Warning => ({ level: 2, text: say('{name} needs help', { name: robotName(vacuum) }), entity: vacuum.entity })),
    ...devicesOf(home, 'other').map((device): Warning | undefined => {
      const trouble = troubleOf(hass, device);
      return trouble && { level: trouble.level, text: trouble.text, entity: device.entity };
    }),
    // It cleans, but maybe another room than the one that was tapped.
    ...vacuums.filter((vacuum) => mapChange(hass, vacuum))
      .map((vacuum): Warning => ({ level: 1, text: say('{name}’s map has changed', { name: robotName(vacuum) }), settings: true })),
    ...devicesOf(home, 'appliance').filter((appliance) => isWaiting(hass, appliance))
      .map((appliance): Warning => ({ level: 1, text: wordsOf(appliance).waiting, appliance: appliance.id })),
  ];
  return found.filter((warning) => !!warning).sort((a, b) => b.level - a.level);
}
