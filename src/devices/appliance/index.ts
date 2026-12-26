// Washers, dryers and dishwashers, whatever their brand. The cards read and command an appliance here.

import { stateOf } from '../../core/ha.ts';
import type { Call } from '../facts.ts';
import { moduleFinder } from '../registry.ts';
import { general, stateEntity, typeOf } from './general.ts';
import { homeConnectCloud } from './home-connect-cloud.ts';
import { homeConnect } from './home-connect.ts';
import type { Appliance, ApplianceModule, ApplianceState, Hass } from './types.ts';

export { stateEntity, typeOf };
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
/** What a command goes to is away, so it does nothing now. A button that was never pressed is "unknown", and works. */
export const isAway = (hass: Hass, [, , { entity_id: id }]: Call) => stateOf(hass, String(id)) === 'unavailable';
/** Every entity the cards must watch. */
export const watches = (appliance: Appliance) =>
  [appliance.entity, appliance.waiting, ...Object.values(appliance.entities ?? {}), ...(appliance.problems ?? [])].filter((id) => id != null);
