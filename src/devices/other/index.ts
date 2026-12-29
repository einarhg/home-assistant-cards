// Devices that are of no kind of their own. The cards read and command them here.

import type { When } from '../../core/time.ts';
import type { Call } from '../facts.ts';
import { moduleFinder } from '../registry.ts';
import { general } from './general.ts';
import type { Hass, Other, OtherModule, Tone } from './types.ts';

export { alarmRests, isAlarmPanel, isSiren } from './alarm-panel.ts';
export { isContact } from './contact.ts';
export { controlsOf, setCall } from './controls.ts';
export type { Control } from './controls.ts';
export type { Other, OtherButton, OtherState, Tone } from './types.ts';

/** The project's modules. A new brand is a file and a line here. */
export const otherModules: readonly OtherModule[] = [general];
const find = moduleFinder('other', otherModules, general);
export const moduleOf = (device: Other) => find(device.module);

/** What a device is doing. The icon of the settings wins. `when`: how the home writes a time. */
export function readOther(hass: Hass, device: Other, when?: When) {
  const state = moduleOf(device).read(hass, device, when);
  return { ...state, icon: device.icon ?? state.icon };
}

/** What takes a home's guard away. */
const letsIn = ([domain, service]: Call) => (domain === 'lock' && service !== 'lock') || (domain === 'alarm_control_panel' && service === 'alarm_disarm');
/** What a button sets off. Never unlocking or disarming: no card does that, only Home Assistant's own dialog. */
export function callOf(hass: Hass, device: Other, button: string): Call | undefined {
  const call = moduleOf(device).call(hass, device, button);
  return call && letsIn(call) ? undefined : call;
}
/** The buttons that do something now. */
export const buttonsOf = (hass: Hass, device: Other) => moduleOf(device).buttons(hass, device).filter(({ id }) => callOf(hass, device, id));

const LEVELS: Partial<Record<Tone, 1 | 2 | 3>> = { danger: 3, problem: 2, attention: 1 };
/** What to tell people about it, wherever they are in the home: there is danger (3), something is wrong (2), or it waits for somebody (1). */
export function troubleOf(hass: Hass, device: Other) {
  const { tone, says, icon } = readOther(hass, device);
  const level = LEVELS[tone];
  return level && { level, icon, text: `${device.name} · ${says}` };
}

/** Every entity the cards must watch. */
export const watches = ({ entity, entities = {}, controls = {} }: Other) => [entity, ...Object.values(entities), ...Object.values(controls)];
