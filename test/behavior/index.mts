// What happens when a card is used, by the fixture whose scenarios the checks start from.
import type { Behavior } from './common.mts';
import { chores } from './chores.mts';
import { vacuumPanel } from './vacuum-panel.mts';
import { fancyCards } from './fancy-cards.mts';
import { films, filmsOnMap } from './films.mts';
import { largerTextOnHealth, largerTextOnMap, largerTextOnRobot } from './larger-text.mts';
import { roomPanel } from './room-panel.mts';
import { homeSettings } from './home-settings.mts';
import { lightsPanel } from './lights-panel.mts';
import { overviewPanel } from './overview-panel.mts';
import { floorplanPanel } from './floorplan-panel.mts';

export const behaviors: Readonly<Record<string, Behavior[] | undefined>> = {
  'vacuum-panel': [...vacuumPanel, ...largerTextOnRobot],
  'fancy-cards': [...fancyCards, ...films],
  'room-panel': roomPanel,
  'home-settings': homeSettings,
  'lights-panel': lightsPanel,
  'overview-panel': [...overviewPanel, ...largerTextOnHealth],
  'floorplan-panel': [...floorplanPanel, ...chores, ...filmsOnMap, ...largerTextOnMap],
};
