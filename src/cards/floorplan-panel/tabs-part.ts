// The tabs in the top bar; on a narrow phone they are a bar along the bottom edge. All of them are the plan: what it shows, the
// side panel and what a tap on a room does change. The open tab is in the address (#chores), so a link or a reload keeps it and
// Back returns to Home. Something open on Home has an address too, so that Back closes it and stays on the map.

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

/**
 * The address of the first tab while something is open on it, and once that was closed without Back. The entry in the browser's history stays
 * then, for the next thing that opens. There is never more than one, and Back goes past an empty one.
 */
const OPEN = '#open', SPARE = '#home';

export class TabsPart {
  card: HomeMap;
  tab: Tab = 'home';
  private dashboard = '';
  /** What the address was last. */
  private hash = '';

  constructor(card: HomeMap) {
    this.card = card;
  }

  connect() {
    this.dashboard = this.dashboardNow();
    window.addEventListener('popstate', this.follow);
    window.addEventListener('location-changed', this.follow);
    document.addEventListener('keydown', this.onKey);
    this.follow();
  }

  disconnect() {
    window.removeEventListener('popstate', this.follow);
    window.removeEventListener('location-changed', this.follow);
    document.removeEventListener('keydown', this.onKey);
  }

  private dashboardNow() {
    return location.pathname.split('/')[1] ?? '';
  }

  /** Shows the tab in the address, unless the address is already another dashboard's. Back first closes what lies over the tab. */
  private follow = (ev?: Event) => {
    if (this.dashboardNow() !== this.dashboard) return;
    const { card, first, hash } = this;
    const tab = tabsOf(card.home).find((one) => '#' + one === location.hash) ?? first;
    const back = ev?.type === 'popstate' && location.hash !== hash;
    this.hash = location.hash;
    if (back && tab === first && this.tab === first) {
      // Back to its own address: from something open, or from the entry that something open has left.
      if (location.hash) return;
      if (card.isOpen) {
        card.closeTop();
        card.redraw();
      } else if (hash === SPARE) history.back();
    } else if (back && tab !== this.tab && card.closeTop()) this.goTo(`#${this.tab}`);
    else this.show(tab);
  };

  /** Escape closes the same as Back, but a dialog first: the card's own, or one of Home Assistant's over it. */
  private onKey = (ev: KeyboardEvent) => {
    const { card } = this, path = ev.composedPath();
    if (ev.key !== 'Escape' || ev.defaultPrevented || !(path.includes(card) || path[0] === document.body)) return;
    if (!card.shadowRoot.querySelector('dialog[open]') && card.closeTop()) card.redraw();
  };

  /** The tab that shows without one in the address. */
  private get first(): Tab {
    const tabs = tabsOf(this.card.home);
    return tabs.includes('home') ? 'home' : tabs[0] ?? 'home';
  }

  private goTo(hash: string, { instead = false } = {}) {
    const address = location.pathname + location.search + hash;
    if (instead) history.replaceState(history.state, '', address);
    else history.pushState(null, '', address);
    this.hash = hash;
  }

  /** Something was opened or closed: the first tab says so in its address. */
  sync() {
    if (this.tab !== this.first || !this.card.isConnected || this.dashboardNow() !== this.dashboard) return;
    const { hash } = location, { isOpen } = this.card;
    if (isOpen && hash !== OPEN) this.goTo(OPEN, { instead: hash === SPARE });
    else if (!isOpen && hash === OPEN) this.goTo(SPARE, { instead: true });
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
    // One step back from any tab is the first one, as it was with nothing open.
    this.goTo(tab === this.first ? SPARE : `#${tab}`, { instead: !!location.hash });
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
    this.sync();
  }
}
