// What happens when a card is used, by the fixture whose scenarios the checks start from.
import type { Behavior } from './common.mts';
import { vacuumPanel } from './vacuum-panel.mts';
import { fancyCards } from './fancy-cards.mts';
import { films, filmsOnMap } from './films.mts';
import { livingRoomPanel } from './living-room-panel.mts';
import { homeSettings } from './home-settings.mts';
import { lightsPanel } from './lights-panel.mts';
import { overviewPanel } from './overview-panel.mts';
import { floorplanPanel } from './floorplan-panel.mts';

export const behaviors: Readonly<Record<string, Behavior[] | undefined>> = {
  'vacuum-panel': vacuumPanel,
  'fancy-cards': [...fancyCards, ...films],
  'living-room-panel': livingRoomPanel,
  'home-settings': homeSettings,
  'lights-panel': lightsPanel,
  'overview-panel': overviewPanel,
  'floorplan-panel': [...floorplanPanel, ...filmsOnMap],
};
