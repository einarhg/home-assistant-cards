// Measures the labels and buttons on the plan, and makes room where they collide or there are too many (features/floorplan/label-room.ts).
// What it changes are rules by ID at the end of the card's style, so the parts that draw them don't have to know. On a cramped plan the labels
// are .cramped as well (plan-styles.ts).

import type { PlanModel } from './model.ts';
import { GAP, isCramped, makeRoom } from '../../features/floorplan/label-room.ts';
import type { Label, Space } from '../../features/floorplan/label-room.ts';
import { reachOf } from '../../features/floorplan/reach.ts';

/** A badge that says nothing but what its device is, and that all is well. Its room has it too, unless it is marked as alone. */
const QUIET = ':is(.bd:not(.warn,.bad,.act,.hot,.wait),.spk:not(.on,.paused)):not([data-alone])';
/** What a label's box adds to its name. */
const BOX = 10;
/** A name or a caption in as many lines as it can have. */
const SPLIT = 'display:block;width:min-content;white-space:normal;text-align:center';

const spot = (el: HTMLElement) => ({ id: el.id, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
/** The two lines of a label: its room's name, and what the view says about the room. */
const linesOf = (el: HTMLElement) => [el.querySelector<HTMLElement>('.n')!, el.querySelector<HTMLElement>('.v')!] as const;
/** What a badge says below it. */
const captionOf = (badge: HTMLElement) => badge.querySelector<HTMLElement>('.lbl');
const lettersOf = (el: HTMLElement) => parseFloat(getComputedStyle(el).fontSize);
/** How wide the dot for somebody in the room is, while it is there. */
function markOf(el: HTMLElement) {
  const dot = el.querySelector<HTMLElement>('.dot');
  return dot?.offsetWidth ? dot.offsetWidth + parseFloat(getComputedStyle(dot).marginRight) : 0;
}
/** Its size without one of its lines. */
const without = (line: HTMLElement, kept: HTMLElement, { w, h }: { w: number; h: number }) =>
  ({ w: w - Math.max(0, line.offsetWidth - kept.offsetWidth), h: h - line.offsetHeight });

/** What makeRoom has to know about a room, with its corners in pixels on the plan. */
export type RoomSpace = Pick<Label, 'outline' | 'outdoor'>;

export class LabelFit {
  private readonly root: ShadowRoot;
  /** What was measured last and on which plan, the style that has the result, and how many rules that is. */
  private last: { sizes?: string; over?: HTMLElement; sheet?: CSSStyleSheet; rules: number } = { rules: 0 };

  constructor(root: ShadowRoot) {
    this.root = root;
  }

  onPlan(model: PlanModel, scale: string, reading: boolean) {
    const rooms = model.floor.rooms.map(({ outline, outdoor }) => ({
      outdoor, outline: outline.map((corner) => model.placeOnScreen(...corner)).map(([x, y]) => [x * Number(scale), y * Number(scale)] as const),
    }));
    this.fit(scale, rooms, reading);
  }

  /**
   * Measures only when something has another size or place than the last time. A plan that turns moves everything at the same scale.
   * `scale`: of the plan. `rooms`: in the order of their labels. `reading`: the view is about the rooms' readings, so a label with room for one
   * line keeps that and not the name.
   */
  fit(scale: string, rooms: readonly RoomSpace[], reading: boolean) {
    const { root } = this;
    const sheet = root.querySelector('style')?.sheet;
    const over = root.getElementById('over');
    if (!sheet || !over) return;
    const labels = [...root.querySelectorAll<HTMLElement>('.rchip')];
    const buttons = [...root.querySelectorAll<HTMLElement>('.over>:is(.bd,.spk,.fx)')];
    // Digits are all as wide, so a reading that changes keeps its size.
    const letters = labels[0] && lettersOf(linesOf(labels[0])[0]);
    const sizes = [scale, root.host.clientWidth, root.host.className, reading, letters,
      ...[...labels, ...buttons].map((el) => `${el.id} ${el.className} ${el.style.left} ${el.style.top} ${el.textContent?.length}`)].join();
    const { last } = this;
    if (sizes === last.sizes && over === last.over && sheet === last.sheet) return;
    if (sheet === last.sheet) while (last.rules--) sheet.deleteRule(sheet.cssRules.length - 1);
    const before = sheet.cssRules.length;
    const rule = (selector: string, css: string) => sheet.insertRule(`${selector}{${css}}`, sheet.cssRules.length);
    const of = (id: string) => `#${CSS.escape(id)}`;

    over.classList.remove('cramped', 'small');
    const shown = labels.filter((el) => el.offsetWidth);
    const roomOf = (el: HTMLElement) => rooms[labels.indexOf(el)];
    // By the names alone, so that the labels look the same on every tab.
    const names = () => shown.map((el) => {
      const [{ offsetWidth, offsetHeight }] = linesOf(el);
      return { ...spot(el), w: offsetWidth - markOf(el) + BOX, h: offsetHeight + BOX, ...roomOf(el) };
    });
    const reads = (el: HTMLElement) => reading && linesOf(el)[1].offsetWidth > 0;
    const space = this.space(), { left = -Infinity, right = Infinity } = space;
    // At the edge of the screen a caption takes more lines, before it moves its badge into the next room.
    for (const el of buttons) {
      const { x } = spot(el), half = (captionOf(el)?.offsetWidth ?? 0) / 2;
      if (half && (x - half < left + GAP || x + half > right - GAP)) rule(`${of(el.id)} .lbl`, SPLIT);
    }
    const spots = buttons.filter((el) => el.offsetWidth).map((el) => {
      const badge = spot(el), caption = captionOf(el);
      if (caption?.offsetWidth) {
        badge.w = Math.max(badge.w, caption.offsetWidth);
        badge.h += 2 * (caption.offsetHeight + 4);
      }
      // On a tab about devices all of them show.
      return { ...badge, quiet: el.matches(QUIET) && !(el.dataset.on && root.host.classList.contains(el.dataset.on)) };
    });
    const placed = () => makeRoom(shown.map((el): Label => {
      const [name, value] = linesOf(el);
      const [kept, other] = reads(el) ? [value, name] : [name, value];
      return { ...spot(el), short: value.offsetWidth ? without(other, kept, spot(el)) : undefined, mark: markOf(el), letters: lettersOf(kept), ...roomOf(el) };
    }), spots, space);
    let room = placed();
    const tooLarge = () => isCramped(names()) || room.smaller.size > 0;
    if (tooLarge()) {
      // On a phone and a tablet they are a little larger where all of them have the room for it.
      over.classList.add('small');
      room = placed();
    }
    if (tooLarge()) {
      // Each has one line and no box, and a name is measured split as well.
      const values = new Set(shown.filter(reads));
      over.classList.add('cramped');
      for (const el of shown) rule(`${of(el.id)} ${values.has(el) ? '.n' : '.v'}`, 'display:none');
      const whole = shown.map(spot);
      const split = rule('.rchip .n', SPLIT);
      room = makeRoom(shown.map((el, i): Label => {
        const [name, value] = linesOf(el);
        return { ...whole[i]!, split: { w: el.offsetWidth, h: el.offsetHeight }, letters: lettersOf(values.has(el) ? value : name), ...roomOf(el) };
      }), spots, space);
      sheet.deleteRule(split);
    }

    for (const id of room.short) rule(`${of(id)} ${reading ? '.n' : '.v'}`, 'display:none');
    for (const id of room.split) rule(`${of(id)} .n`, SPLIT);
    for (const { id } of shown) {
      const part = room.smaller.get(id), upright = room.upright.has(id);
      if (part || upright) rule(of(id), `transform:translate(-50%,-50%)${upright ? ' rotate(-90deg)' : ''}${part ? ` scale(${part.toFixed(3)})` : ''}`);
    }
    room.aside.forEach(([x, y], id) => rule(of(id), `translate:${x.toFixed(1)}px ${y.toFixed(1)}px`));
    for (const id of room.hidden) rule(of(id), 'display:none!important');
    // Each button takes a tap beside it, as far as that is nearer to it than to anything else.
    const canTap = (el: HTMLElement) => {
      const { visibility, pointerEvents } = getComputedStyle(el);
      return el.offsetWidth > 0 && visibility !== 'hidden' && pointerEvents !== 'none';
    };
    const boxOf = (el: HTMLElement) => { const { x, y, width: w, height: h } = el.getBoundingClientRect(); return { x, y, w, h }; };
    const taps = buttons.filter(canTap);
    reachOf(taps.map(boxOf), shown.filter(canTap).map(boxOf)).forEach((reach, i) => {
      if (reach) rule(`${of(taps[i]!.id)}::before`, `content:"";position:absolute;inset:-${reach}px`);
    });
    this.last = { sizes, over, sheet, rules: sheet.cssRules.length - before };
  }

  /**
   * The edges of the plan's place, where it reaches from one edge of the screen to the other, or to the floors' buttons beside it.
   * And on Home, how large the plan is: the other tabs only draw what they are about.
   */
  private space(): Space {
    const { host } = this.root;
    const plan = this.root.getElementById('plan')!;
    const [place, own] = [plan.parentElement!.getBoundingClientRect(), plan.getBoundingClientRect()];
    return {
      ...(host.matches('.isport,.stacked') && { left: place.left - own.left, right: place.right - own.left }),
      ...(!host.matches('.lights,.climate,.chores') && { area: plan.offsetWidth * plan.offsetHeight }),
    };
  }
}
