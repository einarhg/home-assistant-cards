// A finger that rolls a little, or stays a little longer, still means the button it is on. A browser drops such a tap: it takes the finger for
// one that scrolls. So a finger that comes up on the button where it went down presses it, unless something did scroll.
// Screens that never scroll say so in their styles (`touch-action:none`), or the browser takes the finger away before it is up.

/** So far beside the button a finger may come up, in pixels. */
const BESIDE = 12;
/** The browser's own click comes right after the finger is up, or later when the screen is busy. */
const LATE = 1000;

interface Press { button: HTMLElement; id: number }

export function bindSureTaps(root: ShadowRoot) {
  let press: Press | null = null;
  /** Until then a click of the browser's own is one that this has made already. */
  let made = 0;
  const listen = (type: string, handler: (event: PointerEvent) => void) => root.addEventListener(type, (event) => {
    if (event instanceof PointerEvent && event.pointerType === 'touch') handler(event);
  }, true);
  listen('pointerdown', (event) => {
    made = 0;
    // Also one in a card within this one
    const button = event.isPrimary && event.composedPath().find((el) => el instanceof HTMLElement && el.matches('button,[role=button]'));
    press = button ? { button: button as HTMLElement, id: event.pointerId } : null;
  });
  listen('pointercancel', () => { press = null; });
  listen('pointerup', ({ pointerId, clientX: x, clientY: y }) => {
    const { button, id } = press ?? {};
    press = null;
    if (!button?.isConnected || id !== pointerId || button.matches(':disabled')) return;
    const { left, right, top, bottom } = button.getBoundingClientRect();
    if (x < left - BESIDE || x > right + BESIDE || y < top - BESIDE || y > bottom + BESIDE) return;
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, detail: 1, clientX: x, clientY: y }));
    made = Date.now() + LATE;
  });
  root.addEventListener('click', (event) => {
    if (!event.isTrusted || Date.now() > made) return;
    made = 0;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
}
