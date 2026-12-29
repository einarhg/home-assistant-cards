// Washers, dryers and dishwashers, whatever their brand. The cards read and command an appliance here.

import { stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { bestFit, findRoles } from '../facts.ts';
import type { Call, DeviceFacts } from '../facts.ts';
import { moduleFinder } from '../registry.ts';
import { isStray, otherMachine } from '../strays.ts';
import type { Machine } from '../strays.ts';
import { offerFrom } from './commands.ts';
import type { Press } from './commands.ts';
import { general, stateEntity, typeOf } from './general.ts';
import { homeConnectCloud } from './home-connect-cloud.ts';
import { homeConnect } from './home-connect.ts';
import type { Appliance, ApplianceCommand, ApplianceModule, ApplianceState, Hass } from './types.ts';
import { statusWord, timeLeft } from './words.ts';

export { stateEntity, typeOf };
export type { Offer, Press } from './commands.ts';
export type { Appliance, ApplianceCommand, ApplianceState, ProgramChoice } from './types.ts';
export { applianceColour, noteOf, statusWord, timeLeft, wordsOf } from './words.ts';
export { applianceMotionCss, applianceSvg, runningBadge } from './drawing.ts';

/** The project's modules. A new brand is a file and a line here. */
export const applianceModules: readonly ApplianceModule[] = [homeConnect, homeConnectCloud, general];
const find = moduleFinder('appliance', applianceModules, general);
/** For the page of the settings. The cards ask the functions below, which leave out what isn't its own. */
export const moduleOf = (appliance: Appliance) => find(appliance.module);
/** It says what it is doing as machines do, or has a state and two buttons for a program. Its name says little: it may be in any language. */
function isAppliance(device: DeviceFacts) {
  if (bestFit(applianceModules, device)) return true;
  const { time_left: _, progress: _p, program: _q, ...buttons } = findRoles(general.roles, device);
  return !!stateEntity(device.entities) && Object.keys(buttons).length > 1;
}
/** The device of another machine that an entity in its settings belongs to, if it does. */
export const strangerIn = (hass: Hass, appliance: Machine, entity: string) => otherMachine(hass, appliance, entity, isAppliance);
/** Without what the settings name for it by mistake: nothing goes there, and what it says counts for nothing. The page of the settings names it. */
function itself(hass: Hass, appliance: Appliance): Appliance {
  const all = Object.entries(appliance.entities ?? {}), own = all.filter(([, entity]) => !isStray(hass, appliance, entity, isAppliance));
  return own.length === all.length ? appliance : { ...appliance, entities: Object.fromEntries(own) };
}
export const readAppliance = (hass: Hass, appliance: Appliance): ApplianceState => moduleOf(appliance).read(hass, itself(hass, appliance));
/** The settings of its next job, and whether it takes a value now. `program`: one just picked, before the appliance reports it. */
export const choicesOf = (hass: Hass, appliance: Appliance, program?: string) => moduleOf(appliance).choices(hass, itself(hass, appliance), program);
export const accepts = (hass: Hass, appliance: Appliance, id: string, value: string) => moduleOf(appliance).accepts(hass, itself(hass, appliance), id, value);
/** Short facts about the next job. */
export const factsAbout = (hass: Hass, appliance: Appliance) => moduleOf(appliance).facts(hass, itself(hass, appliance));
/** The call for a command, if this appliance can do that. For its buttons there is offerOf. */
export const commandOf = (hass: Hass, appliance: Appliance, command: ApplianceCommand) => moduleOf(appliance).call(hass, itself(hass, appliance), command);
/** The finished load is still inside. */
export const isWaiting = (hass: Hass, appliance: Appliance) => stateOf(hass, appliance.waiting) === 'on';
/** What waits for a second tap on a reminder: whoever only wants to know more must not take it away from everybody. */
export const emptiedKey = ({ id }: Appliance) => 'emptied ' + id;
/** Says that the finished load was taken out. */
export const markEmptied = ({ waiting }: Appliance): Call => ['input_boolean', 'turn_off', { entity_id: waiting }];
/** A program is on: running, paused or about to. */
export const isUnderWay = (s: ApplianceState) => s.running || s.paused || s.scheduled || s.attention;
/** What one of its buttons sends now, if anything. Ask when it is drawn, and again when it is tapped. */
export const offerOf = (hass: Hass, appliance: Appliance, press: Press) => offerFrom(moduleOf(appliance), hass, itself(hass, appliance), press);
/** Every entity the cards must watch. */
export const watches = (appliance: Appliance) =>
  [appliance.entity, appliance.waiting, ...Object.values(appliance.entities ?? {}), ...(appliance.problems ?? [])].filter((id) => id != null);

/** What one does in a few words. `named`: where its name isn't beside them. */
export function applianceText(hass: Hass, appliance: Appliance, named = true) {
  const { name } = appliance, state = readAppliance(hass, appliance), underWay = isUnderWay(state);
  if (!underWay && isWaiting(hass, appliance)) return say('Empty {name:lower}', { name });
  if (state.running) {
    const left = timeLeft(state.secondsLeft);
    return left ? say('{time} left', { time: left }) : say('Running');
  }
  const word = statusWord(appliance, state);
  // Paused, about to start, or waiting for somebody: its time doesn't pass.
  if (underWay) return word;
  if (state.finished) return say('Done');
  return named ? say('{name} {word:lower}', { name, word }) : word;
}
