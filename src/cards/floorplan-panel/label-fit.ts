// Measures the labels and buttons on the plan, and makes room where they collide or there are too many (features/floorplan/label-room.ts).
// What it changes are rules by ID at the end of the card's style, so the parts that draw them don't have to know.

import { makeRoom } from '../../features/floorplan/label-room.ts';
import type { Space } from '../../features/floorplan/label-room.ts';

/** A badge that says nothing but what its device is, and that all is well. Its room has it too, unless it is marked as alone. */
const QUIET = ':is(.bd:not(.warn,.bad,.act,.hot,.wait),.spk:not(.on,.paused)):not([data-alone])';

export class LabelFit {
  private readonly root: ShadowRoot;
  /** What was measured last, the style that has the result, and how many rules that is. */
  private last: { sizes?: string; sheet?: CSSStyleSheet; rules: number } = { rules: 0 };

  constructor(root: ShadowRoot) {
    this.root = root;
  }

  /**
   * Measures only when something has another size or place than the last time. A plan that turns moves everything at the same scale.
   * `scale`: of the plan. `reading`: the view is about the rooms' readings, so a label with room for one line keeps that and not the name.
   */
  fit(scale: string, reading: boolean) {
    const { root } = this;
    const sheet = root.querySelector('style')?.sheet;
    if (!sheet) return;
    const labels = [...root.querySelectorAll<HTMLElement>('.rchip')];
    const buttons = [...root.querySelectorAll<HTMLElement>('.over>:is(.bd,.spk,.fx)')];
    // Digits are all as wide, so a reading that changes keeps its size.
    const letters = labels[0] && getComputedStyle(labels[0].querySelector('.n')!).fontSize;
    const sizes = [scale, root.host.clientWidth, root.host.className, reading, letters,
      ...[...labels, ...buttons].map((el) => `${el.id} ${el.className} ${el.style.left} ${el.style.top} ${el.textContent?.length}`)].join();
    const { last } = this;
    if (sizes === last.sizes && sheet === last.sheet) return;
    if (sheet === last.sheet) while (last.rules--) sheet.deleteRule(sheet.cssRules.length - 1);
    const before = sheet.cssRules.length;

    const spot = (el: HTMLElement) => ({ id: el.id, x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight });
    const room = makeRoom(labels.filter((el) => el.offsetWidth).map((el) => {
      const [name, value] = [el.querySelector<HTMLElement>('.n')!, el.querySelector<HTMLElement>('.v')!];
      const box = spot(el);
      const two = value.offsetWidth > 0;
      const [kept, other] = reading && two ? [value, name] : [name, value];
      const short = two ? { w: box.w - Math.max(0, other.offsetWidth - kept.offsetWidth), h: box.h - other.offsetHeight } : undefined;
      const dot = el.querySelector<HTMLElement>('.dot');
      const mark = dot?.offsetWidth ? dot.offsetWidth + parseFloat(getComputedStyle(dot).marginRight) : 0;
      return { ...box, short, mark, letters: parseFloat(getComputedStyle(kept).fontSize) };
    }), buttons.filter((el) => el.offsetWidth).map((el) => ({ ...spot(el), quiet: el.matches(QUIET) })), this.space());

    const rule = (id: string, inside: string, css: string) => sheet.insertRule(`#${CSS.escape(id)}${inside}{${css}}`, sheet.cssRules.length);
    for (const id of room.short) rule(id, reading ? ' .n' : ' .v', 'display:none');
    room.smaller.forEach((part, id) => rule(id, '', `transform:translate(-50%,-50%) scale(${part.toFixed(3)})`));
    room.aside.forEach(([x, y], id) => rule(id, '', `translate:${x.toFixed(1)}px ${y.toFixed(1)}px`));
    for (const id of room.hidden) rule(id, '', 'display:none!important');
    this.last = { sizes, sheet, rules: sheet.cssRules.length - before };
  }

  /**
   * The edges of the screen, where the plan reaches from one to the other. And on Home, how large the plan is: the other tabs only draw what
   * they are about.
   */
  private space(): Space {
    const { host } = this.root;
    const plan = this.root.getElementById('plan')!;
    const [screen, own] = [host.getBoundingClientRect(), plan.getBoundingClientRect()];
    return {
      ...(host.matches('.isport,.stacked') && { left: screen.left - own.left, right: screen.right - own.left }),
      ...(!host.matches('.lights,.climate,.chores') && { area: plan.offsetWidth * plan.offsetHeight }),
    };
  }
}
