// home-settings-card, on the page of the home's settings in Home Assistant (/home-cards).

import { HomeSettings } from '../../features/setup/page/settings-page.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'home-settings-card': HomeSettings;
  }
}

defineCard('home-settings-card', HomeSettings, { name: 'Home settings', description: 'The settings of the home cards: check, first version, edit' });
