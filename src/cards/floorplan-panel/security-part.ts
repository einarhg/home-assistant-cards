// Security: scaffolding. A home that lists `security` in `home.tabs` gets the tab, with the plan as on Home and an empty card beside it.
// Whoever builds it out draws the cards for the side panel here, and says in security-styles.ts what the plan shows.
// docs/architecture.md has the steps.

import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import type { HomeMap } from './card.ts';

export class SecurityPart {
  card: HomeMap;

  constructor(card: HomeMap) {
    this.card = card;
  }

  get open() {
    return this.card.tabs.tab === 'security';
  }

  draw() {
    if (this.open) this.card.fill('security', html`${say('Nothing here yet')}`);
  }
}
