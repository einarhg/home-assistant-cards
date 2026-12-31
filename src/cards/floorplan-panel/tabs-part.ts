// The tabs in the top bar; on a narrow phone they are a bar along the bottom edge. All of them are the plan: what it shows, the
// side panel and what a tap on a room does change. The open tab is in the address (#chores), so a link or a reload keeps it and
// Back returns to Home. Something open on Home has an address too, so that Back closes it and stays on the map.

import type { Word } from '../../core/languages.ts';
import { dashboardNow } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { HomeMap } from './card.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { tabsOf } from '../../home/tabs.ts';
import { TABS } from '../../home/settings.ts';
import type { Tab } from '../../home/settings.ts';
import { draw, html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { BOTTOM_EDGE, TOP_EDGE } from '../../ui/styles.ts';

const LOOK: Record<Tab, { name: Word; icon: string }> = {
  home: { name: 'Home [tab]', icon: 'floor-plan' },
  lights: { name: 'Lights', icon: 'lightbulb-outline' },
  climate: { name: 'Climate', icon: 'thermometer' },
  chores: { name: 'Chores', icon: 'robot-vacuum' },
  security: { name: 'Security', icon: 'shield-home-outline' },
  energy: { name: 'Energy', icon: 'home-lightning-bolt-outline' },
};

const iconOf = (home: Home, tab: string) => home.collections?.find(({ id }) => id === tab)?.icon
  ?? (!TABS.some((one) => one === tab) ? 'mdi:view-grid'
    : `mdi:${tab === 'chores' && !devicesOf(home, 'vacuum').length ? 'washing-machine' : LOOK[tab as Tab].icon}`);
const nameOf = (home: Home, tab: string) => home.collections?.find(({ id }) => id === tab)?.name ?? say(LOOK[tab as Tab].name);

/** The tabs, and behind them the way to those that don't fit. `fit` says which that are. */
const tabsHtml = (home: Home, open: string) => html`${tabsOf(home).map((tab) =>
  html`<button data-tab=${tab} aria-current=${tab === open ? 'page' : nothing}>${haIcon(iconOf(home, tab))}<span>${nameOf(home, tab)}</span></button>`)}
  <button data-moretabs="" aria-haspopup="dialog" hidden>${haIcon('mdi:dots-horizontal')}<span>${say('More')}</span></button>`;

/**
 * The address of the first tab while something is open on it, and once that was closed without Back. The entry in the browser's history stays
 * then, for the next thing that opens. There is never more than one, and Back goes past an empty one.
 */
const OPEN = '#open', SPARE = '#home';

/** The summary in the top bar has at least so many pixels, and enough for a sentence where names and symbols are side by side. The usual four tabs leave
 *  it more on every screen. */
const LEAST_SUMMARY = 110, SENTENCE = 230, WIDE = 1060;
/** How far the menu behind More is from the edges of the screen, and from its button, and how much width it has at least. */
const MARGIN = 8, APART = 10, ROOM = 300;

export class TabsPart {
  card: HomeMap;
  tab: string = 'home';
  /** The open tab is about devices, with all they say: Security, Energy, or one that the home has made. */
  get listsDevices() { return !['home', 'lights', 'climate', 'chores'].includes(this.tab); }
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
  private get first(): string {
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
    this.card.classList.toggle('collection', !!this.card.home.collections?.some(c => c.id === this.tab));
    for (const tab of TABS) if (tab !== 'home') this.card.classList.toggle(tab, tab === this.tab);
  }

  /**
   * With many tabs or large text there isn't room for every name, on a phone beside each other and in the top bar beside the summary. First each
   * tab is as narrow as its own name. Then the last ones go behind More, as few as it takes, and never the open one. Each that shows keeps its
   * name. On the smallest phones the open one's is as large as there is room for, and cut short before it can't be read. Then More has it whole.
   */
  fit() {
    const { shadowRoot: root } = this.card, sum = root.getElementById('sum');
    for (const nav of root.querySelectorAll<HTMLElement>('.panels')) {
      const tabs = [...nav.querySelectorAll<HTMLElement>('[data-tab]')], more = nav.querySelector<HTMLElement>('[data-moretabs]');
      if (!more) continue;
      nav.classList.remove('snug');
      nav.style.removeProperty('--fit');
      more.hidden = true;
      for (const tab of tabs) tab.hidden = false;
      if (!nav.clientWidth) continue;
      /** A symbol and its name, beside each other or one above the other, are wider than their place. */
      const isCut = (button: HTMLElement) => {
        const parts = Array.from(button.children, (part) => part.getBoundingClientRect());
        return Math.max(...parts.map(({ right }) => right)) - Math.min(...parts.map(({ left }) => left)) > button.clientWidth + 0.5;
      };
      const isFull = (least: number) => [...tabs, more].some((button) => !button.hidden && isCut(button))
        || nav.scrollWidth > nav.clientWidth + 1 || !nav.matches('.low') && (sum?.clientWidth ?? 0) < least;
      if (isFull(this.card.clientWidth > WIDE ? SENTENCE : LEAST_SUMMARY)) nav.classList.add('snug');
      const open = tabs.findIndex((tab) => tab.hasAttribute('aria-current'));
      for (let n = tabs.length - 1; n > 0 && isFull(LEAST_SUMMARY); n--) {
        more.hidden = false;
        tabs.forEach((tab, i) => { tab.hidden = i !== open && i >= (open < n ? n : n - 1); });
      }
      const { scrollWidth: needs = 0, clientWidth: has = 0 } = nav.querySelector('[aria-current] span') ?? {};
      if (has && needs > has) nav.style.setProperty('--fit', String(Math.floor(98 * has / needs) / 100));
    }
    this.followMore();
  }

  private get menu() { return this.card.shadowRoot.querySelector<HTMLDialogElement>('dialog.more-tabs'); }

  /** What the menu behind More has, in the order of the home: the tabs without room, and the open one where the bar can't show its whole name. */
  private behind(nav: Element | null | undefined) {
    return [...nav?.querySelectorAll<HTMLElement>('[data-tab]') ?? []].filter((tab) => {
      const name = tab.querySelector('span');
      return tab.hidden || (tab.hasAttribute('aria-current') && !!name && name.scrollWidth > name.clientWidth + 1);
    }).map((tab) => tab.dataset.tab!);
  }

  /** Opens it beside the button that `from` is. */
  openMore(from: Element) {
    const dialog = this.menu, tabs = this.behind(from.closest('.panels'));
    if (!dialog || !tabs.length) return;
    this.drawMore(dialog, from, tabs);
    dialog.onclick = ({ target }) => { if (target === dialog) dialog.close(); }; // beside the menu
    dialog.onclose = this.giveBack;
    dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector('button')?.focus();
  }

  private drawMore(dialog: HTMLDialogElement, from: Element, tabs: readonly string[]) {
    const { home } = this.card;
    draw(html`<div class="pick column">${tabs.map((tab) => html`<button data-tab=${tab} aria-current=${tab === this.tab ? 'page' : nothing}>
      ${haIcon(iconOf(home, tab))}<span>${nameOf(home, tab)}</span></button>`)}</div>`, dialog);
    // On the side of the button that has more room, and never larger than that: then its list scrolls.
    const { top, bottom, right } = from.getBoundingClientRect(), isAbove = top > innerHeight - bottom, { style } = dialog;
    const [side, other, room, edge] = isAbove ? ['bottom', 'top', top, TOP_EDGE] as const : ['top', 'bottom', innerHeight - bottom, BOTTOM_EDGE] as const;
    style[side] = `${(isAbove ? innerHeight - top : bottom) + APART}px`;
    style[other] = 'auto';
    style.maxHeight = `calc(${room - APART - MARGIN}px - ${edge})`;
    // It ends where its button does, as long as that leaves it room for a name.
    const end = Math.max(MARGIN, Math.min(innerWidth - right, innerWidth - MARGIN - ROOM));
    style.right = `${end}px`;
    style.maxWidth = `${innerWidth - end - MARGIN}px`;
  }

  /** The screen or the tabs have changed while it is open. Without anything to show it goes, and the keyboard is on the open tab. */
  private followMore() {
    const { menu } = this;
    if (!menu?.open) return;
    const from = [...this.card.shadowRoot.querySelectorAll<HTMLElement>('.panels [data-moretabs]')].find((button) => button.offsetWidth);
    const tabs = this.behind(from?.closest('.panels'));
    if (!from || !tabs.length) return menu.close();
    // The keyboard stays with its tab, which may be in another place of the list now.
    const { activeElement: active } = this.card.shadowRoot;
    const at = active instanceof HTMLElement && menu.contains(active) ? active.dataset.tab : undefined;
    this.drawMore(menu, from, tabs);
    if (at) (menu.querySelector<HTMLElement>(`[data-tab="${CSS.escape(at)}"]`) ?? menu.querySelector('button'))?.focus();
  }

  /**
   * The menu has closed. The browser gives the keyboard back to the button that opened it, which may be in the bar that no longer shows. Then it goes to
   * the one that does, or to the open tab. Never away from something that shows.
   */
  private giveBack = () => {
    const { card, card: { shadowRoot: root } } = this;
    let at = document.activeElement;
    while (at?.shadowRoot?.activeElement) at = at.shadowRoot.activeElement;
    const isNowhere = !at || at === document.body || at === card || at.shadowRoot?.contains(card) || (root.contains(at) && !(at as HTMLElement).offsetWidth);
    if (!card.isConnected || !isNowhere) return;
    const button = [...root.querySelectorAll<HTMLElement>('.panels [data-moretabs]')].find((one) => one.offsetWidth);
    if (button) button.focus({ preventScroll: true });
    else this.focusOpen();
  };

  /** This home has the tab. */
  has(tab: string) {
    return tabsOf(this.card.home).includes(tab);
  }

  open(tab: string) {
    if (!this.has(tab)) return;
    const wasInMenu = !!this.menu?.open;
    this.menu?.close();
    if (tab === this.tab) {
      if (tab === 'home') this.card.clear();
      return;
    }
    // One step back from any tab is the first one, as it was with nothing open.
    this.goTo(tab === this.first ? SPARE : `#${tab}`, { instead: !!location.hash });
    this.show(tab);
    if (tab === 'lights') this.card.lights.hint();
    // The keyboard goes on from the tab, which shows now.
    if (wasInMenu) this.focusOpen();
  }

  private focusOpen() {
    const open = [...this.card.shadowRoot.querySelectorAll<HTMLElement>('.panels [aria-current]')].find((tab) => tab.offsetWidth);
    open?.focus({ preventScroll: true });
  }

  private show(tab: string) {
    if (tab === this.tab) return;
    this.menu?.close(); // Back leads to another tab
    this.tab = tab;
    this.card.showTab(tab);
  }

  draw() {
    const { card: { home, shadowRoot }, tab } = this;
    for (const nav of shadowRoot.querySelectorAll<HTMLElement>('.panels')) draw(tabsHtml(home, tab), nav);
    this.sync();
  }
}
