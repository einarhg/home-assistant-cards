// Any device at all, from its main entity's state. The other entities that the settings name are its facts and its buttons.

import { attrOf, isMissing, stateOf } from '../../core/ha.ts';
import { numberText, say } from '../../core/say.ts';
import { humanize } from '../../core/text.ts';
import { alarmTone, isAlarmPanel } from './alarm-panel.ts';
import { contactIcon, isContact } from './contact.ts';
import type { Hass, Other, OtherModule, Tone } from './types.ts';

/** Home Assistant's own words for being at work and for being in trouble, whatever the kind of entity. */
const ACTIVE = /^(?:on|open|opening|closing|mowing|returning|recording|streaming|charging|running|active)$/;
const PROBLEM = /^(?:error|fault|problem|jammed|triggered)$/;

const ICONS: Readonly<Record<string, string | undefined>> = {
  lawn_mower: 'mdi:robot-mower', camera: 'mdi:cctv', humidifier: 'mdi:air-humidifier', fan: 'mdi:fan', valve: 'mdi:pipe-valve',
  siren: 'mdi:bullhorn', alarm_control_panel: 'mdi:shield-home', cover: 'mdi:garage',
};
const domainOf = (id: string) => id.split('.')[0]!;
/** What pressing does with each kind of entity that is only there to be pressed. */
const PRESS: Readonly<Record<string, string | undefined>> = { button: 'press', input_button: 'press', script: 'turn_on', scene: 'turn_on' };

/** A state in words, or a number with its unit: "Docked", "62%", "7.4 kW". A contact is open or closed, and not on or off. */
function valueOf(hass: Hass, id: string) {
  const state = stateOf(hass, id);
  if (isContact(hass, id)) return humanize(state === 'on' ? 'open' : 'closed');
  if (!/^-?\d+(?:\.\d+)?$/.test(state)) return humanize(state);
  const unit = String(attrOf(hass, id, 'unit_of_measurement') ?? '');
  return `${numberText(Math.round(Number(state) * 10) / 10)}${/^[%°]/.test(unit) ? '' : ' '}${unit}`.trim();
}

/** The other entities that have something to say. A time is left out: which words it needs, only a module knows. */
const factsOf = (hass: Hass, { entities = {} }: Other) => Object.entries(entities)
  .filter(([, id]) => !PRESS[domainOf(id)] && !isMissing(stateOf(hass, id)) && attrOf(hass, id, 'device_class') !== 'timestamp')
  .map(([name, id]) => {
    const value = valueOf(hass, id);
    return `${humanize(name)} ${/^\p{Lu}\p{Ll}/u.test(value) ? value.toLowerCase() : value}`;
  });

export const general: OtherModule = {
  kind: 'other',
  id: 'general',
  name: 'Any device, from its state',
  roles: {},
  fits: () => 0,

  read(hass, device) {
    const { entity } = device;
    const state = stateOf(hass, entity);
    const offline = isMissing(state);
    const tone: Tone = isAlarmPanel(entity) ? alarmTone(state) : PROBLEM.test(state) ? 'problem' : ACTIVE.test(state) ? 'active' : '';
    return {
      offline, says: offline ? say('Offline') : valueOf(hass, entity), tone, facts: factsOf(hass, device),
      icon: String(attrOf(hass, entity, 'icon') ?? contactIcon(hass, entity) ?? ICONS[domainOf(entity)] ?? 'mdi:shape-outline'),
    };
  },

  // Nobody knows here what a button sets off, so each waits for a second tap.
  buttons: (_hass, { entities = {} }) => Object.entries(entities).filter(([, id]) => PRESS[domainOf(id)])
    .map(([name]) => ({ id: name, name: humanize(name), confirm: true })),
  call(hass, { entities = {} }, button) {
    const id = entities[button];
    const domain = id && domainOf(id);
    const service = domain && PRESS[domain];
    // A button that was never pressed is "unknown". Only one that is away can't be.
    return service && stateOf(hass, id) !== 'unavailable' ? [domain, service, { entity_id: id }] : undefined;
  },
};
