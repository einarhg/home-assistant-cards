// The tabs in the top bar; on a narrow phone they are a bar along the bottom edge. Home and Chores are both the map:
// only the side panel and what a tap on a room does change. The open tab is in the address (#chores), so a link or a
// reload keeps it and Back returns to Home.

import { navigate } from '../../shared/ha.ts';
import { isDashboardPath } from '../../shared/text.ts';
import type { HomeMap } from './card.ts';
import type { MapConfig } from './config.ts';

const TABS = [
  ['home', 'Home', 'floor-plan'],
  ['lights', 'Lights', 'lightbulb-outline'],
  ['climate', 'Climate', 'thermometer'],
  ['media', 'Media', 'play-circle-outline'],
  ['chores', 'Chores', 'robot-vacuum'],
] as const;
export type Tab = typeof TABS[number][0];

/** The tabs this home has something for. */
function tabsOf(c: MapConfig) {
  const tabs = TABS.filter(([key]) => key === 'home' || (key === 'chores' ? !!c.vacuum : isDashboardPath(c.panel_paths[key])));
  return tabs.length > 1 ? tabs : [];
}

export function tabsHtml(c: MapConfig, low = false) {
  const tabs = tabsOf(c);
  if (!tabs.length) return '';
  return `<nav class="panels${low ? ' low' : ''}" aria-label="Screens">${tabs.map(([key, name, icon]) =>
    `<button data-tab="${key}"><ha-icon icon="mdi:${icon}"></ha-icon><span>${name}</span></button>`).join('')}</nav>`;
}

export class TabsPart {
  card: HomeMap;
  tab: Tab = 'home';
  private dashboard = '';

  constructor(card: HomeMap) {
    this.card = card;
  }

  connect() {
    this.dashboard = this.dashboardNow();
    window.addEventListener('popstate', this.follow);
    window.addEventListener('location-changed', this.follow);
    this.follow();
  }

  disconnect() {
    window.removeEventListener('popstate', this.follow);
    window.removeEventListener('location-changed', this.follow);
  }

  private dashboardNow() {
    return location.pathname.split('/')[1] ?? '';
  }

  /** Shows the tab in the address, unless the address is already another dashboard's. */
  private follow = () => {
    if (this.dashboardNow() !== this.dashboard) return;
    this.show(location.hash === '#chores' && this.card.config.vacuum ? 'chores' : 'home');
  };

  open(tab: Tab) {
    if (tab === this.tab) {
      if (tab === 'home') this.card.showRoom(null);
      return;
    }
    if (tab !== 'home' && tab !== 'chores') {
      const path = this.card.config.panel_paths[tab];
      if (isDashboardPath(path)) navigate(path + location.search);
      return;
    }
    const address = location.pathname + location.search + (tab === 'home' ? '' : `#${tab}`);
    if (this.tab === 'home') history.pushState(null, '', address);
    else history.replaceState(history.state, '', address);
    this.show(tab);
  }

  private show(tab: Tab) {
    if (tab === this.tab) return;
    this.tab = tab;
    this.card.showTab(tab);
  }

  draw() {
    for (const button of this.card.shadowRoot.querySelectorAll<HTMLElement>('[data-tab]')) {
      if (button.dataset.tab === this.tab) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
  }
}
