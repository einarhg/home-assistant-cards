// Furniture on the plan: put a piece there, drag it, turn it, and give it its real width and depth.

import { say } from '../../../core/say.ts';
import { decimalNumber } from '../../../core/num.ts';
import type { Point } from '../../../home/plan.ts';
import type { FloorSettings } from '../../../home/settings.ts';
import { html, live, rawSvg, svg } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { optionHtml } from '../../../ui/option.ts';
import { metresText } from '../fields/words.ts';
import type { FormField } from '../form.ts';
import type { Handle } from './handle.ts';
import { Mode, onFloor } from './mode.ts';
import { freeSpot } from './shapes.ts';
import { SYMBOL_NAMES } from './symbols.ts';

type Piece = NonNullable<FloorSettings['furniture']>[number];
const QUARTER = 90;

export class FurnitureMode extends Mode {
  readonly id = 'furniture';
  readonly name = 'Furniture';
  readonly about = 'Drag a piece to its place, or tap it to turn it and to give it its real size.';
  /** The pieces to choose from are open. */
  private adding = false;
  private typed: { side: 0 | 1; text: string } | undefined;

  override clear() {
    super.clear();
    this.typed = undefined;
  }

  private get pieces() { return this.floor.furniture ?? []; }
  private set pieces(furniture: Piece[]) {
    const { furniture: _, ...floor } = this.floor;
    this.put(furniture.length ? { ...this.floor, furniture } : floor);
  }
  private get n() { return this.picked ? Number(this.picked.split(' ')[1]) : -1; }
  private edit(change: (piece: Piece) => Piece) { this.pieces = this.pieces.map((piece, i) => (i === this.n ? change(piece) : piece)); }
  private usual(symbol: string): Point {
    const { size: [w, h] } = this.plan.pictures?.symbols[symbol] ?? { size: [1, 1] as const }, { unitsPerMetre } = this.plan;
    return [Math.round(w * unitsPerMetre), Math.round(h * unitsPerMetre)];
  }

  override handles() {
    return this.pieces.map(({ at }, n): Handle => ({
      key: `piece ${n}`, at, moved: onFloor(this.plan.floor, (floor, [x, y]) =>
        ({ ...floor, furniture: floor.furniture!.map((piece, i) => (i === n ? { ...piece, at: [Math.round(x), Math.round(y)] } : piece)) })),
    }));
  }

  override svg() {
    return svg`${this.pieces.map(({ symbol, at: [x, y], size = this.usual(symbol), turn = 0 }, n) => {
      const key = `piece ${n}`, on = key === this.picked, [w, h] = size;
      return svg`<rect class="piece${on ? ' on' : ''}" role="button" tabindex="0" aria-label=${this.nameOf(symbol)} aria-pressed=${
        on} data-do="piece" data-key=${key}
        data-handle=${key} x=${-w / 2} y=${-h / 2} width=${w} height=${h} rx="6" transform=${`translate(${x} ${y}) rotate(${turn})`}></rect>`;
    })}`;
  }

  private nameOf(symbol: string) { return SYMBOL_NAMES[symbol] ? say(SYMBOL_NAMES[symbol]) : symbol; }

  override input({ name, value }: FormField) {
    if (name === 'symbol') this.edit(({ size: _, ...piece }) => ({ ...piece, symbol: value }));
    else if (name === 'wide' || name === 'deep') {
      const side = name === 'wide' ? 0 : 1, metres = decimalNumber(value);
      this.typed = { side, text: value };
      if (metres === undefined || metres <= 0) return true;
      this.edit((piece) => {
        const size: [number, number] = [...piece.size ?? this.usual(piece.symbol)];
        size[side] = Math.round(metres * this.plan.unitsPerMetre);
        return { ...piece, size };
      });
    } else return false;
    return true;
  }

