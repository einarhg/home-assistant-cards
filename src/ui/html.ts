// What the cards draw with: templates, by lit-html. Drawn again, a template changes only what is different in it: a button stays under
// the finger, what is open stays open, and what moves goes on. What fills it in is text, so a name can't become HTML.
// docs/architecture.md says how to write one.

import { noChange, nothing, render } from 'lit-html';
import type { TemplateResult } from 'lit-html';
import { Directive, directive } from 'lit-html/directive.js';
import type { DirectiveResult, ElementPart } from 'lit-html/directive.js';
import { unsafeHTML } from 'lit-html/directives/unsafe-html.js';
import { unsafeSVG } from 'lit-html/directives/unsafe-svg.js';

/** html`<b>${name}</b>`, and svg`<circle …></circle>` for what is inside an <svg>, where html`` makes something that doesn't show. */
export { html, svg } from 'lit-html';
/** Instead of a value: the attribute isn't there. title=${text || nothing} */
export { nothing };
/** guard([a, b], () => html`…`) is drawn again only when one of these is another one. */
export { guard } from 'lit-html/directives/guard.js';
/** keyed(room.id, html`…`) starts over when the key is another one: nothing of one room slides into the next. */
export { keyed } from 'lit-html/directives/keyed.js';
/**
 * cache(html`…`) keeps what it drew before when another template takes its place, and brings it back with what is new in it. For pages that take turns:
 * building one anew takes a slow screen about as long as painting it.
 */
export { cache } from 'lit-html/directives/cache.js';
/**
 * A value that is compared with what is on the page now, and not with what was drawn last. For what somebody types, picks or drags: that
 * changes the page without a drawing. As a property (.value=${live(text)}) or an attribute. For text: .textContent=${live(text)}.
 */
export { live } from 'lit-html/directives/live.js';

/** A piece of a page. */
export type Html = TemplateResult | DirectiveResult;

/** A string that is HTML already, such as a drawing. Never with a name in it, or anything else that somebody typed. */
export const raw = (text: string): Html => unsafeHTML(text);
/** The same for what is inside an <svg>. */
export const rawSvg = (text: string): Html => unsafeSVG(text);

/** Without a value, the attribute isn't there. */
export type Attributes = Readonly<Record<string, string | number | boolean | undefined>>;
class SetAttributes extends Directive {
  private last: Attributes = {};
  override render(_attributes: Attributes) { return noChange; }
  override update({ element }: ElementPart, [attributes]: [Attributes]) {
    for (const name of Object.keys({ ...this.last, ...attributes })) {
      const value = attributes[name];
      if (value === undefined) element.removeAttribute(name);
      else if (value !== this.last[name]) element.setAttribute(name, String(value));
    }
    this.last = attributes;
    return noChange;
  }
}
/**
 * Attributes that a view is given, such as those by which the card knows a tap: <button ${attributes(tap)}>. As a string they would be
 * left out, and nobody would be told.
 */
export const attributes = directive(SetAttributes);

const drawnInto = new WeakSet<Node>();
/**
 * Draws into a card or an element, in place of what is there. Nothing else may write there: after that lit-html would draw where nobody
 * sees it. `anew` starts over: it is for something else now, or something else changed the page.
 */
export function draw(content: Html | '' | typeof nothing, into: HTMLElement | ShadowRoot, { anew = false } = {}) {
  if (!drawnInto.has(into)) into.replaceChildren();
  drawnInto.add(into);
  if (anew) render(nothing, into);
  render(content, into);
}
