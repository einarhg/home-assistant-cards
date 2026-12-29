// A short highlight stays visible through a quick tap. Add to existing shadows
// without changing layout, hit targets, or the timing of the actual action.
const controls = [
  'button', '[role="button"]', '.chip:is([data-a],[data-act],[data-tap],[data-more],[data-alert],[data-dn])',
  '.lt[data-a]', '.rt[data-a]', '.rchip[data-room]', '.fx[data-fx]', '.bd', '.spk[data-act]',
].join(',');
const highlight = (fill: number, edge: number) =>
  `inset 0 0 0 1px rgba(255,255,255,${edge}), inset 0 0 0 100vmax rgba(255,255,255,${fill})`;

/** What says that it is a button and isn't a <button>: Enter and Space press it too, as the browser does for a real one. */
export function bindPressKeys(root: ShadowRoot) {
  root.addEventListener('keydown', (ev) => {
    // Native buttons synthesize clicks on every Enter repeat, even after a redraw.
    if (ev instanceof KeyboardEvent && ev.repeat && ev.key === 'Enter' && ev.target instanceof HTMLButtonElement
      && ev.target.matches('[data-armed],[data-action],[data-act=action],[data-act=go],[data-act=cleanup],[data-cl=go],[data-a=wstop],[data-a=wpower]'))
      ev.preventDefault();
    if (!(ev instanceof KeyboardEvent) || ev.repeat || !['Enter', ' '].includes(ev.key)) return;
    if (!(ev.target instanceof Element) || !ev.target.matches('[role=button]:not(button)')) return;
    ev.preventDefault(); // Space would scroll the page
    // A part of a drawing has no click() of its own.
    ev.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true }));
  });
}

export function bindPressFeedback(root: ShadowRoot) {
  const active = new WeakMap<Element, Animation>();
  function press(ev: Event) {
    const el = ev.target instanceof Element ? ev.target.closest(controls + ',input,select,[role="slider"]') : null;
    if (!el || el.matches('input,select,[role="slider"],:disabled,[aria-disabled="true"],.dis,.na')) return;
    active.get(el)?.cancel();
    const animation = el.animate([
      { boxShadow: highlight(.15, .32), offset: 0 },
      { boxShadow: highlight(.15, .32), offset: .22 },
      { boxShadow: highlight(0, 0) },
    ], { duration: 230, easing: 'ease-out', composite: 'add' });
    active.set(el, animation);
  }
  root.addEventListener('pointerdown', (ev) => {
    if (ev instanceof PointerEvent && ev.button === 0 && ev.isPrimary) press(ev);
  }, { capture: true, passive: true });
  // Keyboard and assistive activations have no preceding pointer press.
  root.addEventListener('click', (ev) => {
    if (ev instanceof MouseEvent && ev.detail === 0) press(ev);
  }, true);
}
