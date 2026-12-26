// Fits the map to its screen: which layout it gets, how large the plan is and which way it lies, room for the labels on it, and where
// popups go.

import { barHeight, menuIsStuck } from '../../ui/menu.ts';
import { textScale } from '../../ui/text-size.ts';
import type { HomeMap } from './card.ts';
import { LabelFit } from './label-fit.ts';
import { floorsPlace, isTurned, layoutFor } from './layout.ts';
import { floorsSize, placeFloors } from './page.ts';

export class ScreenPart {
  card: HomeMap;
  private labels: LabelFit;
  private resizer: ResizeObserver | undefined;
  /** How much of the width the floors' buttons have beside the plan now. */
  private column = 0;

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
    const main = stage.parentElement!;
    const top = main.offsetTop;
    card.style.setProperty('--map-top', `${top}px`);
    const room = Math.max(240, (sr.getElementById('root')?.clientHeight ?? 0) - top - 12);
    card.style.setProperty('--stH', `${room}px`);
    const { floor: { view }, home: { floors } } = card;
    // Where the plan reaches the edges of the screen, a column beside it is as far from the edge as everything else.
    const buttons = floorsSize(sr);
    const row = buttons.row, column = buttons.column && buttons.column + (layout.isport || layout.stacked ? main.offsetLeft : 0);
    // All of it, whatever the buttons take now: or they would go back and forth.
    const scrolls = layout.medium || layout.compact || layout.isport;
    const space = { width: stage.clientWidth + this.column, height: scrolls ? room : main.clientHeight, row, column };
    const turned = isTurned(layout, view, floors, space);
    const [pw, ph] = turned ? [view.h, view.w] : [view.w, view.h];
    card.classList.toggle('turned', turned);
    card.style.setProperty('--plan', `${pw}/${ph}`);
    const place = floorsPlace(layout, floors, space);
    placeFloors(sr, place);
    this.column = place === 'beside' ? column : 0;
    card.style.setProperty('--column', `${this.column}px`);
    card.style.setProperty('--tools', `${place === 'beside' ? 0 : row}px`);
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
