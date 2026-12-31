// The order of a list in the settings: a handle beside each thing, to drag it to its place with a finger or a mouse. Whoever can't drag moves it with
// the arrow keys on its handle, or taps its handle and then the one of the place where it goes. A form hears of it as { do: 'sort', at, n, to }.

import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { px, SKY, SOFT, TINT } from '../../ui/styles.ts';

/** So far a finger may slip, in pixels, before a tap becomes a movement. */
const SLIPS = 4;
/** This near to the edge of what scrolls, in pixels, a dragged thing makes it scroll, so many of them at a time. */
const EDGE = 56, SPEED = 9;

/** The handle of thing `n` of `count` in the list `at`. Nothing where there is only one. What moves with it has `data-sorts=${at}`. */
export const sortHandle = (at: string, n: number, count: number, name: string): Html | '' => (count < 2 ? '' : html`<button class="sort"
  data-sort=${at} data-n=${n} aria-label=${say('Move {name}, {n} of {count}', { name, n: n + 1, count })}
  title=${say('Drag it to its place, or use the arrow keys')}>${haIcon('mdi:drag')}</button>`);

/** The list with the thing in place `n` in place `to`. */
export function sorted<T>(list: readonly T[], n: number, to: number): T[] {
  const next = list.slice();
  next.splice(to, 0, ...next.splice(n, 1));
  return next;
}

interface Box { top: number; bottom: number }
/** Where a thing goes that was moved by `by`, and how far each of the others makes room for it. Their boxes are in their order. */
export function placeFor(boxes: readonly Box[], n: number, by: number) {
  const { top, bottom } = boxes[n]!, middle = ({ top, bottom }: Box) => (top + bottom) / 2;
  let to = n;
  while (to < boxes.length - 1 && by > 0 && bottom + by > middle(boxes[to + 1]!)) to++;
  while (to > 0 && by < 0 && top + by < middle(boxes[to - 1]!)) to--;
  const up = n + 1 < boxes.length ? boxes[n + 1]!.top - top : 0, down = n ? bottom - boxes[n - 1]!.bottom : 0;
  return { to, others: boxes.map((_, i) => (i > n && i <= to ? -up : i < n && i >= to ? down : 0)) };
}

interface Held { handle: HTMLElement; pointer: number; x: number; y: number; last: number; going?: Going }
interface Going { items: HTMLElement[]; boxes: Box[]; n: number; to: number; start: number; from: number; scroller: HTMLElement | undefined; frame: number }

