// home-health-card. The Home Map opens it from its warnings.

import { HealthCard } from '../../features/health/health-card.ts';
import { defineCard } from '../../ui/base-card.ts';

declare global {
  interface HTMLElementTagNameMap {
    'home-health-card': HealthCard;
  }
}

defineCard('home-health-card', HealthCard, { name: 'Home health', description: 'Device and automation diagnostics' });
