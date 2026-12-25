// What the cards draw with: templates, by lit-html. Drawn again, a template changes only what is different in it: a button stays under
// the finger, what is open stays open, and what moves goes on. What fills it in is text, so a name can't become HTML.
//
// The cards move to it one by one (docs/lit-html.md). Until then a template also fits into a string, where it is its own HTML. Tests
// and tools without a browser read it like that too.

import { html as htmlTemplate, noChange, nothing, render, svg as svgTemplate } from 'lit-html';
import { Directive, directive } from 'lit-html/directive.js';
import type { ElementPart } from 'lit-html/directive.js';
import { unsafeHTML } from 'lit-html/directives/unsafe-html.js';
import { esc } from '../core/text.ts';

/** Instead of a value: the attribute isn't there. title=${text || nothing} */
export { nothing };

const isHtml = Symbol('HTML');
/** A piece of a page. */
export interface Html {
  readonly [isHtml]: true;
  /** Its HTML. */
  toString(): string;
}
const piece = (drawn: object, text: () => string): Html => Object.assign(drawn, { [isHtml]: true as const, toString: text });

/** What fills in a template, as HTML. */
function textOf(value: unknown): string {
  if (Array.isArray(value)) return value.map(textOf).join('');
  if (value === nothing) return '';
  return typeof value === 'object' && value !== null && isHtml in value ? String(value) : esc(value);
}

/** The end of a tag up to a value: a mark (? for an attribute that is there or not), the name of the attribute, and a quote. */
const ATTRIBUTE = /\s([?.@]?)([\w:-]+)=("?)$/;

/** A template as HTML. */
function write(strings: readonly string[], values: readonly unknown[]) {
  let out = '', text = strings[0]!, inTag = false;
  values.forEach((value, i) => {
    const [open, close] = [text.lastIndexOf('<'), text.lastIndexOf('>')];
    if (open !== close) inTag = open > close;
    const [attribute, mark, name, quote] = (inTag && ATTRIBUTE.exec(text)) || [];
    let next = strings[i + 1]!;
    if (attribute === undefined || (quote && !next.startsWith(quote))) out += text + textOf(value);
    else {
      // All of the attribute is this value.
      if (mark === '.' || mark === '@') throw new Error(`${mark}${name} is only for a page, not for its HTML`);
      const there = mark ? !!value && value !== nothing : value !== nothing;
      out += text.slice(0, -attribute.length) + (there ? ` ${name}="${mark ? '' : textOf(value)}"` : '');
      if (quote) next = next.slice(1);
    }
    text = next;
  });
  return out + text;
}

type Tag = (strings: TemplateStringsArray, ...values: unknown[]) => Html;
export const html: Tag = (strings, ...values) => piece(htmlTemplate(strings, ...values), () => write(strings, values));
/** For what is inside an <svg>, where html`` makes something that doesn't show. */
export const svg: Tag = (strings, ...values) => piece(svgTemplate(strings, ...values), () => write(strings, values));

/** A string that is HTML already, such as a drawing. Never with a name in it, or anything else that somebody typed. */
export const raw = (text: string) => piece(unsafeHTML(text), () => text);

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
const setAttributes = directive(SetAttributes);
/**
 * Attributes that a view is given, such as those by which the card knows a tap: <button ${attributes(tap)}>. As a string they would be
 * left out, and nobody would be told.
 */
export const attributes = (all: Attributes) => piece(setAttributes(all), () =>
  Object.entries(all).flatMap(([name, value]) => (value === undefined ? [] : [`${name}="${esc(value)}"`])).join(' '));

const drawnInto = new WeakSet<Node>();
/**
 * Draws into a card or an element, in place of what is there. Nothing else may write there: after that lit-html would draw where nobody
 * sees it. A string starts over each time. With `anew` a template does too: something else has changed what it drew, such as a drag.
 */
export function draw(content: Html | string, into: HTMLElement | ShadowRoot, { anew = false } = {}) {
  if (!drawnInto.has(into)) into.replaceChildren();
  drawnInto.add(into);
  if (anew || typeof content === 'string') render(nothing, into);
  render(typeof content === 'string' ? raw(content) : content, into);
}
