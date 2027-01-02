// Buttons that take two taps, because one by mistake would do too much.

import { say } from '../core/say.ts';
import { html } from './html.ts';
import type { Attributes } from './html.ts';

/** So long a button waits for a second press that isn't a finger's or a mouse's. */
const SLOWLY = 20_000;

/** What `armed` is while a button waits. `meaning`: what its second tap would do, for a button that may do something else by then. */
export const armedKey = (button: string, meaning = '') => (meaning ? `${button} › ${meaning}` : button);

/**
 * The first tap arms the button for a few seconds (the card shows "Tap again"); a second tap on the same button confirms. A tap
 * anywhere else in `root` disarms it: whoever did something else meanwhile doesn't expect the next tap to confirm. Neither does whoever
 * armed "off" on something that somebody else has switched off since.
 */
export class ConfirmTap {
  armed: string | null;
  ms: number;
  onExpire: () => void;
  /** The last press came from a keyboard or a screen reader, where finding the button again takes longer. */
  private slowly = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  /** What was armed last, until its time is over: also when it was drawn anew as something else, and no longer waits. */
  private meant: { button: string; meaning: string | undefined } | undefined;

  /** `onExpire` runs when an armed button no longer waits (the card redraws to drop "Tap again"). */
  constructor(onExpire: () => void, { ms = 3000, root }: { ms?: number; root?: ShadowRoot } = {}) {
    this.armed = null;
    this.ms = ms;
    this.onExpire = onExpire;
    root?.addEventListener('keydown', (event) => {
      if (event instanceof KeyboardEvent && event.key === 'Escape' && this.armed) {
        this.clear();
        this.onExpire();
      }
    });
    // Before the tap does what it does: that may arm another button.
    root?.addEventListener('click', (event) => {
      const { target } = event;
      this.slowly = event.isTrusted && event instanceof MouseEvent && event.detail === 0;
      if (!this.armed || (target instanceof Element && target.closest('[data-armed]'))) return;
      this.armed = null;
      this.onExpire();
    }, { capture: true });
  }

  /** Returns true when this tap confirms the button, false when it only armed it. */
  tap(button: string, meaning = '') {
    const confirms = this.isArmed(button, meaning);
    this.clear();
    if (confirms) return true;
    this.armed = armedKey(button, meaning);
    this.meant = { button, meaning };
    this.timer = setTimeout(() => {
      this.clear();
      this.onExpire();
    }, this.slowly ? Math.max(this.ms, SLOWLY) : this.ms);
    return false;
  }

  /**
   * Whether a tap on a button sends what it means now. `twice`: only the second one. When it was armed for something else a moment ago, this is
   * the second tap for that, and does nothing: also when one tap would be enough by now.
   */
  go(button: string, meaning: string, twice: boolean) {
    if (this.isFor(button) && this.meant!.meaning !== meaning) {
      this.clear();
      return false;
    }
    return !twice || this.tap(button, meaning);
  }

  /**
   * Told at every drawing: what a button does now. If that isn't what it waits for, it no longer waits, also when it changes back a moment later:
   * whoever armed it has seen something else since.
   */
  settle(button: string, meaning: string) {
    if (!this.isFor(button) || this.meant!.meaning === meaning) return;
    this.armed = null;
    this.meant!.meaning = undefined;
  }

  isArmed(button: string, meaning = '') {
    return this.armed === armedKey(button, meaning);
  }

  /** This button was armed a moment ago, whatever it does now. */
  isFor(button: string) {
    return this.meant?.button === button;
  }

  /** Disarms without confirming (another button was used, or another view shows). */
  clear() {
    clearTimeout(this.timer);
    this.armed = null;
    this.meant = undefined;
  }
}

/** What marks the button that waits, and says to a screen reader what the second tap does. `always`: `name` says more than what is on the button. */
export const armedAttributes = (armed: boolean, name: string, always = false): Attributes =>
  (armed ? { 'data-armed': '', 'aria-label': say('Tap again: {name}', { name }) } : { 'data-armed': undefined, 'aria-label': always ? name : undefined });

/** Puts a message above the button that waits, where it would lie over it: whoever taps again has to see what they tap. */
export function clearOfWaiting(message: HTMLElement, root: ShadowRoot) {
  message.style.marginBottom = '';
  const waits = root.querySelector('[data-armed]')?.getBoundingClientRect();
  if (!waits) return;
  const { left, right, top, bottom } = message.getBoundingClientRect();
  const sliding = new DOMMatrix(getComputedStyle(message).transform).m42; // it comes up from below its place
  if (right <= waits.left || left >= waits.right || top - sliding >= waits.bottom || bottom - sliding <= waits.top) return;
  message.style.marginBottom = `${Math.ceil(bottom - sliding - waits.top) + 8}px`;
}

/**
 * The name of such a button, or "Tap again" in its place. It always has the room for both: if the button got another size, the ones
 * beside it would move, and the second tap would be on one of them.
 */
export function twoTapName(armed: boolean, name: string) {
  const again = say('Tap again');
  return html`<span class="taps" data-other=${armed ? name : again}><span>${armed ? again : name}</span></span>`;
}

export const twoTapCss = `
  .taps{display:inline-grid;place-items:center;text-align:center;min-width:0}
  .taps>span,.taps::after{grid-area:1/1;min-width:0}
  .taps::after{content:attr(data-other);visibility:hidden}
`;
