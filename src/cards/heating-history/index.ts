// heating-history-card. The Home Map's Climate tab shows the same for one room, on the plan.

import { Heating } from '../../features/climate/heating-card.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'heating-history-card': Heating;
  }
}

defineCard('heating-history-card', Heating, { name: 'Heating by room', description: 'Each room’s temperature, humidity and valve over a day' });