  override act({ do: what, key, symbol, by }: DOMStringMap) {
    this.typed = undefined;
    switch (what) {
      case 'piece': this.picked = this.picked === key ? '' : key!; break;
      case 'new-piece': this.adding = !this.adding; break;
      case 'put-piece': this.add({ symbol: symbol!, at: this.spot() }); break;
      case 'copy-piece': this.add({ ...this.pieces[this.n]!, at: this.spot() }); break;
      case 'turn': this.edit(({ turn = 0, ...piece }) => {
        const next = (turn + Number(by) + 360) % 360;
        return { ...piece, ...(next && { turn: next }) };
      }); break;
      case 'drop-piece':
        this.pieces = this.pieces.filter((_, i) => i !== this.n);
        this.picked = '';
        break;
      default: return false;
    }
    return true;
  }
  private add(piece: Piece) {
    this.pieces = [...this.pieces, piece];
    this.picked = `piece ${this.pieces.length - 1}`;
    this.adding = false;
  }
  private spot(): Point {
    const { view: [x, y, w, h], rooms } = this.floor, taken = this.pieces.map(({ at }) => at);
    const [first] = Object.values(rooms).sort((a, b) => b.outline.length - a.outline.length);
    return first ? freeSpot(first.outline, taken) : [Math.round(x + w / 2), Math.round(y + h / 2)];
  }

  private pickedHtml(piece: Piece) {
    const { symbol, size = this.usual(symbol) } = piece, { typed, plan } = this;
    const side = (n: 0 | 1, name: 'wide' | 'deep', label: string) => html`<label>${label}<span class="unit"><input name=${
      name} inputmode="decimal" autocomplete="off"
      .value=${live(typed?.side === n ? typed.text : metresText(size[n], plan.draft))}><span>m</span></span></label>`;
    return html`${this.nudgeHtml(this.picked)}<div class="room">
        <label>${say('What it is')}<select name="symbol">${Object.keys(plan.pictures?.symbols ?? {}).map((id) => optionHtml(id, this.nameOf(id),
          id === symbol))}</select></label>
        <div class="two">${side(0, 'wide', say('Width'))}${side(1, 'deep', say('Depth'))}</div>
        <nav class="btns"><button class="btn" data-do="turn" data-by=${-QUARTER}>${haIcon('mdi:rotate-left')}${say('Turn left')}</button>
          <button class="btn" data-do="turn" data-by=${QUARTER}>${haIcon('mdi:rotate-right')}${say('Turn right')}</button></nav>
        ${plan.fields.html(`${this.path}/furniture/${this.n}`)}
        <nav class="btns"><button class="btn" data-do="copy-piece">${say('One more like it')}</button><button class="btn" data-do="drop-piece">${
          say('Take it away')}</button></nav></div>`;
  }

  private choiceHtml() {
    const { pictures, unitsPerMetre } = this.plan;
    return html`<div class="symbols">${Object.entries(pictures?.symbols ?? {}).map(([id, { size: [w, h], draw }]) => {
      const box = Math.max(w, h) * unitsPerMetre * 1.1;
      return html`<button class="btn tile" data-do="put-piece" data-symbol=${id}><svg viewBox=${`${-box / 2} ${-box / 2} ${box} ${box}`} aria-hidden="true">${
        rawSvg(draw(unitsPerMetre))}</svg><span>${this.nameOf(id)}</span></button>`;
    })}</div>`;
  }

  html() {
    const piece = this.pieces[this.n];
    return html`<section aria-live="polite">${piece ? html`<p><b>${this.nameOf(piece.symbol)}</b></p>${this.pickedHtml(piece)}`
      : html`<p>${say(this.about)}</p>`}</section>
      ${this.plan.pictures ? html`<div class="room"><button class="btn" data-do="new-piece" aria-expanded=${this.adding}>${haIcon('mdi:plus')}${
        say('Add furniture')}</button>
        ${this.adding ? this.choiceHtml() : ''}</div>` : ''}`;
  }
}
