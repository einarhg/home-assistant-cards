// Measures the labels and buttons on the plan, and makes room where they collide or there are too many (features/floorplan/label-room.ts).
// What it changes are rules by ID after the card's style, so the parts that draw them don't have to know. They have a style of their own: a rule
// more in the card's would make the browser go through all of that again. On a cramped plan the labels are .cramped as well (plan-styles.ts).

import type { PlanModel } from './model.ts';
import { GAP, isCramped, makeRoom } from '../../features/floorplan/label-room.ts';
import type { Label, Space } from '../../features/floorplan/label-room.ts';
import type { Placed } from '../../features/floorplan/in-room.ts';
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

/** Somebody can tap it on this tab. */
function canTap(el: HTMLElement) {
  const { visibility, pointerEvents } = getComputedStyle(el);
  return el.offsetWidth > 0 && visibility !== 'hidden' && pointerEvents !== 'none';
}

/** The rules that make room for one state of the plan, what the plan itself is marked with, and how far around it each button takes a tap. */
interface Fitted { rules: readonly string[]; marks: readonly string[]; reach: ReadonlyMap<string, string> }
const MARKS = ['cramped', 'small'];
/** A mark on each button and no rule of its own (plan-styles.ts): the browser goes through the style of the whole page again for one rule more or less. */
function reachTo(buttons: readonly HTMLElement[], reach: Fitted['reach']) {
  for (const { id, dataset } of buttons) {
    const far = reach.get(id);
    if (dataset.reach === far) continue;
    if (far) dataset.reach = far;
    else delete dataset.reach;
  }
}
/** So many states are remembered: every tab, with a room open or not. */
const KEPT = 16;

/** What makeRoom has to know about a room, with its corners in pixels on the plan. */
export type RoomSpace = Pick<Label, 'outline' | 'outdoor'>;

export class LabelFit {
  private readonly root: ShadowRoot;
  /** What was measured last and on which plan, the style that has the result, and the result. */
  private last: { sizes?: string; over?: HTMLElement; sheet?: CSSStyleSheet; fitted?: Fitted } = {};
  /** What was found for each state of this plan. Measuring takes the browser longer than all else in a change of tabs. */
  private readonly known = new Map<string, Fitted>();

  /** Its own style, or the card's in a browser that can't add one. */
  private own: CSSStyleSheet | undefined;

  constructor(root: ShadowRoot) {
    this.root = root;
  }

  private get sheet() {
    const { root } = this;
    if (!this.own && 'adoptedStyleSheets' in root && 'replaceSync' in CSSStyleSheet.prototype) {
      this.own = new CSSStyleSheet();
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, this.own];
    }
    return this.own ?? root.querySelector('style')?.sheet;
  }

  onPlan(model: PlanModel, scale: string, reading: boolean) {
    const rooms = model.floor.rooms.map(({ outline, outdoor }) => ({
      outdoor, outline: outline.map((corner) => model.placeOnScreen(...corner)).map(([x, y]) => [x * Number(scale), y * Number(scale)] as const),
    }));
    this.fit(scale, rooms, reading);
  }

  /**
   * Measures only what it hasn't seen: something has another size or place than before. A plan that turns moves everything at the same scale.
   * `scale`: of the plan. `rooms`: in the order of their labels. `reading`: the view is about the rooms' readings, so a label with room for one
   * line keeps that and not the name.
   */
  fit(scale: string, rooms: readonly RoomSpace[], reading: boolean) {
    const { root, sheet } = this;
    const over = root.getElementById('over');
    if (!sheet || !over) return;
    const labels = [...root.querySelectorAll<HTMLElement>('.rchip')];
    const buttons = [...root.querySelectorAll<HTMLElement>('.over>:is(.bd,.spk,.fx)')];
    // Digits are all as wide, so a reading that changes keeps its size. Nothing here asks the browser for a size: that would lay out the whole page
    // before anything is known. The card's own style has all that follows from the size of the screen and of its text (screen-part.ts).
    const sizes = [scale, (root.host as HTMLElement).style.cssText, root.host.className, reading, document.fonts.status,
      ...[...labels, ...buttons].map((el) => `${el.id} ${el.className} ${el.style.left} ${el.style.top} ${el.textContent?.replace(/\d/g, '0')}`)].join();
    const { last } = this;
    const isHere = sheet === last.sheet && over === last.over, now = isHere ? last.fitted?.rules ?? [] : [];
    if (!isHere) this.known.clear();
    const seen = this.known.get(sizes);
    if (!seen || seen.rules.join() !== now.join()) {
      const old = sheet === last.sheet ? last.fitted?.rules.length ?? 0 : 0;
      for (let n = 0; n < old; n++) sheet.deleteRule(sheet.cssRules.length - 1);
      for (const text of seen?.rules ?? []) sheet.insertRule(text, sheet.cssRules.length);
    }
    if (seen) {
      for (const mark of MARKS) over.classList.toggle(mark, seen.marks.includes(mark));
      reachTo(buttons, seen.reach);
      this.last = { sizes, over, sheet, fitted: seen };
      return;
    }
    const before = sheet.cssRules.length;
    const rule = (selector: string, css: string) => sheet.insertRule(`${selector}{${css}}`, sheet.cssRules.length);
    const of = (id: string) => `#${CSS.escape(id)}`;

    over.classList.remove(...MARKS);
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
    const taps = buttons.filter(canTap).map(spot), named = new Set(shown.filter(canTap).map(({ id }) => id));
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
    // Each button takes a tap beside it, as far as that is nearer to it than to anything else. From what was measured above: reading it from the
    // page would lay all of it out once more, on every change of tabs.
    const boxAt = ({ x, y, w, h }: Placed) => ({ x: x - w / 2, y: y - h / 2, w, h });
    const drawn = taps.filter(({ id }) => room.places.has(id));
    const others = [...room.places].filter(([id]) => named.has(id)).map(([, place]) => boxAt(place));
    const reach = new Map(reachOf(drawn.map(({ id, w, h }) => boxAt({ ...room.places.get(id)!, w, h })), others)
      .flatMap((far, i) => (far ? [[drawn[i]!.id, String(far)] as const] : [])));
    reachTo(buttons, reach);
    const rules = [...sheet.cssRules].slice(before).map(({ cssText }) => cssText);
    if (this.known.size >= KEPT) this.known.delete(this.known.keys().next().value!);
    const fitted = { rules, marks: MARKS.filter((name) => over.classList.contains(name)), reach };
    this.known.set(sizes, fitted);
    this.last = { sizes, over, sheet, fitted };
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
