// Security: scaffolding. A home that lists `security` in `home.tabs` gets the tab, with the plan as on Home and an empty card beside it.
// Whoever builds it out draws the cards for the side panel here, and says in security-styles.ts what the plan shows.
// docs/architecture.md has the steps.

import { say } from '../../core/say.ts';
import { Drawn } from '../../ui/drawn.ts';
import type { HomeMap } from './card.ts';

export class SecurityPart {
  card: HomeMap;
  private drawn = new Drawn();

  constructor(card: HomeMap) {
    this.card = card;
  }

  get open() {
    return this.card.tabs.tab === 'security';
  }

  draw() {
    const root = this.card.shadowRoot;
    const rail = root.getElementById('rail');
    if (!this.open || !rail) return;
    if (!root.getElementById('security')) rail.insertAdjacentHTML('beforeend', '<div class="card rc guard" id="security"></div>');
    this.drawn.put(root.getElementById('security'), say('Nothing here yet'));
  }
}
