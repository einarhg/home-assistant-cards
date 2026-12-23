// Delegated long press. Ignore nested buttons, cancel on scroll, and consume only
// the click belonging to the gesture. A horizontal drag can take over a row.
interface HoldOptions {
  ignore?: string;
  /** `x`: where the finger went down, which may be well before the first event of the drag. */
  drag?(element: HTMLElement, event: PointerEvent, x: number): void;
  delay?: number;
}

interface Press {
  el: HTMLElement;
  x: number;
  y: number;
  id: number;
  timer: ReturnType<typeof setTimeout>;
}

export function bindHold(
  root: Pick<Node, 'addEventListener' | 'contains'>, selector: string,
  hold: (element: HTMLElement) => void, { ignore, drag, delay = 550 }: HoldOptions = {},
) {
  let press: Press | null = null;
  let consumed: HTMLElement | null = null;
  const stop = () => {
    clearTimeout(press?.timer);
    press = null;
  };
  const match = (e: Event) => {
    const target = e.target as Element | null;
    if (!target?.closest || (ignore && target.closest(ignore))) return null;
    return target.closest<HTMLElement>(selector);
  };
  const listen = (name: string, handler: (e: PointerEvent) => void) => {
    root.addEventListener(name, (event) => {
      // The browser dispatches PointerEvent for these event types.
      if ('pointerId' in event) handler(event as PointerEvent);
    }, true);
  };
  listen('pointerdown', (e) => {
    if (e.isPrimary === false || e.button !== 0) return;
    stop();
    consumed = null;
    const el = match(e);
    if (!el) return;
    const timer = setTimeout(() => {
      stop();
      if (!el.isConnected) return;
      consumed = el;
      hold(el);
    }, delay);
    press = { el, x: e.clientX, y: e.clientY, id: e.pointerId, timer };
  });
  listen('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { el, x, y } = press;
    const dx = Math.abs(e.clientX - x);
    const dy = Math.abs(e.clientY - y);
    if (Math.max(dx, dy) < 8) return;
    stop();
    consumed = el;
    if (drag && dx > dy) drag(el, e, x);
  });
  const end = (e: PointerEvent) => {
    if (press?.id === e.pointerId) stop();
  };
  listen('pointerup', end);
  listen('pointercancel', end);
  listen('pointerleave', (e) => {
    if (press && !root.contains(e.relatedTarget instanceof Node ? e.relatedTarget : null)) end(e);
  });
  root.addEventListener('contextmenu', (e) => {
    const el = match(e);
    if (!el) return;
    e.preventDefault();
    // Touch can also emit contextmenu during a timed hold.
    if (!('button' in e) || e.button !== 2 || ('pointerType' in e && e.pointerType === 'touch')) return;
    stop();
    hold(el);
  }, true);
  root.addEventListener('click', (e) => {
    if (!consumed || !consumed.contains(e.target as Node | null)) return;
    consumed = null;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
