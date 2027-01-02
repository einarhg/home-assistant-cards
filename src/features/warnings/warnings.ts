// Things in the home that need a look.

import { isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { dateText, HOUR, timeText } from '../../core/time.ts';
import { readCamera } from '../../devices/camera.ts';
import { isWaiting, wordsOf } from '../../devices/appliance/index.ts';
import { climateProblem } from '../../devices/climate/problems.ts';
import { detectorsOf } from '../../devices/detector.ts';
import { readHeater } from '../../devices/heater/heater.ts';
import { alarmRests, isAlarmPanel, isContact, isSiren, moduleOf, readOther, troubleOf } from '../../devices/other/index.ts';
import type { Other } from '../../devices/other/index.ts';
import { mapChange, readVacuum } from '../../devices/vacuum/index.ts';
import { weatherAlerts } from '../../devices/weather-alerts.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';

export interface Warning {
  /** 3 is danger, 1 a reminder. */
  level: 1 | 2 | 3;
  text: string;
  /** The rest there is to say, where there is room for it. */
  about?: string;
  /** Of a danger, or the weather. */
  icon?: string;
  /** What a tap opens: an entity's details, a room, an appliance, or the page of the settings, which says more. */
  entity?: string;
  room?: string;
  appliance?: string;
  settings?: true;
  /** A door is open, so what it is like outside matters. */
  open?: true;
  /** Nobody knows how it is: a device or a sensor doesn't answer. That is no hazard, and it isn't fine either. */
  silent?: true;
}

export interface WarningGroup { title: string; items: Warning[] }
/**
 * The warnings by how urgent they are: danger, what needs somebody, what doesn't answer, and reminders. The order stays that of the warnings, so the
 * first one is the same as in a headline. Each is in one group, and a group without any isn't there.
 */
export function byUrgency(all: readonly Warning[]): WarningGroup[] {
  const groups = new Map<string, Warning[]>();
  for (const one of all) {
    const title = one.level === 3 ? say('Danger') : one.silent ? say('Not answering') : say(one.level === 2 ? 'Needs attention' : 'Reminders');
    groups.set(title, [...(groups.get(title) ?? []), one]);
  }
  return [...groups].map(([title, items]) => ({ title, items }));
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
  return { level: 2, text, room: room.id, ...(problem.kind !== 'safety' && { silent: true }) };
}

/** What the weather service warns of. None is a danger of level 3: that covers the map until it is over, and a storm may last all day. */
function weatherWarnings(hass: HassStates | undefined, home: Home, now: number) {
  const { weatherWarnings: entity } = home;
  // Within a day the time says enough. Later it needs its day.
  const at = (time: number) => `${time > now + 24 * HOUR ? `${dateText(time, home, { weekday: 'short' })} ` : ''}${timeText(time, home)}`;
  return weatherAlerts(hass, entity, now).map(({ colour, what, about, from, until }): Warning => {
    const warning = { yellow: say('Yellow warning'), orange: say('Orange warning'), red: say('Red warning') }[colour];
    // What is coming is first: a narrow screen may have no room for the rest. Some services say the colour themselves.
    const said = new RegExp(`\\b${colour}\\b.*\\bwarning\\b`, 'i').test(what);
    const text = said ? (from ? say('{what} · from {time}', { what, time: at(from) }) : until ? say('{what} · until {time}', { what, time: at(until) }) : what)
      : from ? say('{what} · {warning:lower} from {time}', { what, warning, time: at(from) })
        : until ? say('{what} · {warning:lower} until {time}', { what, warning, time: at(until) }) : say('{what} · {warning:lower}', { what, warning });
    return { level: colour === 'yellow' ? 1 : 2, text, ...(about && { about }), icon: 'mdi:weather-cloudy-alert', entity: entity! };
  });
}

function otherWarning(hass: HassStates | undefined, device: Other): Warning | undefined {
  const trouble = troubleOf(hass, device);
  return trouble && { level: trouble.level, text: trouble.text, entity: device.entity, ...(trouble.level === 3 && { icon: trouble.icon }),
    ...(readOther(hass, device).offline && { silent: true }) };
}

/** A door, a window, a garage door or a gate, from the state of its sensor or its motor. */
export const openingState = (state: string) => (['on', 'open'].includes(state) ? 'open' : ['off', 'closed'].includes(state) ? 'closed'
  : ['opening', 'closing'].includes(state) ? 'moving' : 'offline');

/** Whether a device that guards the home answers and rests. One on Security that says nothing may be a window that stands open. */
export function rests(hass: HassStates | undefined, device: Other) {
  const { entity, module, tab } = device, state = stateOf(hass, entity), said = readOther(hass, device);
  if (tab === 'security') {
    if (said.offline) return false;
    // The home's own module knows best what it means.
    if (module) return moduleOf(device).id === module && ['', 'good'].includes(said.tone);
    // A window on Security is one that has to be closed. One that only shows in its room may stand open.
    if (isContact(hass, entity)) return openingState(state) === 'closed';
  }
  return isAlarmPanel(entity) ? alarmRests(state) : isSiren(entity) ? state !== 'on' : !entity.startsWith('cover.') || openingState(state) === 'closed';
}

/**
 * Whether everything that guards the home answers, and is locked or closed. Not being so is no warning: a door may be unlocked all day. But
 * nobody may be told that all is quiet.
 */
export const isCalm = (hass: HassStates | undefined, home: Home) => devicesOf(home, 'lock').every(({ entity }) => stateOf(hass, entity) === 'locked')
  && devicesOf(home, 'camera').every(device => readCamera(hass, device).quiet)
  // A curtain may be open. A cover on Security is a garage door or a gate.
  && devicesOf(home, 'cover').every(({ entity, tab }) => tab !== 'security' || openingState(stateOf(hass, entity)) === 'closed')
  && devicesOf(home, 'other').every((device) => rests(hass, device));

/** Something is wrong, or may be soon: more than a reminder. */
export const needsLook = (hass: HassStates | undefined, home: Home) => warnings(hass, home).some(({ level }) => level > 1);

/** Worst first. */
export function warnings(hass: HassStates | undefined, home: Home, now = Date.now()): Warning[] {
  const detectors = detectorsOf(hass, home), doors = devicesOf(home, 'door'), vacuums = devicesOf(home, 'vacuum');
  const on = ({ entity }: { entity: string }) => stateOf(hass, entity) === 'on';
  const offline = ({ entity }: { entity: string }) => !['on', 'off'].includes(stateOf(hass, entity));
  const others = devicesOf(home, 'other'), locks = devicesOf(home, 'lock'), sounds = ({ entity }: Other) => isAlarmPanel(entity) || isSiren(entity);
  const { outside } = home;
  const robotName = ({ name }: { name: string }) => (vacuums.length > 1 ? name : say('Vacuum'));
  const found: (Warning | false | '' | undefined)[] = [
    ...detectors.filter(({ says }) => says === 'danger').map(({ detector: { entity }, text, icon }): Warning => ({ level: 3, text, entity, icon })),
    // An alarm that waits for its code goes off in a moment: before an open door. So does a siren that sounds.
    ...others.filter(sounds).map((device) => otherWarning(hass, device)),
    ...locks.filter(({ entity }) => stateOf(hass, entity) === 'jammed')
      .map(({ name, entity }): Warning => ({ level: 2, text: say('{name} jammed', { name }), entity })),
    // A door between rooms may stay open.
    ...doors.filter((door) => on(door) && !door.inside)
      .map(({ entity, name }): Warning => ({ level: 2, text: say('{name} open', { name }), entity, open: true })),
    ...weatherWarnings(hass, home, now),
    ...detectors.filter(({ says }) => says === 'offline').map(({ detector: { entity }, text }): Warning => ({ level: 2, text, entity, silent: true })),
    ...locks.filter(({ entity }) => isMissing(stateOf(hass, entity)))
      .map(({ name, entity }): Warning => ({ level: 2, text: say('{name} offline', { name }), entity, silent: true })),
    ...doors.filter(offline)
      .map(({ entity, name }): Warning =>
        ({ level: 2, text: say('{name} sensor offline', { name: doors.length > 1 ? name : say('Door') }), entity, silent: true })),
    outside?.temperature && outsideReading(hass, home).fallback
      && { level: 2, text: say('{room} temperature not reporting', { room: outside.name }), entity: outside.temperature, silent: true },
    ...home.rooms.map((room) => climateWarning(hass, room, now)),
    ...vacuums.filter((vacuum) => readVacuum(hass, vacuum).error)
      .map((vacuum): Warning => ({ level: 2, text: say('{name} needs help', { name: robotName(vacuum) }), entity: vacuum.entity })),
    ...devicesOf(home, 'heater').map((heater): Warning | undefined => {
      if (!heater.manual_reset) return;
      const status = readHeater(hass, heater, now);
      return status.attention ? { level: 1, text: status.word!, about: status.hint, ...(heater.room && { room: heater.room.id }) } : undefined;
    }),
    ...others.filter((device) => !sounds(device)).map((device) => otherWarning(hass, device)),
    // It cleans, but maybe another room than the one that was tapped.
    ...vacuums.filter((vacuum) => mapChange(hass, vacuum))
      .map((vacuum): Warning => ({ level: 1, text: say('{name}’s map has changed', { name: robotName(vacuum) }), settings: true })),
    ...devicesOf(home, 'appliance').filter((appliance) => isWaiting(hass, appliance))
      .map((appliance): Warning => ({ level: 1, text: wordsOf(appliance).waiting, appliance: appliance.id })),
  ];
  // Two devices in the settings may be the same thing: it is told, and counted, once.
  const told = new Set<string>();
  return found.filter((warning) => !!warning).filter(({ entity, room, text }) => {
    const key = [entity, room, text].join();
    return !told.has(key) && told.add(key);
  }).sort((a, b) => b.level - a.level);
}
