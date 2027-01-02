// Loads newer cards by itself. A page that stays open, on a wall or a phone, keeps the cards it started with. Home
// Assistant tells every page when its list of card files changes. When this file has another address there, the page loads
// again, once nobody has touched it for a minute. It waits while a card has something unsaved or a dashboard is being
// edited. Settings that these cards don't understand may be for the newer ones: then there is nothing to wait for.

import { stopSubscription } from '../core/ha.ts';
import type { HassConnection } from '../core/ha.ts';
import { isRecord } from '../home/rules.ts';
import { homeStore } from '../home/store.ts';

/** How long nobody has touched the page, and how often to look, in ms. */
export const UNTOUCHED = 60e3, LOOK = 5e3;
const LOADED_FOR = 'home-cards-loaded-for';

/** What it needs of the browser. */
export interface Page {
  /** The address that this file was loaded from. */
  own: string;
  /** Starts to notice touches, keys and the mouse. */
  watch(): void;
  /** For how long nobody has used the page, in ms. */
  untouched(): number;
  /** Somebody is changing a dashboard. */
  editing(): boolean;
  /** These cards don't understand the settings. */
  broken(): boolean;
  /** Home Assistant answers, and has the file. */
  has(address: string): Promise<boolean>;
  /** Keeps through a reload what it was for. False when the browser refuses. */
  remember(address: string): boolean;
  remembered(): string | null;
  reload(): void;
}

/** A card on the page. */
export interface Shown { readonly unsaved: boolean }

/** Somebody may have typed anything there. */
function addressOf(url: unknown, base: URL) {
  try { return new URL(String(url), base); } catch { return undefined; }
}

export class SelfUpdate {
  private page: Page;
  private cards = new Set<Shown>();
  private connection: HassConnection | undefined;
  private end: (() => void) | undefined;
  private newer: string | undefined;
  private timer: ReturnType<typeof setInterval> | undefined;
  private asking = false;

  constructor(page: Page) {
    this.page = page;
  }

  add(card: Shown) { this.cards.add(card); }
  remove(card: Shown) { this.cards.delete(card); }

  /** Called on every update by every card. The connection itself asks again after it was lost. */
  connect(connection: HassConnection | undefined) {
    if (!connection?.subscribeMessage || connection === this.connection) return;
    if (!this.connection) this.page.watch();
    this.connection = connection;
    // What the one before said, and what is asked because of it, no longer counts.
    clearInterval(this.timer);
    this.newer = undefined;
    this.asking = false;
    stopSubscription(this.end);
    this.end = undefined;
    // With card files listed in YAML there is nothing to listen to: the page then keeps its cards until somebody loads it.
    Promise.resolve(connection.subscribeMessage((changes) => {
      if (connection === this.connection) this.read(changes);
    }, { type: 'lovelace/resources/subscribe' })).then((end) => {
      if (connection === this.connection) this.end = end;
      else stopSubscription(end);
    }, () => {});
  }

  /** The whole list at first, then what changed. Files of other cards don't matter. */
  private read(changes: unknown) {
    const own = new URL(this.page.own);
    for (const change of Array.isArray(changes) ? changes : []) {
      if (!isRecord(change) || change.change_type === 'removed' || !isRecord(change.item)) continue;
      const address = addressOf(change.item.url, own);
      if (address?.pathname === own.pathname) this.found(address.href === own.href ? undefined : address.href);
    }
  }

  private found(newer: string | undefined) {
    clearInterval(this.timer);
    // It was loaded for this one already and got the old one again: once more wouldn't help.
    this.newer = newer === this.page.remembered() ? undefined : newer;
    if (!this.newer) return;
    this.timer = setInterval(() => void this.look(), LOOK);
    void this.look();
  }

  private ready() {
    const { cards, page } = this;
    if (!cards.size || page.editing() || [...cards].some((card) => card.unsaved)) return false;
    return page.broken() || page.untouched() >= UNTOUCHED;
  }

  private async look() {
    const { newer, page, connection } = this;
    if (!newer || this.asking || !this.ready()) return;
    this.asking = true;
    const there = await page.has(newer);
    if (connection !== this.connection) return;
    this.asking = false;
    if (!there || newer !== this.newer || !this.ready() || !page.remember(newer)) return;
    clearInterval(this.timer);
    page.reload();
  }
}

let touched = -Infinity;

const browser: Page = {
  own: import.meta.url,
  watch() {
    const now = () => { touched = Date.now(); };
    for (const kind of ['pointerdown', 'pointermove', 'keydown', 'wheel']) window.addEventListener(kind, now, { capture: true, passive: true });
  },
  untouched: () => Date.now() - touched,
  editing: () => new URLSearchParams(location.search).get('edit') === '1',
  broken: () => homeStore.trouble.kind === 'wrong',
  has: (address) => fetch(address).then(({ ok }) => ok, () => false),
  remember(address) {
    try {
      sessionStorage.setItem(LOADED_FOR, address);
      return true;
    } catch { return false; }
  },
  remembered() {
    try { return sessionStorage.getItem(LOADED_FOR); } catch { return null; }
  },
  reload: () => location.reload(),
};

/** One for the whole page: the cards share this file. */
export const selfUpdate = new SelfUpdate(browser);
