// The browser's Back in a card that has pages within its page. Each of them is one step from the page itself, or two from a list
// that it was picked in. Every step gets an entry in the browser's history, and Back goes to the step before it.

import { dashboardNow } from '../core/ha.ts';

const STEP = '#step-';
/** The step in the address. It isn't in history.state: Home Assistant's dialogs put their own there. */
const stepNow = () => (location.hash.startsWith(STEP) ? Number(location.hash.slice(STEP.length)) || 0 : 0);

export class Steps {
  /** The step of the entry that the browser is at. What was closed without Back leaves its entry, for the next that opens. */
  private at = 0;
  private dashboard = '';
  private readonly shown: () => number;
  private readonly goTo: (step: number) => boolean;

  /** `shown`: the step that the card shows, 0 for the page itself. `goTo` shows an earlier one, or says false to stay. */
  constructor(shown: () => number, goTo: (step: number) => boolean) {
    this.shown = shown;
    this.goTo = goTo;
  }

  start() {
    this.dashboard = dashboardNow();
    this.at = stepNow();
    window.addEventListener('popstate', this.follow);
    window.addEventListener('location-changed', this.follow);
  }

  stop() {
    window.removeEventListener('popstate', this.follow);
    window.removeEventListener('location-changed', this.follow);
  }

  /** The card was drawn: what has opened gets its entries. */
  sync() {
    if (dashboardNow() !== this.dashboard) return;
    while (this.at < this.shown()) history.pushState(null, '', `${location.pathname}${location.search}${STEP}${++this.at}`);
  }

  private follow = ({ type }: Event) => {
    if (dashboardNow() !== this.dashboard) return;
    const from = this.at, to = stepNow();
    if (type === 'popstate' && to < from && this.shown() > to) {
      // Until that is decided `at` stays: a drawing meanwhile must not add an entry. To stay, the browser goes forward again, because
      // a new entry in its place would be one that Chrome's Back button skips.
      if (this.goTo(to)) this.at = to;
      else history.go(from - to);
      return;
    }
    this.at = to;
    if (type !== 'popstate') this.sync();
    else if (to < from) history.back(); // what this entry was for is closed already: one Back always does something
  };
}
