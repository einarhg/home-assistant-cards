// Short facts about the home for the header of a card: its lights, locks, open doors, appliances and who is there.

import { cap } from '../../core/text.ts';
import { isMissing, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { isWaiting, noteOf, readAppliance } from '../../devices/appliance/index.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { lampsOn } from '../../devices/light/lamps.ts';
import { personName, whereabouts } from '../../devices/person.ts';
import { devicesOf, lampsOf } from '../../home/home.ts';
import type { Device, Home } from '../../home/home.ts';

type Hass = HassStates | undefined;

export interface Fact {
  icon: string;
  text: string;
  tone: '' | 'live' | 'warn' | 'good';
  /** What a tap does, in words, where there is room for them. */
  hint?: string;
  /** Lock a door, say that a load was taken out, or open an entity's details. */
  tap?: { do: 'lock' | 'info'; entity: string } | { do: 'emptied'; appliance: Appliance };
}

/** `named`: the home has several locks. */
function lockFact(hass: Hass, { entity, name }: Device<'lock'>, named: boolean): Fact {
  const state = stateOf(hass, entity);
  const [door, lock] = named ? [name, name] : ['Door', 'Lock'];
  const tap = { do: 'info', entity } as const;
  if (isMissing(state)) return { icon: 'mdi:lock-alert', text: `${lock} offline`, tone: 'warn', tap };
  switch (state) {
    case 'unlocked': return { icon: 'mdi:lock-open-variant', text: `${door} unlocked`, tone: 'warn', hint: 'tap to lock', tap: { do: 'lock', entity } };
    case 'locked': return { icon: 'mdi:lock', text: `${door} locked`, tone: '', tap };
    case 'jammed': return { icon: 'mdi:lock-alert', text: `${lock} jammed`, tone: 'warn', tap };
    case 'open': return { icon: 'mdi:door-open', text: `${door} open`, tone: 'warn', tap };
    default: return { icon: 'mdi:lock-clock', text: `${cap(state)}…`, tone: '', tap }; // locking, unlocking, opening
  }
}

/** `quiet`: also the ones with nothing going on, for a screen with room for them. */
export const applianceFacts = (hass: Hass, home: Home, quiet = false) => devicesOf(home, 'appliance').flatMap((appliance): Fact[] => {
  const note = noteOf(appliance, readAppliance(hass, appliance), isWaiting(hass, appliance));
  if (!note || (note.quiet && !quiet)) return [];
  const { icon, text, tone } = note;
  return [note.act === 'emptied' ? { icon, text, tone, hint: 'tap when emptied', tap: { do: 'emptied', appliance } }
    : { icon, text, tone, tap: { do: 'info', entity: appliance.entity } }];
});

export function homeFacts(hass: Hass, home: Home): Fact[] {
  const people = devicesOf(home, 'person');
  const lights = lampsOn(hass, lampsOf(home));
  return [
    { icon: lights ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline', text: `${lights} ${lights === 1 ? 'light' : 'lights'} on`, tone: '' },
    ...devicesOf(home, 'lock').map((lock, _, all) => lockFact(hass, lock, all.length > 1)),
    ...devicesOf(home, 'door').filter(({ entity }) => stateOf(hass, entity) === 'on')
      .map(({ entity, name }): Fact => ({ icon: 'mdi:door-open', text: `${name} open`, tone: 'warn', tap: { do: 'info', entity } })),
    ...applianceFacts(hass, home),
    ...people.flatMap((person): Fact[] => {
      const where = whereabouts(hass, person.entity);
      const text = people.length > 1 ? `${personName(hass, person)} · ${where.toLowerCase()}` : where;
      return where ? [{ icon: 'mdi:account', text, tone: where === 'Home' ? 'good' : '' }] : [];
    }),
  ];
}

/** The name to greet: of the only person in the settings, or ''. */
export function greetedName(hass: Hass, home: Home) {
  const [person, ...others] = devicesOf(home, 'person');
  return person && !others.length ? personName(hass, person) : '';
}
