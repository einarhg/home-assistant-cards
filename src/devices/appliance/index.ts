// Washers, dryers and dishwashers, whatever their brand. The cards read and command an appliance here.

import { stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { Call } from '../facts.ts';
import { moduleFinder } from '../registry.ts';
import { offerFrom } from './commands.ts';
import type { Press } from './commands.ts';
import { general, stateEntity, typeOf } from './general.ts';
import { homeConnectCloud } from './home-connect-cloud.ts';
import { homeConnect } from './home-connect.ts';
import type { Appliance, ApplianceModule, ApplianceState, Hass } from './types.ts';
import { statusWord, timeLeft } from './words.ts';

export { stateEntity, typeOf };
export type { Offer, Press } from './commands.ts';
export type { Appliance, ApplianceCommand, ApplianceState, ProgramChoice } from './types.ts';
export { applianceColour, noteOf, statusWord, timeLeft, wordsOf } from './words.ts';
export { applianceMotionCss, applianceSvg, runningBadge } from './drawing.ts';

/** The project's modules. A new brand is a file and a line here. */
export const applianceModules: readonly ApplianceModule[] = [homeConnect, homeConnectCloud, general];
const find = moduleFinder('appliance', applianceModules, general);
export const moduleOf = (appliance: Appliance) => find(appliance.module);
export const readAppliance = (hass: Hass, appliance: Appliance): ApplianceState => moduleOf(appliance).read(hass, appliance);
/** The finished load is still inside. */
export const isWaiting = (hass: Hass, appliance: Appliance) => stateOf(hass, appliance.waiting) === 'on';
/** What waits for a second tap on a reminder: whoever only wants to know more must not take it away from everybody. */
export const emptiedKey = ({ id }: Appliance) => 'emptied ' + id;
/** Says that the finished load was taken out. */
export const markEmptied = ({ waiting }: Appliance): Call => ['input_boolean', 'turn_off', { entity_id: waiting }];
/** A program is on: running, paused or about to. */
export const isUnderWay = (s: ApplianceState) => s.running || s.paused || s.scheduled || s.attention;
/** What one of its buttons sends now, if anything. Ask when it is drawn, and again when it is tapped. */
export const offerOf = (hass: Hass, appliance: Appliance, press: Press) => offerFrom(moduleOf(appliance), hass, appliance, press);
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
