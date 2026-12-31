// What somebody does on the page: typing, pressing, opening a group, and dragging on a form's drawing. It says what that was, and the page
// decides what comes of it.

import { reveal } from './reveal.ts';
import { listenForSorting } from '../sorting.ts';
import type { FirstPage } from './first-page.ts';
import type { Drags, FormField } from '../form.ts';

interface Page {
  readonly shadowRoot: ShadowRoot;
  /** The drawing of the open form. */
  readonly drags: Drags | undefined;
  typed(field: FormField): void;
  /** A button of a form. */
  pressed(data: DOMStringMap): void;
  toggled(group: HTMLDetailsElement): void;
  /** Something was dragged, and is somewhere else now. */
  dragged(): void;
}
/** Between what the keyboard goes to and the edge, in pixels. */
const SPACE = 12;
const isField = (target: EventTarget | null): target is FormField =>
  target instanceof HTMLInputElement || target instanceof HTMLSelectElement || target instanceof HTMLTextAreaElement;

export function listen(page: Page, first: FirstPage) {
  const { shadowRoot: root } = page;
  listenForSorting(root, (data) => page.pressed(data));
  root.addEventListener('input', ({ target }) => {
    if (target instanceof HTMLInputElement && target.name === 'task-search') first.filter(root, target.value);
    else if (isField(target)) page.typed(target);
  });
  root.addEventListener('click', ({ target }) => {
    const button = target instanceof Element ? target.closest<HTMLElement | SVGElement>('[data-do]') : null;
    if (!button?.dataset.do) return;
    if (button.dataset.do === 'jump') return reveal(root, button.dataset.path ?? '', action => page.pressed(action));
    if (button.dataset.do === 'topic' && button.getAttribute('aria-expanded') === 'true'
      && getComputedStyle(button.lastElementChild!).display !== 'none') page.pressed({ do: 'topic', topic: '-' });
    else page.pressed(button.dataset);
  });
  // A group of texts is filled when it opens. That event doesn't bubble.
  root.addEventListener('toggle', ({ target }) => {
    if (!(target instanceof HTMLDetailsElement)) return;
    if (target.matches('.advanced') && root.contains(target)) first.advanced = target.open;
    else page.toggled(target);
  }, true);

  /** A finger is on something that can be dragged: the page doesn't scroll under it. */
  let held = false;
  /** The click that a browser sends after a drag is no tap. */
  let after = false;
  const on = (type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel', then: (ev: PointerEvent, drags: Drags) => void) =>
    root.addEventListener(type, (ev) => { if (ev instanceof PointerEvent && page.drags) then(ev, page.drags); });
  on('pointerdown', (ev, drags) => {
    after = false;
    held = drags.down(ev);
  });
  on('pointermove', (ev, drags) => { if (held && drags.move(ev)) page.dragged(); });
  const end = (ev: PointerEvent, drags: Drags) => {
    if (!held) return;
    held = false;
    after = drags.up(ev);
    if (after) page.dragged();
  };
  on('pointerup', end);
  on('pointercancel', end);
  root.addEventListener('click', (ev) => {
    if (after) ev.stopPropagation();
    after = false;
  }, true);
  // Not every browser brings all of what the keyboard goes to into sight, and Firefox nothing of a part of a drawing.
  root.addEventListener('focusin', ({ target }) => {
    if (target instanceof HTMLElement && target.matches('[data-do=f-choose]:focus-visible'))
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
    else if (target instanceof HTMLElement && target.matches('.scroll :focus-visible')) target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    const box = target instanceof SVGElement && target.matches(':focus-visible') && target.closest('.scroll');
    if (!box) return;
    const at = target.getBoundingClientRect(), { top, bottom } = box.getBoundingClientRect();
    box.scrollTop += Math.min(0, at.top - top - SPACE) + Math.max(0, at.bottom - bottom + SPACE);
  });
  // Safari on a phone doesn't know touch-action inside a drawing.
  root.addEventListener('touchmove', (ev) => { if (held && ev.cancelable) ev.preventDefault(); }, { passive: false });
  root.addEventListener('keydown', (ev) => {
    if (!(ev instanceof KeyboardEvent) || !page.drags?.key(ev)) return;
    ev.preventDefault(); // it would scroll the page
    page.dragged();
  });
}

/** "/" goes to the search from anywhere, Escape clears it, and the arrow goes to what it found. */
export function listenForSearch(root: ShadowRoot, first: FirstPage, act: (action: 'search' | 'clear-query') => void) {
  root.addEventListener('keydown', (event) => {
    if (!(event instanceof KeyboardEvent) || event.defaultPrevented || root.querySelector('dialog[open]')) return;
    const { target, key } = event, isSearch = target instanceof HTMLInputElement && target.name === 'task-search';
    if (key === '/' && !isField(target) && first.context) {
      event.preventDefault();
      act('search');
    } else if (isSearch && key === 'Escape' && first.query) {
      event.preventDefault();
      act('clear-query');
    } else if (isSearch && key === 'ArrowDown') {
      event.preventDefault();
      root.querySelector<HTMLElement>('.searching :is(select,button)')?.focus();
    }
  });
}
