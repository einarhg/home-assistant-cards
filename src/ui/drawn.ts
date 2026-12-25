// HTML goes into an element only when it changed: a button isn't replaced under a finger, and what moves doesn't start over.

export class Drawn {
  private last = new WeakMap<Element, string>();

  /** Says whether it was drawn. */
  put(el: Element | null | undefined, html: string) {
    if (!el || this.last.get(el) === html) return false;
    this.last.set(el, html);
    el.innerHTML = html;
    return true;
  }

  /** Something else changed the element, or any of them, such as a drag: it is drawn again. */
  forget(el?: Element) {
    if (el) this.last.delete(el);
    else this.last = new WeakMap();
  }
}
