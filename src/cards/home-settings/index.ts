// home-settings-card, on the page of the home's settings in Home Assistant (/home-cards).

import { artworkCss } from '../../features/floorplan/artwork-styles.ts';
import { furniture } from '../../features/floorplan/drawing.ts';
import { SYMBOLS, symbolSvg } from '../../features/floorplan/furniture/index.ts';
import { HomeSettings } from '../../features/setup/page/settings-page.ts';
import type { PlanPictures } from '../../features/setup/plan/mode.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'home-settings-card': HomeSettings;
  }
}

/** The plan that somebody changes there has the furniture of the Home Map. */
const PICTURES: PlanPictures = {
  furniture,
  symbols: Object.fromEntries(Object.entries(SYMBOLS).map(([id, { size }]) => [id, { size, draw: (unitsPerMetre) => symbolSvg(id, unitsPerMetre) }])),
};
class HomeSettingsCard extends HomeSettings {
  static override styles = HomeSettings.styles + artworkCss;
  override pictures = PICTURES;
}

defineCard('home-settings-card', HomeSettingsCard, { name: 'Home settings', description: 'The settings of the home cards: check, first version, edit' });
