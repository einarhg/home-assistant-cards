// Any robot vacuum, through Home Assistant's own states and actions: start, pause, return, find, suction, and rooms
// when the robot can clean Home Assistant's areas (they are matched in the robot's entity settings there).

import { attrOf, isMissing, numberOf, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { humanize } from '../../core/text.ts';
import { hasDomain } from '../facts.ts';
import type { Hass, Vacuum, VacuumModule } from './types.ts';

/** VacuumEntityFeature in Home Assistant. */
const CAN = { pause: 4, home: 16, fanSpeed: 32, locate: 512, start: 8192, areas: 16384 } as const;
const can = (hass: Hass, { entity }: Vacuum, what: keyof typeof CAN) => !!(Number(attrOf(hass, entity, 'supported_features')) & CAN[what]);
const speeds = (hass: Hass, { entity }: Vacuum) => {
  const list = attrOf(hass, entity, 'fan_speed_list');
  return Array.isArray(list) ? list.map(String) : [];
};

export const general: VacuumModule = {
  kind: 'vacuum',
  id: 'general',
  name: 'Any robot vacuum',
  roles: {
    battery: { domain: 'sensor', ends: /battery(?:_level)?$/, deviceClass: 'battery', about: 'Battery in percent' },
  },
  fits: (device) => (hasDomain(device, 'vacuum') ? 1 : 0),

  read(hass, vacuum) {
    const state = stateOf(hass, vacuum.entity);
    const battery = numberOf(hass, vacuum.entities?.battery) ?? (Number(attrOf(hass, vacuum.entity, 'battery_level')) || null);
    return {
      cleaning: state === 'cleaning', paused: state === 'paused', returning: state === 'returning', docked: state === 'docked',
      error: state === 'error', offline: isMissing(state), resting: false, preparing: false,
      text: humanize(state),
      battery, charging: state === 'docked' && battery != null && battery < 100,
      squareMetres: null, minutes: null, progress: null, mop: null, room: '',
    };
  },

  call(hass, vacuum, command) {
    const { entity } = vacuum;
    switch (command.do) {
      case 'start':
      case 'resume': return can(hass, vacuum, 'start') ? ['vacuum', 'start', { entity_id: entity }] : undefined;
      case 'pause': return can(hass, vacuum, 'pause') ? ['vacuum', 'pause', { entity_id: entity }] : undefined;
      case 'home': return can(hass, vacuum, 'home') ? ['vacuum', 'return_to_base', { entity_id: entity }] : undefined;
      case 'locate': return can(hass, vacuum, 'locate') ? ['vacuum', 'locate', { entity_id: entity }] : undefined;
      case 'rooms': return can(hass, vacuum, 'areas') ? ['vacuum', 'clean_area', { entity_id: entity, cleaning_area_id: command.zones }] : undefined;
      case 'choose': return command.id === 'fan_speed' ? ['vacuum', 'set_fan_speed', { entity_id: entity, fan_speed: command.value }] : undefined;
      default: return undefined;
    }
  },

  // Its zones are Home Assistant's areas. `rooms` in the settings leaves out the ones its map doesn't have.
  zones(hass, vacuum, rooms) {
    if (!can(hass, vacuum, 'areas')) return {};
    const known = rooms.filter(({ id, area, outdoor }) => area && !outdoor && (!vacuum.rooms || id in vacuum.rooms));
    return Object.fromEntries(known.map(({ id, area }) => [id, area!]));
  },
  layout: () => undefined,
  choices: (hass, vacuum) => speeds(hass, vacuum).length > 1 ? [{
    id: 'fan_speed', name: say('Suction'), icon: 'mdi:fan', value: String(attrOf(hass, vacuum.entity, 'fan_speed') ?? ''),
    options: speeds(hass, vacuum).map((value) => ({ value, label: humanize(value) })),
  }] : [],
  switches: () => [],
  dockJobs: () => [],
  parts: () => [],
  track: () => undefined,
  watches: (vacuum) => [vacuum.entity, ...Object.values(vacuum.entities ?? {})],
};
