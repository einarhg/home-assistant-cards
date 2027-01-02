// Furniture on the plan: put a piece there, drag it, turn it, and give it its real width and depth. The one that is picked has a handle at each
// corner for its size, and one in front of it for its turn.

import { DEFAULTS } from '../../../home/defaults.ts';
import { say } from '../../../core/say.ts';
import { decimalNumber } from '../../../core/num.ts';
import type { Point } from '../../../home/plan.ts';
import type { FloorSettings } from '../../../home/settings.ts';
import { html, live, rawSvg, svg } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { optionHtml } from '../../../ui/option.ts';
import { metresText, roomName } from '../fields/words.ts';
import type { FormField } from '../form.ts';
import type { Handle } from './handle.ts';
import { gripSvg, Mode, onFloor } from './mode.ts';
import { cornerOf, CORNERS, placeOn, resized, turnedBy, turnedTo } from './piece.ts';
import type { Stands } from './piece.ts';
import { freeSpot, roomAt } from './shapes.ts';
import { SYMBOL_NAMES } from './symbols.ts';

type Piece = NonNullable<FloorSettings['furniture']>[number];
const QUARTER = 90;
/** How far the handles are from the piece, in sizes of a mark: a chair is hardly larger than they are, and a finger still has to find it. */
const AWAY = { corner: 0.5, front: 1.5 };
/** Half as wide as the measures of a piece, in the same. */
const SAYS = 3;

/** Upright is what the settings leave out. */
const withTurn = ({ turn: _, ...piece }: Piece, turn: number): Piece => ({ ...piece, ...(turn && { turn }) });

export class FurnitureMode extends Mode {
  readonly id = 'furniture';
  readonly name = 'Furniture';
  readonly about = 'Drag furniture into place. Tap a piece to turn or resize it.';
  /** The pieces to choose from are open. */
  private adding = false;
  private typed: { side: 0 | 1; text: string } | undefined;
  /** What the handle that is dragged changes. */
  private changes: 'piece' | 'size' | 'turn' = 'piece';

