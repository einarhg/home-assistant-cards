// What happens when a card is used, by the fixture whose scenarios the checks start from.
import type { Behavior } from './common.mts';
import { chores } from './chores.mts';
import { robotPanel } from './robot-panel.mts';
import { fancyCards } from './fancy-cards.mts';
import { films, filmsOnMap } from './films.mts';
import { largerTextOnHealth, largerTextOnMap, largerTextOnRobot } from './larger-text.mts';
import { roomPanel } from './room-panel.mts';
import { homeSettings } from './home-settings.mts';
import { setupForms } from './setup-forms.mts';
import { lightsPanel } from './lights-panel.mts';
import { homeHealth } from './home-health.mts';
import { laundryPanel } from './laundry-panel.mts';
import { smallCards } from './small-cards.mts';
import { floorplanPanel } from './floorplan-panel.mts';
import { mapActions } from './map-actions.mts';
import { statusWindow } from './status-window.mts';
import { mapFloors } from './floors.mts';
import { roomEnlarged } from './room-enlarged.mts';
import { mapSky } from './sky.mts';
import { accessOnMap, accessOnPanel, accessOnSmallCards, reachOnPhone } from './access.mts';
import { keysOnMap, reminderOnGreeting, reminderOnPanel } from './keys.mts';
import { levelsShow, pickedOnMap, readable } from './readable.mts';
import { rightTargetOnMap, rightTargetOnPanel, rightTargetOnSmallCards } from './right-target.mts';

export const behaviors: Readonly<Record<string, Behavior[] | undefined>> = {
  'robot-panel': [...robotPanel, ...largerTextOnRobot, ...readable('settings', 'parts-worn')],
  'fancy-cards': [...fancyCards, ...smallCards, ...rightTargetOnSmallCards, ...accessOnSmallCards, ...reminderOnGreeting, ...films,
    ...readable('washer-running', 'vacuum-docked', 'films-break', 'heating')],
  'room-panel': [...roomPanel, ...rightTargetOnPanel, ...accessOnPanel, ...reminderOnPanel, ...readable('home-busy', 'alarm-off', 'lights')],
  'home-settings': [...homeSettings, ...setupForms, ...readable('fine', 'form-buttons')],
  'lights-panel': [...lightsPanel, ...levelsShow, ...readable('now', 'adjust-lamp')],
  'home-health': [...homeHealth, ...largerTextOnHealth, ...readable('health')],
  'laundry-panel': [...laundryPanel, ...readable('waiting', 'error')],
  'floorplan-panel': [...floorplanPanel, ...statusWindow, ...mapSky, ...mapActions, ...mapFloors, ...roomEnlarged, ...chores, ...rightTargetOnMap, ...accessOnMap, ...keysOnMap, ...reachOnPhone,
    ...filmsOnMap, ...largerTextOnMap, ...pickedOnMap,
    ...readable('alerts', 'room-living', 'lights-rooms', 'climate-room-large', 'chores-cleaning', 'library', 'phone-heart')],
};
