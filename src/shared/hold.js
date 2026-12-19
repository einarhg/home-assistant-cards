// Delegated long press. Ignore nested buttons, cancel on scroll, and consume only
// the click belonging to the gesture. A horizontal drag can take over a row.
export function bindHold(root, selector, hold, { ignore, drag, delay = 550 } = {}) {
  let press;
  let consumed;
  const stop = () => {
    clearTimeout(press?.timer);
    press = null;
  };
  const match = (e) => (!ignore || !e.target.closest(ignore)) && e.target.closest(selector);
  root.addEventListener('pointerdown', (e) => {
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
  }, true);
  root.addEventListener('pointermove', (e) => {
    if (!press || e.pointerId !== press.id) return;
    const { el, x, y } = press;
    const dx = Math.abs(e.clientX - x);
    const dy = Math.abs(e.clientY - y);
    if (Math.max(dx, dy) < 8) return;
    stop();
    consumed = el;
    if (drag && dx > dy) drag(el, e);
  }, true);
  const end = (e) => {
    if (press?.id === e.pointerId) stop();
  };
  root.addEventListener('pointerup', end, true);
  root.addEventListener('pointercancel', end, true);
  root.addEventListener('pointerleave', (e) => {
    if (press && !root.contains(e.relatedTarget)) end(e);
  }, true);
  root.addEventListener('contextmenu', (e) => {
    if (match(e)) e.preventDefault();
  }, true);
  root.addEventListener('click', (e) => {
    if (!consumed || !consumed.contains(e.target)) return;
    consumed = null;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);
}