  override clear() {
    super.clear();
    this.typed = undefined;
  }
  /** Its handles belong to the piece, which stays picked. */
  override begin({ key }: Handle) {
    const [what, n] = key.split(' ');
    this.changes = what as typeof this.changes;
    this.picked = `piece ${n}`;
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

  private stands({ symbol, at, size = this.usual(symbol), turn = DEFAULTS.furnitureTurn }: Piece): Stands { return { at, size, turn }; }

  override handles() {
    const handle = (key: string, n: number, at: Point, change: (piece: Piece, to: Point, exact: boolean) => Piece): Handle => ({
      key, at, moved: onFloor(this.plan.floor, (floor, to, exact) =>
        ({ ...floor, furniture: floor.furniture!.map((piece, i) => (i === n ? change(piece, to, exact) : piece)) })),
    });
    const pieces = this.pieces.map(({ at }, n) =>
      handle(`piece ${n}`, n, at, (piece, [x, y]) => ({ ...piece, at: [Math.round(x), Math.round(y)] })));
    const { n, plan: { unitsPerMetre, markSize } } = this, picked = this.pieces[n];
    if (!picked) return pieces;
    const stands = this.stands(picked), front = this.frontOf(stands);
    return [...pieces, ...CORNERS.map((corner) => {
      const from = cornerOf(stands, corner, AWAY.corner * markSize);
      return handle(`size ${n} ${corner.join(' ')}`, n, from, (piece, to, exact) => {
        const { at, size } = resized(this.stands(piece), corner, [to[0] - from[0], to[1] - from[1]], unitsPerMetre, exact);
        return { ...piece, at, size };
      });
    }), handle(`turn ${n}`, n, front, (piece, to, exact) =>
      // An arrow key turns it by as many degrees as it would move it: right and down are clockwise.
      withTurn(piece, exact ? turnedBy(piece.turn, to[0] - front[0] + to[1] - front[1]) : turnedTo(this.stands(piece), to).turn))];
  }
  private frontOf(stands: Stands, away = AWAY.front * this.plan.markSize) { return placeOn(stands, [0, stands.size[1] / 2 + away]); }

  override svg(size: number) {
    return svg`${this.pieces.map((piece, n) => {
      const { symbol } = piece, { at: [x, y], size: [w, h], turn } = this.stands(piece), key = `piece ${n}`, on = key === this.picked;
      return svg`<rect class="piece${on ? ' on' : ''}" role="button" tabindex="0" aria-label=${this.nameOf(symbol)} aria-pressed=${
        on} data-do="piece" data-key=${key}
        data-handle=${key} x=${-w / 2} y=${-h / 2} width=${w} height=${h} rx="6" transform=${`translate(${x} ${y}) rotate(${turn})`}></rect>`;
    })}${this.gripsSvg(size)}`;
  }

  /** The handles of the piece that is picked, and what it measures while one of them is dragged. */
  private gripsSvg(size: number) {
    const picked = this.pieces[this.n];
    if (!picked) return '';
    const stands = this.stands(picked), [from, to] = [this.frontOf(stands, 0), this.frontOf(stands)];
    const says = !this.plan.moving || this.changes === 'piece' ? '' : this.changes === 'turn' ? `${stands.turn}°` : this.sizeText(stands);
    // On the piece, but never over the edge of what shows.
    const { shown } = this.plan, x = Math.max(shown.x + SAYS * size, Math.min(shown.x + shown.w - SAYS * size, stands.at[0]));
    return svg`<path class="stem" d=${`M${from.join(' ')}L${to.join(' ')}`}></path>
      ${this.handles().slice(this.pieces.length).map((handle) => {
        const [look = '', , ...corner] = handle.key.split(' ');
        const name = look === 'turn' ? say('Turn it') : say('Corner {n}', { n: CORNERS.findIndex((one) => one.join() === corner.join()) + 1 });
        return gripSvg(handle, size, name, { look, tap: look === 'turn' ? 'turn' : 'grip' });
      })}
      ${says && svg`<text class="says" x=${x} y=${stands.at[1]} dy="0.35em" font-size=${size * 0.72}>${says}</text>`}`;
  }
  private sizeText({ size }: Stands) {
    const [w, h] = size.map((side) => metresText(side, this.plan.draft));
    return say('{w} × {h} m', { w: w!, h: h! });
  }

  private nameOf(symbol: string) { return SYMBOL_NAMES[symbol] ? say(SYMBOL_NAMES[symbol]) : symbol; }

  override input({ name, value }: FormField) {
    if (name === 'pick') this.picked = value;
    else if (name === 'symbol') this.edit(({ size: _, ...piece }) => ({ ...piece, symbol: value }));
    else if (name === 'wide' || name === 'deep') {
      const side = name === 'wide' ? 0 : 1, metres = decimalNumber(value);
      this.typed = { side, text: value };
      if (!value.trim()) {
        this.edit(({ size, ...piece }) => {
          if (!size) return piece;
          const usual = this.usual(piece.symbol);
          if (size[1 - side] === usual[1 - side]) return piece;
          const next: [number, number] = [...size];
          next[side] = usual[side];
          return { ...piece, size: next };
        });
        return true;
      }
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
      // A tap on the handle that turns it is a quarter too.
      case 'turn': this.edit((piece) => withTurn(piece, turnedBy(piece.turn, Number(by ?? QUARTER)))); break;
      case 'grip': break;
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
    const { symbol, size } = piece, { typed, plan } = this, usual = this.usual(symbol);
    const side = (n: 0 | 1, name: 'wide' | 'deep', label: string) => html`<label>${label}<span class="unit"><input name=${
      name} inputmode="decimal" autocomplete="off"
      placeholder=${metresText(usual[n], plan.draft)}
      .value=${live(typed?.side === n ? typed.text : size ? metresText(size[n], plan.draft) : '')}><span>m</span></span></label>`;
    return html`<p>${say('Drag a corner to resize, or the front handle to turn.')}</p>${this.nudgeHtml(this.picked)}<div class="room">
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

  /** Each piece with its room. */
  private get listed() {
    const { floor, plan: { draft, hass } } = this;
    return this.pieces.map(({ symbol, at }, n) => {
      const room = roomAt(floor, at);
      return [`piece ${n}`, [this.nameOf(symbol), room && roomName(draft, hass.areas, room)].filter(Boolean).join(' · ')] as const;
    });
  }

  override list() { return this.listHtml(this.listed); }

  html() {
    const piece = this.pieces[this.n];
    return html`<section aria-live="polite">${piece ? html`<p><b>${this.nameOf(piece.symbol)}</b></p>${this.pickedHtml(piece)}`
      : html`<p>${say(this.about)}</p>`}</section>${this.list()}
      ${this.plan.pictures ? html`<div class="room"><button class="btn" data-do="new-piece" aria-expanded=${this.adding}>${haIcon('mdi:plus')}${
        say('Add furniture')}</button>
        ${this.adding ? this.choiceHtml() : ''}</div>` : ''}`;
  }
}
