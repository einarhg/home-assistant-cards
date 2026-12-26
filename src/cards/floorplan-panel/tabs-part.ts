// The tabs in the top bar; on a narrow phone they are a bar along the bottom edge. All of them are the plan: what it shows, the
// side panel and what a tap on a room does change. The open tab is in the address (#chores), so a link or a reload keeps it and
// Back returns to Home.

import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import type { HomeMap } from './card.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { TABS } from '../../home/settings.ts';
import type { Tab } from '../../home/settings.ts';
import { draw, html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';

const LOOK: Record<Tab, { name: Word; icon: string }> = {
  home: { name: 'Home [tab]', icon: 'floor-plan' },
  lights: { name: 'Lights', icon: 'lightbulb-outline' },
  climate: { name: 'Climate', icon: 'thermometer' },
  chores: { name: 'Chores', icon: 'robot-vacuum' },
  security: { name: 'Security', icon: 'shield-home-outline' },
};

/** The tabs this home has something for, or the ones it picked. */
export function tabsOf(home: Home) {
  const has: Record<Tab, boolean> = {
    home: true,
    lights: home.lit.length > 0 || home.floors.some((floor) => floor.rooms.some((room) => room.lamps.length)),
    climate: home.rooms.some((room) => room.climate || room.temperature || room.humidity),
    chores: devicesOf(home, 'vacuum').length + devicesOf(home, 'appliance').length > 0,
    // Scaffolding (security-part.ts): only for a home that asks for it.
    security: !!home.tabs,
  };
  const tabs = (home.tabs ?? TABS).filter((tab) => has[tab]);
  return tabs;
}

function tabsHtml(home: Home, open: Tab) {
  const icon = (tab: Tab) => (tab === 'chores' && !devicesOf(home, 'vacuum').length ? 'washing-machine' : LOOK[tab].icon);
  return html`${tabsOf(home).map((tab) => html`<button data-tab=${tab} aria-current=${tab === open ? 'page' : nothing}>${
    haIcon(`mdi:${icon(tab)}`)}<span>${say(LOOK[tab].name)}</span></button>`)}`;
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

  /** Shows the tab in the address, unless the address is already another dashboard's. Back first closes what lies over the tab. */
  private follow = (ev?: Event) => {
    if (this.dashboardNow() !== this.dashboard) return;
    const tabs = tabsOf(this.card.home);
    const fallback = tabs.includes('home') ? 'home' : tabs[0] ?? 'home';
    const tab = tabs.find((one) => '#' + one === location.hash) ?? fallback;
    if (ev?.type === 'popstate' && tab !== this.tab && this.card.closeTop()) history.pushState(null, '', this.addressOf(this.tab));
    else this.show(tab);
  };

  private addressOf(tab: Tab) {
    return location.pathname + location.search + (tab === 'home' ? '' : `#${tab}`);
  }

  /** This home has the tab. */
  has(tab: Tab) {
    return tabsOf(this.card.home).includes(tab);
  }

  open(tab: Tab) {
    if (!this.has(tab)) return;
    if (tab === this.tab) {
      if (tab === 'home') this.card.clear();
      return;
    }
    const address = this.addressOf(tab);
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
    const { card: { home, shadowRoot }, tab } = this;
    for (const nav of shadowRoot.querySelectorAll<HTMLElement>('.panels')) draw(tabsHtml(home, tab), nav);
  }
}
