// Devices that are of no kind of their own. The cards read and command them here.

import { silentFor } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { DAY, durationText, HOUR, MINUTE } from '../../core/time.ts';
import type { When } from '../../core/time.ts';
import type { Call } from '../facts.ts';
import { moduleFinder } from '../registry.ts';
import { flowEntities, soundFlows } from './flows.ts';
import { general } from './general.ts';
import type { Hass, Other, OtherModule, OtherState, Tone } from './types.ts';

export { alarmRests, isAlarmPanel, isSiren } from './alarm-panel.ts';
export { isContact, isContactKind } from './contact.ts';
export { controlsOf, setCall } from './controls.ts';
export type { Control } from './controls.ts';
export type { Flow, FlowKind } from './flows.ts';
export type { Other, OtherButton, OtherState, Tone } from './types.ts';

/** The project's modules. A new brand is a file and a line here. */
export const otherModules: readonly OtherModule[] = [general];
const find = moduleFinder('other', otherModules, general);
export const moduleOf = (device: Other) => find(device.module);

const LEVELS: Partial<Record<Tone, 1 | 2 | 3>> = { danger: 3, problem: 2, attention: 1 };
/** How long it said nothing: whole hours from the first on, and days from the second. */
const silenceText = (ms: number) => (ms >= 2 * DAY ? sayCount(Math.floor(ms / DAY), '{n} day|{n} days')
  : durationText(ms < HOUR ? ms : Math.floor(ms / HOUR) * HOUR));
/**
 * What a device is doing. The icon of the settings wins. `when`: how the home writes a time. Where the home says for how long a reading counts, an
 * older one is none, and what a module made of it isn't either. A warning stays: silence doesn't end a danger.
 */
export function readOther(hass: Hass, device: Other, when?: When, now = Date.now()): OtherState {
  const read = moduleOf(device).read(hass, device, when), state = { ...read, icon: device.icon ?? read.icon };
  const { report_minutes: minutes, entity, module } = device, silent = silentFor(hass, entity, now) ?? 0;
  if (!minutes || silent <= minutes * MINUTE || state.offline || LEVELS[state.tone]) return state;
  return { ...state, offline: true, tone: '', says: say('No news for {time}', { time: silenceText(silent) }), facts: module ? [] : state.facts };
}
/** It may say something else later though none of its entities changes: its module looks at the clock, or its reading gets too old. */
export const isTimed = ({ module, report_minutes: minutes }: Other) => !!module || !!minutes;
/** The power that a device measures now. */
export const flowsOf = (hass: Hass, device: Other) => soundFlows(moduleOf(device).flows(hass, device));
/** What those say now, for the signature of a card: it draws them again when that is different, and not every minute. */
export const timedReadings = (hass: Hass, devices: readonly Other[], when: When) =>
  devices.filter(isTimed).map((device) => [readOther(hass, device, when), buttonsOf(hass, device), flowsOf(hass, device)]);

/** What takes a home's guard away. */
const letsIn = ([domain, service]: Call) => (domain === 'lock' && service !== 'lock') || (domain === 'alarm_control_panel' && service === 'alarm_disarm');
/** What a button sets off. Never unlocking or disarming: no card does that, only Home Assistant's own dialog. */
export function callOf(hass: Hass, device: Other, button: string): Call | undefined {
  const call = moduleOf(device).call(hass, device, button);
  return call && letsIn(call) ? undefined : call;
}
/** The buttons that do something now. */
export const buttonsOf = (hass: Hass, device: Other) => moduleOf(device).buttons(hass, device).filter(({ id }) => callOf(hass, device, id));

/** What to tell people about it, wherever they are in the home: there is danger (3), something is wrong (2), or it waits for somebody (1). */
export function troubleOf(hass: Hass, device: Other) {
  const { tone, says, icon } = readOther(hass, device);
  const level = LEVELS[tone];
  return level && { level, icon, text: `${device.name} · ${says}` };
}

/** Every entity the cards must watch. */
export const watches = (device: Other) => {
  const { entity, entities = {}, controls = {} } = device;
  return [entity, ...Object.values(entities), ...Object.values(controls), ...flowEntities(device)];
};
