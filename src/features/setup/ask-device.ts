// A request for an LLM about one device: what it is, what it says now, how it is in the settings, and what the cards lack for it. Somebody reads it
// before it is copied. Texts that a device brings, such as a network's name, stay out: only numbers go in, and words that are one of a fixed list.

import { attrOf, stateObj, stateOf } from '../../core/ha.ts';
import { saidPlainly, say, sayWord } from '../../core/say.ts';
import type { EntityFacts, Role } from '../../devices/facts.ts';
import type { Settings } from '../../home/settings.ts';
import { mentions } from '../../home/used.ts';
import { html } from '../../ui/html.ts';
import { rolesOf } from './descriptors.ts';
import { deviceName } from './fields/words.ts';
import { inventory } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';
import { WHY, whyNot } from './left-out.ts';
import { deviceRequest } from './page/llm.ts';

/** Where somebody is, what is on a screen and what somebody wrote are nobody's business. */
const PRIVATE = /^(?:device_tracker|person|camera|image|text|input_text|input_select|select|calendar|todo|media_player|event)\./;
const PLACE = /latitude|longitude|location|gps/;
const NUMBER = /^-?\d+(?:\.\d+)?$/;
/** So many entities are named. The rest of a big device says nothing new. */
const NAMED = 40;

/** What an entity says, if that is a number or a word that somebody else could see too: a sensor may say anything, unless it has a list of its words. */
function sayingOf(hass: SetupHass, { id, detail }: EntityFacts) {
  const state = stateOf(hass, id), options = attrOf(hass, id, 'options');
  // When somebody last pressed a button is a time, and tells about people.
  if (detail || PRIVATE.test(id) || PLACE.test(id) || /^\d{4}-\d\d-\d\d/.test(state)) return '';
  if (NUMBER.test(state)) return `${state} ${String(attrOf(hass, id, 'unit_of_measurement') ?? '')}`.trim();
  if (!id.startsWith('sensor.') || ['unknown', 'unavailable'].includes(state) || (Array.isArray(options) && options.includes(state))) return state;
  return `(${say('a text')})`;
}
const entityLine = (hass: SetupHass) => (one: EntityFacts) =>
  [one.id, [one.deviceClass, one.key].filter(Boolean).join(', '), sayingOf(hass, one)].filter(Boolean).join(' · ');

/** What the cards lack for a device. */
function lacksOf(hass: SetupHass, found: FoundDevice | undefined, device?: NonNullable<Settings['devices']>[number]) {
  const why = found && !device ? whyNot(found) : undefined, own = device as { module?: string; entities?: Record<string, string> } | undefined;
  // What stands for the device has its role by that.
  const isMain = ({ domain, ends }: Pick<Role, 'domain' | 'ends'>) => !!device?.entity.startsWith(`${domain}.`) && ends.test(device.entity);
  const nothing = !device ? [] : Object.entries(rolesOf(device)).filter(([role, one]) => !own?.entities?.[role] && !isMain(one))
    .map(([, { about }]) => sayWord(about));
  const gone = device ? mentions(device).map(({ entity }) => entity).filter((id) => !stateObj(hass, id)) : [];
  return [
    ...(why ? [say(WHY[why])] : []),
    ...(device && !own?.module && ['vacuum', 'appliance', 'player'].includes(device.kind)
      ? [say('Works with the basics. A module would bring the rest')] : []),
    ...(device?.kind === 'other' && !own?.module ? [say('It has no kind of its own, so the cards only show what it says')] : []),
    ...(gone.length ? [say('Not in Home Assistant: {list}', { list: gone.join(', ') })] : []),
    ...(nothing.length ? [say('No entity for: {list}', { list: nothing.join(', ') })] : []),
    ...(found?.unsure?.length ? [say('The names don’t say which of these does what: {list}', { list: found.unsure.join(', ') })] : []),
  ];
}

/** The request. `device`: how it is in the settings, if it is there. */
export const requestAbout = (...about: Parameters<typeof textAbout>) => saidPlainly(() => textAbout(...about));
function textAbout(hass: SetupHass, found: FoundDevice | undefined, device?: NonNullable<Settings['devices']>[number]) {
  const maker = found && [found.manufacturer, found.model].filter(Boolean).join(' '), room = hass.areas?.[found?.area ?? '']?.name;
  const all = found?.entities ?? [], platforms = [...new Set(all.map(({ platform }) => platform).filter(Boolean))].join(', ');
  const share = new Set(['id', 'kind', 'name', 'type', 'icon', 'room', 'entity', 'module', 'entities', 'controls', 'parameters', 'problems',
    'waiting', 'running_watts', 'tab', 'manual_reset', 'power', 'heating_watts', 'no_load_watts', 'report_minutes']);
  const settings = Object.fromEntries(Object.entries(device ?? {}).filter(([key]) => share.has(key)));
  return deviceRequest([
    { title: say('It is about this device:'), lines: [
      [...new Set([device && deviceName(device), found?.name, maker])].filter(Boolean).join(', '),
      ...(platforms ? [say('Integration: {name}', { name: platforms })] : []),
      ...(room ? [say('Area: {name}', { name: room })] : []),
    ] },
    { title: say('In the settings:'), lines: device ? [JSON.stringify(settings)] : [] },
    { title: say('What it has in Home Assistant, and says now:'), lines: [
      ...all.slice(0, NAMED).map(entityLine(hass)), ...(all.length > NAMED ? [say('And {n} more.', { n: all.length - NAMED })] : []),
    ] },
    { title: say('What the cards lack for it:'), lines: lacksOf(hass, found, device) },
  ]);
}
/** The device that one in the settings is. */
export const foundOf = (hass: SetupHass, { entity }: { entity: string }) => {
  const all = inventory(hass);
  return all.find((one) => one.entity === entity) ?? all.find(({ entities }) => entities.some(({ id }) => id === entity));
};

export const askingHtml = (name: string, text: string) => html`<div class="room"><h3>${say('Ask an LLM about {name}', { name })}</h3>
  <p>${say('This is all that is copied. Nothing is sent.')}</p>
  <pre class="ask all">${text}</pre>
  <nav class="btns"><button class="btn" data-do="asked">${say('Back')}</button>
    <button class="btn go" data-a="ask">${say('Copy this for an LLM')}</button></nav></div>`;
