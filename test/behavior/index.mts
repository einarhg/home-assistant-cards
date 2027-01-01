// What happens when a card is used, by the fixture whose scenarios the checks start from.
import type { Behavior } from './common.mts';
import { chores } from './chores.mts';
import { collectionForms } from './collections.mts';
import { deviceTabs } from './device-tabs.mts';
import { mapTabs } from './tabs.mts';
import { dailyOnMap, dailyOnPanel, planByList } from './daily.mts';
import { robotPanel } from './robot-panel.mts';
import { fancyCards } from './fancy-cards.mts';
import { films, filmShelf, filmsOnMap } from './films.mts';
import { largerTextOnHealth, largerTextOnMap, largerTextOnRobot } from './larger-text.mts';
import { roomPanel } from './room-panel.mts';
import { homeSettings } from './home-settings.mts';
import { languageForms } from './languages.mts';
import { firstDraft } from './first-draft.mts';
import { sorting } from './sorting.mts';
import { settingsLayout } from './settings-layout.mts';
import { setupForms } from './setup-forms.mts';
import { lightsPanel } from './lights-panel.mts';
import { homeHealth } from './home-health.mts';
import { applianceButtons } from './appliance-buttons.mts';
import { laundryPanel } from './laundry-panel.mts';
import { compatibility } from './compatibility.mts';
import { smallCards } from './small-cards.mts';
import { floorplanPanel } from './floorplan-panel.mts';
import { mapActions } from './map-actions.mts';
import { statusWindow } from './status-window.mts';
import { mapFloors } from './floors.mts';
import { roomEnlarged } from './room-enlarged.mts';
import { mapSky, pageWeather } from './sky.mts';
import { accessOnMap, accessOnPanel, accessOnSmallCards, reachOnPhone } from './access.mts';
import { keysOnMap, reminderOnGreeting, reminderOnPanel } from './keys.mts';
import { inTurnOnMap, inTurnOnSmallCards } from './in-turn.mts';
import { sameParts } from './parts.mts';
import { levelsShow, pickedOnMap, readable } from './readable.mts';
import { photosOnMap, photosOnPanel } from './photos.mts';
import { rightTargetOnMap, rightTargetOnPanel, rightTargetOnSmallCards } from './right-target.mts';

export const behaviors: Readonly<Record<string, Behavior[] | undefined>> = {
  'robot-panel': [...robotPanel, ...largerTextOnRobot, ...readable('settings', 'parts-worn'), ...sameParts('settings', 'dock', 'parts-worn')],
  'fancy-cards': [...fancyCards, ...smallCards, ...compatibility, ...rightTargetOnSmallCards, ...accessOnSmallCards, ...reminderOnGreeting, ...inTurnOnSmallCards, ...films, ...filmShelf, ...applianceButtons('washer-ready', (press) => `[data-act=${press}]`),
    ...readable('washer-running', 'vacuum-docked', 'films-break', 'films-tv-off', 'films-shelf', 'films-shelf-away', 'devices-townhouse', 'heating'),
    ...sameParts('films-break', 'films-shelf', 'devices-townhouse', 'heating', 'music-idle', 'climate-now', 'hero-night', 'vacuum-docked', 'washer-running'), pageWeather('hero-night')],
  'room-panel': [...roomPanel, ...dailyOnPanel, ...photosOnPanel, ...rightTargetOnPanel, ...accessOnPanel, ...reminderOnPanel, ...readable('home-busy', 'home-smoke', 'alarm-off', 'lights', 'movie-shelf'),
    ...sameParts('home-busy', 'bedroom', 'lights', 'alarm', 'covers', 'movie', 'movie-shelf', 'music-playing'), pageWeather('home-now')],
  'home-settings': [...homeSettings, ...settingsLayout, ...firstDraft, ...sorting, ...planByList, languageForms, ...setupForms, ...collectionForms, ...readable('fine', 'form-buttons', 'form-collections', 'form-home-modules', 'form-room', 'form-devices', 'form-device-swap', 'form-devices-find', 'form-device-ask', 'plan-furniture'),
    ...sameParts('fine', 'form-buttons', 'form-collections', 'form-home-modules', 'form-background', 'texts', 'form-plan', 'rooms', 'form-room', 'form-devices', 'form-device-swap', 'form-devices-find', 'form-device-ask', 'form-devices-add', 'form-home', 'form-films',
      'plan-furniture', 'plan-rooms', 'plan-walls', 'plan-floors', 'plan-start')],
  'lights-panel': [...lightsPanel, ...levelsShow('now'), ...readable('now', 'adjust-lamp', 'adjust-bulb'), ...sameParts('now', 'adjust-lamp', 'adjust-bulb'), pageWeather('now')],
  'home-health': [...homeHealth, ...largerTextOnHealth, ...readable('health'), ...sameParts('health')],
  'laundry-panel': [...laundryPanel, ...applianceButtons('ready', (press) => `[data-a=w${press}]`), ...readable('waiting', 'error'), ...sameParts('ready', 'waiting')],
  'floorplan-panel': [...floorplanPanel, ...statusWindow, ...mapSky, ...mapActions, ...mapFloors, ...roomEnlarged, ...chores, ...deviceTabs, ...mapTabs, ...dailyOnMap, ...rightTargetOnMap, ...accessOnMap, ...keysOnMap, ...reachOnPhone,
    ...filmsOnMap, ...inTurnOnMap, ...photosOnMap, ...largerTextOnMap, ...pickedOnMap,
    ...readable('townhouse-security', 'townhouse-energy', 'townhouse-devices', 'alerts', 'room-living', 'lights-rooms', 'climate-room-large', 'chores-cleaning', 'library', 'phone-heart'),
    ...levelsShow('lights-rooms'), ...sameParts('townhouse-security', 'townhouse-energy', 'energy-empty', 'now', 'day-busy', 'room-living', 'room-bedroom', 'lights', 'lights-rooms', 'climate', 'climate-rooms', 'climate-room-large', 'chores',
      'chores-cleaning', 'library', 'film', 'movie-night', 'music-rest', 'phone', 'phone-chores', 'phone-heart', 'phone-settings', 'townhouse-devices')],
};
