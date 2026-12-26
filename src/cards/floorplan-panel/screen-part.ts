// Fits the map to its screen: which layout it gets, how large the plan is and which way it lies, room for the labels on it, and where
// popups go.

import { barHeight, menuIsStuck } from '../../ui/menu.ts';
import { textScale } from '../../ui/text-size.ts';
import type { HomeMap } from './card.ts';
import { LabelFit } from './label-fit.ts';
import { floorsOnPanel, isTurned, layoutFor } from './layout.ts';
import { placeFloors } from './page.ts';

export class ScreenPart {
  card: HomeMap;
  private labels: LabelFit;
  private resizer: ResizeObserver | undefined;

  constructor(card: HomeMap) {
    this.card = card;
    this.labels = new LabelFit(card.shadowRoot);
  }

  private onResize = () => this.fitPlan();

  connect() {
    window.addEventListener('resize', this.onResize);
    if (!this.resizer) this.resizer = new ResizeObserver(() => this.fitPlan());
    this.resizer.observe(this.card);
  }

  disconnect() {
    window.removeEventListener('resize', this.onResize);
    if (this.resizer) this.resizer.disconnect();
  }

  /** Shows the button for Home Assistant's menu where nothing else opens it. */
  findMenu() {
    this.card.classList.toggle('stuck', menuIsStuck(this.card, this.card.hass));
  }

  /** Sizes the plan to the stage; rebuilds it when it has to lie the other way round. */
  fitPlan(force = false) {
    const { card } = this;
    const sr = card.shadowRoot;
    const stage = sr.getElementById('stage');
    const plan = sr.getElementById('plan');
    if (!stage || !plan) return;
    const { width } = card.getBoundingClientRect();
    const text = textScale(sr);
    const layout = layoutFor(width, text);
    card.style.setProperty('--text', String(text));
    this.findMenu();
    for (const [name, on] of Object.entries(layout)) card.classList.toggle(name, on);
    // Use layout coordinates so scrolling doesn't move the room panel or resize the plan.
    const top = stage.parentElement!.offsetTop;
    card.style.setProperty('--map-top', `${top}px`);
    const room = Math.max(240, (sr.getElementById('root')?.clientHeight ?? 0) - top - 12);
    card.style.setProperty('--stH', `${room}px`);
    const { view } = card.floor;
    const turned = isTurned(layout, view, card.home.floors, stage.clientWidth, stage.clientHeight);
    const [pw, ph] = turned ? [view.h, view.w] : [view.w, view.h];
    card.classList.toggle('turned', turned);
    card.style.setProperty('--plan', `${pw}/${ph}`);
    placeFloors(sr, floorsOnPanel(layout, stage.clientWidth, room, [pw, ph]));
    if (card.popup.panel) this.placePopup(sr.getElementById('wpop')!);
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    const k = Math.min(w / pw, h / ph);
    if (k) {
      plan.style.width = pw * k + 'px';
      plan.style.height = ph * k + 'px';
      card.style.setProperty('--k', k.toFixed(4));
      this.makeRoom();
    }
    if (turned !== card.portrait || force) {
      card.turn(turned);
      requestAnimationFrame(() => this.fitPlan());
    } else card.sky.draw();
  }

  /** Where labels on the plan are in each other's way. */
  makeRoom() {
    const { style, lights, climate, floor, model } = this.card;
    const scale = style.getPropertyValue('--k');
    const rooms = floor.rooms.map(({ outline, outdoor }) => ({
      outdoor, outline: outline.map((corner) => model.placeOnScreen(...corner)).map(([x, y]) => [x * Number(scale), y * Number(scale)] as const),
    }));
    this.labels.fit(scale, rooms, lights.open || climate.view !== 'light');
  }

  /** Phone layout: the card is taller than the screen, so popups go where the user is looking. */
  private visibleBox() {
    const r = this.card.getBoundingClientRect();
    const t = Math.max(r.top, barHeight(this.card) || 0);
    const b = Math.min(r.bottom, window.innerHeight);
    return { top: Math.max(0, Math.round(t - r.top)), h: Math.max(220, Math.round(b - t)) };
  }

  placePopup(pop: HTMLElement) {
    if (this.card.matches('.isport')) {
      const v = this.visibleBox();
      Object.assign(pop.style, { top: `${v.top}px`, bottom: 'auto', height: `${v.h}px` });
    } else Object.assign(pop.style, { top: '', bottom: '', height: '' });
  }
}
