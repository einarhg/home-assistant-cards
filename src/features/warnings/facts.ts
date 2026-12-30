// Short facts about the home for the header of a card: its lights, dangers, locks, open doors, appliances and who is there.

import { midLine, say, sayCount } from '../../core/say.ts';
import { cap } from '../../core/text.ts';
import { canLock, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { isWaiting, noteOf, readAppliance } from '../../devices/appliance/index.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { lampsOn } from '../../devices/light/lamps.ts';
import { unavailableLights, lampsOf } from '../../devices/light/room-lights.ts';
import { detectorsOf } from '../../devices/detector.ts';
import { readLock } from '../../devices/lock.ts';
import { troubleOf } from '../../devices/other/index.ts';
import { isHome, personName, whereabouts } from '../../devices/person.ts';
import { devicesOf } from '../../home/home.ts';
import type { Device, Home } from '../../home/home.ts';

type Hass = HassStates | undefined;

interface Fact {
  icon: string;
  text: string;
  tone: '' | 'live' | 'warn' | 'good';
  /** What a tap does, in words, where there is room for them. */
  hint?: string;
  /** Lock a door, say that a load was taken out, or open an entity's details. */
  tap?: { do: 'lock' | 'info'; entity: string } | { do: 'emptied'; appliance: Appliance };
}

/** `named`: the home has several locks. */
function lockFact(hass: Hass, lock: Device<'lock'>, named: boolean): Fact {
  const { entity } = lock;
  const { state, icon, tone, word, about } = readLock(hass, lock);
  const who = named ? lock.name : say(about === 'lock' ? 'Lock' : 'Door');
  const text = about === 'moving' && !named ? cap(word) : say('{who} {word}', { who, word });
  return {
    icon, text, tone: tone === 'warn' || tone === 'bad' ? 'warn' : '',
    ...(canLock(state) ? { hint: say('tap to lock'), tap: { do: 'lock', entity } } : { tap: { do: 'info', entity } }),
  };
}

/** `quiet`: also the ones with nothing going on, for a screen with room for them. */
export const applianceFacts = (hass: Hass, home: Home, quiet = false) => devicesOf(home, 'appliance').flatMap((appliance): Fact[] => {
  const note = noteOf(appliance, readAppliance(hass, appliance), isWaiting(hass, appliance));
  if (!note || (note.quiet && !quiet)) return [];
  const { icon, text, tone } = note;
  return [note.act === 'emptied' ? { icon, text, tone, hint: say('tap when emptied'), tap: { do: 'emptied', appliance } }
    : { icon, text, tone, tap: { do: 'info', entity: appliance.entity } }];
});

export function homeFacts(hass: Hass, home: Home): Fact[] {
  const people = devicesOf(home, 'person');
  const lamps = lampsOf(hass, home), lights = lampsOn(hass, lamps), missing = unavailableLights(hass, lamps);
  return [
    { icon: lights ? 'mdi:lightbulb-on' : 'mdi:lightbulb-outline',
      text: missing && !lights ? say('Offline') : sayCount(lights, '{n} light on|{n} lights on'), tone: '' },
    ...detectorsOf(hass, home).filter(({ says }) => says === 'danger')
      .map(({ icon, text, detector: { entity } }): Fact => ({ icon, text, tone: 'warn', tap: { do: 'info', entity } })),
    ...devicesOf(home, 'lock').map((lock, _, all) => lockFact(hass, lock, all.length > 1)),
    ...devicesOf(home, 'door').filter(({ entity, inside }) => !inside && stateOf(hass, entity) === 'on')
      .map(({ entity, name }): Fact => ({ icon: 'mdi:door-open', text: say('{name} open', { name }), tone: 'warn', tap: { do: 'info', entity } })),
    ...applianceFacts(hass, home),
    // Of the rest only what needs somebody.
    ...devicesOf(home, 'other').flatMap((device): Fact[] => {
      const trouble = troubleOf(hass, device);
      return trouble ? [{ icon: trouble.icon, text: trouble.text, tone: 'warn', tap: { do: 'info', entity: device.entity } }] : [];
    }),
    ...people.flatMap((person): Fact[] => {
      const where = whereabouts(hass, person.entity);
      const text = people.length > 1 ? `${personName(hass, person)} · ${midLine(where)}` : where;
      return where ? [{ icon: 'mdi:account', text, tone: isHome(hass, person.entity) ? 'good' : '' }] : [];
    }),
  ];
}

/** The name to greet: of the only person in the settings, or ''. */
export function greetedName(hass: Hass, home: Home) {
  const [person, ...others] = devicesOf(home, 'person');
  return person && !others.length ? personName(hass, person) : '';
}
