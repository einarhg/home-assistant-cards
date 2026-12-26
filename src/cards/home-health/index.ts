// home-health-card. The Home Map shows it too, in the window behind its heart.

import { HealthCard } from '../../features/health/health-card.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'home-health-card': HealthCard;
  }
}

defineCard('home-health-card', HealthCard, { name: 'Home health', description: 'Device and automation diagnostics' });
