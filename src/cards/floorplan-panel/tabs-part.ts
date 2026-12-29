// The tabs in the top bar; on a narrow phone they are a bar along the bottom edge. All of them are the plan: what it shows, the
// side panel and what a tap on a room does change. The open tab is in the address (#chores), so a link or a reload keeps it and
// Back returns to Home. Something open on Home has an address too, so that Back closes it and stays on the map.

import type { Word } from '../../core/languages.ts';
import { dashboardNow } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { HomeMap } from './card.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { DEVICE_TABS, TABS } from '../../home/settings.ts';
import type { Tab } from '../../home/settings.ts';
import { draw, html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';

const LOOK: Record<Tab, { name: Word; icon: string }> = {
  home: { name: 'Home [tab]', icon: 'floor-plan' },
  lights: { name: 'Lights', icon: 'lightbulb-outline' },
  climate: { name: 'Climate', icon: 'thermometer' },
  chores: { name: 'Chores', icon: 'robot-vacuum' },
  security: { name: 'Security', icon: 'shield-home-outline' },
  energy: { name: 'Energy', icon: 'home-lightning-bolt-outline' },
};

/** The ones that a home has without picking any. */
const USUAL = TABS.filter((tab) => !DEVICE_TABS.some((one) => one === tab));

/** The tabs this home picked, or else the usual ones, as far as it has something for them. Security and Energy say themselves what is missing. */
export function tabsOf(home: Home) {
  const has: Record<Tab, boolean> = {
    home: true,
    lights: home.lit.length > 0 || home.floors.some((floor) => floor.rooms.some((room) => room.lamps.length)),
    climate: home.rooms.some((room) => room.climate || room.temperature || room.humidity),
    chores: devicesOf(home, 'vacuum').length + devicesOf(home, 'appliance').length > 0,
    security: true, energy: true,
  };
  return (home.tabs ?? USUAL).filter((tab) => has[tab]);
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

/** The summary in the top bar has at least so many pixels, and enough for a sentence where names and symbols are side by side. The usual four tabs leave
 *  it more on every screen. */
const LEAST_SUMMARY = 110, SENTENCE = 230, WIDE = 1060;

export class TabsPart {
  card: HomeMap;
  tab: Tab = 'home';
  private dashboard = '';
  /** What the address was last. */
  private hash = '';
  /** Back closed one step of what is open, and the browser is on its way forward again to the entry that this has. */
  private returning = false;

  constructor(card: HomeMap) {
    this.card = card;
  }

  connect() {
    this.dashboard = dashboardNow();
    window.addEventListener('popstate', this.follow);
    window.addEventListener('location-changed', this.follow);
    document.addEventListener('keydown', this.onKey);
    this.follow();
  }

  disconnect() {
    window.removeEventListener('popstate', this.follow);
    window.removeEventListener('location-changed', this.follow);
    document.removeEventListener('keydown', this.onKey);
    this.returning = false;
    this.dashboard = '';
  }

  /** Shows the tab in the address, unless the address is already another dashboard's. Back first closes what lies over the tab. */
  private follow = (ev?: Event) => {
    if (dashboardNow() !== this.dashboard) return;
    const { card, first, hash } = this;
    if (ev && ev.type !== 'popstate') card.status.close(); // a link in the window leads to this map
    const tab = tabsOf(card.home).find((one) => '#' + one === location.hash) ?? first;
    const back = ev?.type === 'popstate' && location.hash !== hash;
    if (ev?.type === 'popstate') this.returning = false;
    // Back to its own address: from something open, or from the entry that something open has left.
    const own = tab === first && this.tab === first;
    if (back && (own ? !location.hash : tab !== this.tab) && this.closeStep(own)) return;
    this.hash = location.hash;
    if (!back || !own) this.show(tab);
    else if (!location.hash && hash === SPARE) history.back();
  };

  /**
   * Closes a step of what is open. False when nothing was. While more is open, or the tab isn't the first, the browser goes forward again to
   * the entry that it left. A new entry in its place would be one that Chrome's Back button skips, and with it the map.
   */
  private closeStep(own: boolean) {
    const { card } = this;
    this.returning = true;
    const closed = card.closeTop();
    if (closed && (!own || card.isOpen)) {
      history.forward();
      return true;
    }
    this.returning = false;
    if (!closed) return false;
    this.hash = location.hash;
    card.redraw();
    return true;
  }

  /** Escape closes the same as Back, but a dialog first: the card's own, or one of Home Assistant's over it. */
  private onKey = (ev: KeyboardEvent) => {
    const { card } = this, path = ev.composedPath();
    if (ev.key !== 'Escape' || ev.defaultPrevented || !(path.includes(card) || path[0] === document.body)) return;
    if (card.shadowRoot.querySelector('dialog[open]:not(.status)') || !card.closeTop()) return;
    ev.preventDefault(); // the browser would close the whole window, and not a step of it
    card.redraw();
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
    if (this.returning || !this.card.isConnected || dashboardNow() !== this.dashboard || this.tab !== this.first) return;
    const { hash } = location, { isOpen } = this.card;
    if (isOpen && hash !== OPEN) this.goTo(OPEN, { instead: hash === SPARE });
    else if (!isOpen && hash === OPEN) this.goTo(SPARE, { instead: true });
  }

  /** The styles go by the tab that is open. */
  mark() {
    for (const tab of TABS) if (tab !== 'home') this.card.classList.toggle(tab, tab === this.tab);
  }

  /**
   * With many tabs or large text there isn't room for every name, on a phone beside each other and in the top bar beside the summary. First each
   * tab is as narrow as its own name, and then only the open one keeps its name, and the others are symbols. On the smallest phones that name is
   * as large as there is room for.
   */
  fit() {
    const { shadowRoot: root } = this.card, sum = root.getElementById('sum');
    for (const nav of root.querySelectorAll<HTMLElement>('.panels')) {
      nav.classList.remove('snug', 'signs');
      nav.style.removeProperty('--fit');
      if (!nav.clientWidth) continue;
      const names = [...nav.children].map((button) => ({ button, name: button.querySelector('span')! }));
      const isFull = (least: number) => names.some(({ button, name }) => name.getBoundingClientRect().width > button.clientWidth)
        || !nav.matches('.low') && (sum?.clientWidth ?? 0) < least;
      if (isFull(this.card.clientWidth > WIDE ? SENTENCE : LEAST_SUMMARY)) nav.classList.add('snug');
      if (isFull(LEAST_SUMMARY)) nav.classList.add('signs');
      const { scrollWidth: needs = 0, clientWidth: has = 0 } = nav.querySelector('[aria-current] span') ?? {};
      if (has && needs > has) nav.style.setProperty('--fit', String(Math.floor(98 * has / needs) / 100));
    }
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
    if (tab === 'lights') this.card.lights.hint();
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