/** Takes care of every handle below `root`. `moved`: something has another place, and the form is to know. */
export function listenForSorting(root: ShadowRoot, moved: (data: DOMStringMap) => void) {
  let held: Held | undefined, picked: HTMLElement | undefined, after = false;
  const handleOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>('[data-sort]') : null);
  const itemsOf = (at: string) => [...root.querySelectorAll<HTMLElement>(`[data-sorts="${CSS.escape(at)}"]`)];
  const main = () => root.querySelector('main');

  const drop = () => {
    picked?.removeAttribute('aria-pressed');
    picked = undefined;
  };
  /** The thing goes to place `to`, and the keyboard with it. */
  const put = (at: string, n: number, to: number) => {
    drop();
    if (n === to || to < 0 || to >= itemsOf(at).length) return;
    moved({ do: 'sort', at, n: String(n), to: String(to) });
    const handle = root.querySelector<HTMLElement>(`[data-sort="${CSS.escape(at)}"][data-n="${to}"]`);
    handle?.focus({ preventScroll: true });
    handle?.scrollIntoView({ block: 'nearest' });
  };

  /** Before anything else on the page hears of it: the form would go back. Safari gives a button that is clicked no focus, so the key may be for the page. */
  const escape = (ev: KeyboardEvent) => {
    if (ev.key !== 'Escape') return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    end(false);
  };
  const begin = ({ handle }: Held): Going => {
    drop();
    window.addEventListener('keydown', escape, true);
    // What is open in a list is folded meanwhile (.sorting): it would be longer than all else in it.
    main()?.classList.add('sorting');
    const items = itemsOf(handle.dataset.sort!), n = items.findIndex((item) => item.contains(handle));
    const boxes = items.map((item) => { const { top, bottom } = item.getBoundingClientRect(); return { top, bottom }; });
    let scroller = handle.parentElement ?? undefined;
    while (scroller && !(scroller.scrollHeight > scroller.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(scroller).overflowY))) {
      scroller = scroller.parentElement ?? undefined;
    }
    items[n]!.classList.add('held');
    const { top, bottom } = handle.getBoundingClientRect();
    return { items, boxes, n, to: n, start: (top + bottom) / 2, from: scroller?.scrollTop ?? 0, scroller, frame: 0 };
  };
  const draw = ({ last, going }: Held) => {
    if (!going) return;
    const { items, boxes, n, start, from, scroller } = going, mine = boxes[n]!;
    const by = Math.max(boxes[0]!.top - mine.top, Math.min(boxes[boxes.length - 1]!.bottom - mine.bottom, last - start + (scroller?.scrollTop ?? 0) - from));
    const { to, others } = placeFor(boxes, n, by);
    going.to = to;
    items.forEach((item, i) => { item.style.transform = i === n ? `translateY(${by}px)` : others[i] ? `translateY(${others[i]}px)` : ''; });
  };
  const scroll = () => {
    const going = held?.going;
    if (!held || !going) return;
    const { scroller } = going, box = scroller?.getBoundingClientRect();
    // On a low screen the buttons that save lie over the end of what scrolls.
    const bottom = Math.min(box?.bottom ?? 0, root.querySelector('.save')?.getBoundingClientRect().top ?? Infinity);
    const way = !box ? 0 : held.last < box.top + EDGE ? -1 : held.last > bottom - EDGE ? 1 : 0;
    if (scroller && way) {
      const before = scroller.scrollTop;
      scroller.scrollTop += way * SPEED;
      if (scroller.scrollTop !== before) draw(held);
    }
    going.frame = requestAnimationFrame(scroll);
  };
  const end = (counts: boolean) => {
    const { handle, going } = held ?? {};
    held = undefined;
    if (!handle || !going) return;
    cancelAnimationFrame(going.frame);
    window.removeEventListener('keydown', escape, true);
    after = true;
    main()?.classList.remove('sorting');
    for (const item of going.items) {
      item.classList.remove('held');
      item.style.transform = '';
    }
    if (counts) put(handle.dataset.sort!, going.n, going.to);
  };

  root.addEventListener('pointerdown', (ev) => {
    after = false;
    const handle = handleOf(ev.target);
    if (!handle || !(ev instanceof PointerEvent) || !ev.isPrimary || ev.button) return;
    held = { handle, pointer: ev.pointerId, x: ev.clientX, y: ev.clientY, last: ev.clientY };
  });
  root.addEventListener('pointermove', (ev) => {
    if (!(ev instanceof PointerEvent) || held?.pointer !== ev.pointerId) return;
    held.last = ev.clientY;
    if (!held.going) {
      if (Math.hypot(ev.clientX - held.x, ev.clientY - held.y) < SLIPS) return;
      held.handle.setPointerCapture(ev.pointerId);
      held.going = begin(held);
      held.going.frame = requestAnimationFrame(scroll);
    }
    draw(held);
  });
  root.addEventListener('pointerup', (ev) => { if (ev instanceof PointerEvent && held?.pointer === ev.pointerId) end(true); });
  root.addEventListener('pointercancel', (ev) => { if (ev instanceof PointerEvent && held?.pointer === ev.pointerId) end(false); });
  root.addEventListener('click', (ev) => {
    // The click that a browser sends after a drag is no tap.
    if (after) {
      after = false;
      ev.stopPropagation();
      return;
    }
    const handle = handleOf(ev.target);
    if (!handle) return drop();
    const { sort: at, n } = handle.dataset, before = picked;
    if (before && before !== handle && before.dataset.sort === at) return put(at!, Number(before.dataset.n), Number(n));
    drop();
    if (before === handle) return;
    picked = handle;
    handle.setAttribute('aria-pressed', 'true');
  }, true);
  root.addEventListener('keydown', (ev) => {
    if (!(ev instanceof KeyboardEvent)) return;
    if (ev.key === 'Escape' && picked) {
      ev.preventDefault(); // and not the way back from the form
      return drop();
    }
    const way = { ArrowUp: -1, ArrowDown: 1 }[ev.key], handle = way && handleOf(ev.target);
    if (!handle || ev.altKey || ev.ctrlKey || ev.metaKey) return;
    ev.preventDefault(); // it would scroll the page
    put(handle.dataset.sort!, Number(handle.dataset.n), Number(handle.dataset.n) + way);
  }, true);
}

export const sortingCss = `
  .sort{-webkit-appearance:none;appearance:none;flex:none;display:grid;place-items:center;width:max(44px,${px(44)});height:max(44px,${px(44)});
    margin:0;padding:0;border:0;border-radius:50%;background:none;color:${SOFT};--mdc-icon-size:${px(22)};touch-action:none;cursor:grab}
  .sort[aria-pressed=true]{color:${SKY};${TINT}}
  .sorting,.sorting *{cursor:grabbing!important;user-select:none;-webkit-user-select:none}
  .sorting [data-sorts]{transition:transform .16s}
  .sorting [data-sorts].held{transition:none;position:relative;z-index:3;border-radius:14px;box-shadow:0 8px 22px #04081499;background:#1c3049}
  .sorting :is(.item>:not(.lead),.picker-list .part){display:none}
  @media(prefers-reduced-motion:reduce){.sorting [data-sorts]{transition:none}}
`;
