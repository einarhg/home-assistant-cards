// vacuum-panel-card. Chores on the Home Map opens parts of it.

import { VacuumPanel } from '../../features/cleaning/panel.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'vacuum-panel-card': VacuumPanel;
  }
}

defineCard('vacuum-panel-card', VacuumPanel, { name: 'Vacuum panel', description: 'A robot vacuum with its map, settings, dock and upkeep' });
