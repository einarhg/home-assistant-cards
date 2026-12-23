// The tabs in the top bar; on a narrow phone they are a bar along the bottom edge. Home and Chores are both the map:
// only the side panel and what a tap on a room does change. The others are screens-part.ts. The open tab is in the
// address (#chores), so a link or a reload keeps it and Back returns to Home.

import type { HomeMap } from './card.ts';
import { devicesOf, mainPlayer } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';

const TABS = [
  ['home', 'Home', 'floor-plan'],
  ['lights', 'Lights', 'lightbulb-outline'],
  ['climate', 'Climate', 'thermometer'],
  ['media', 'Media', 'play-circle-outline'],
  ['chores', 'Chores', 'robot-vacuum'],
] as const;
export type Tab = typeof TABS[number][0];

/** The tabs this home has something for, or the ones it picked. */
function tabsOf(home: Home) {
  const has: Record<Tab, boolean> = {
    home: true,
    lights: home.lit.length > 0 || home.floors.some((floor) => floor.rooms.some((room) => room.lamps.length)),
    climate: home.rooms.some((room) => room.climate),
    media: !!mainPlayer(home),
    chores: devicesOf(home, 'vacuum').length > 0,
  };
  const picked = home.tabs?.flatMap((id) => TABS.filter(([key]) => key === id)) ?? TABS;
  const tabs = picked.filter(([key]) => has[key]);
  return tabs.length > 1 ? tabs : [];
}

export function tabsHtml(home: Home, low = false) {
  const tabs = tabsOf(home);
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

  get onMap() {
    return this.tab === 'home' || this.tab === 'chores';
  }

  /** Shows the tab in the address, unless the address is already another dashboard's. */
  private follow = () => {
    if (this.dashboardNow() !== this.dashboard) return;
    this.show(tabsOf(this.card.home).find(([key]) => '#' + key === location.hash)?.[0] ?? 'home');
  };

  open(tab: Tab) {
    if (tab === this.tab) {
      if (tab === 'home') this.card.showRoom(undefined);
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
