// heating-history-card. The Home Map shows it as its Climate tab and over the plan.

import { Heating } from '../../features/climate/heating-card.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'heating-history-card': Heating;
  }
}

defineCard('heating-history-card', Heating, { name: 'Heating by room', description: 'Each room’s temperature, humidity and valve over a day' });
