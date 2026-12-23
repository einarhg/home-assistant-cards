// lights-panel-card. The Home Map shows it as its Lights tab.

import { LightsPanel } from '../../features/lights/panel.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'lights-panel-card': LightsPanel;
  }
}

defineCard('lights-panel-card', LightsPanel, { name: 'Lights panel', description: 'Every room’s lights: power, brightness, colour and scenes' });
