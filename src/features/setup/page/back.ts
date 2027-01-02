// The head of the page, with the way back from a form or an editor: the arrow, and the browser's Back. In a window over another page the
// arrow leads out of it too, and that page has the browser's Back.

import { say } from '../../../core/say.ts';
import { closeButton } from '../../../ui/close.ts';
import type { Html } from '../../../ui/html.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { CARD, INSET, PANEL, SKY, SOFT, TEXT } from '../../../ui/styles.ts';
import { Steps } from '../../../ui/steps.ts';

/** The window that the page is in. */
export interface Within {
  back(): void;
  close(): void;
}
interface Page {
  readonly shadowRoot: ShadowRoot;
  readonly within?: Within | undefined;
  redraw(): void;
}
interface Open {
  /** How far what is open is from the page itself. */
  step(): number;
  saving(): boolean;
  /** Closing it would lose something. */
  changed(): boolean;
  /** Shows an earlier step. */
  show(step: number): void;
  /** Goes there with everything that was changed, where it can. Nothing when it can't: then closing it would lose that. */
  keep(step: number): 'there' | 'not yet' | undefined;
}

export class Back {
  private readonly page: Page;
  private readonly open: Open;
  private readonly steps: Steps;
  private origins = new Map<number, { selector: string; top: number }>();
  private pending: { step: number; closing: boolean } | undefined;

  constructor(page: Page, open: Open) {
    this.page = page;
    this.open = open;
    page.shadowRoot.addEventListener('keydown', (event) => {
      if (!(event instanceof KeyboardEvent) || event.key !== 'Escape' || event.defaultPrevented) return;
      if (page.shadowRoot.querySelector('dialog[open]')) return event.stopPropagation();
      if (!page.within && open.step() && !page.shadowRoot.querySelector('.searching')) {
        event.preventDefault();
        this.goTo();
      }
    });
    this.steps = new Steps(open.step, (step) => this.goTo(step));
  }

  start() { if (!this.page.within) this.steps.start(); }
  stop() {
    this.steps.stop();
    this.dialog?.close();
  }
  remember(data: DOMStringMap) {
    const selector = ['a', 'task', 'room', 'entity', 'topic', 'n', 'lamp'].filter((key) => data[key] !== undefined)
      .map((key) => `[data-${key}="${CSS.escape(data[key]!)}"]`).join('');
    this.origins.set(this.open.step(), { selector, top: this.page.shadowRoot.host.scrollTop });
  }

  private returnTo(step: number) {
    this.open.show(step);
    this.page.redraw();
    const origin = this.origins.get(step);
    if (!origin) return;
    const root = this.page.shadowRoot;
    const target = root.querySelector<HTMLElement>(origin.selector) ?? root.querySelector<HTMLInputElement>('.lookup input');
    for (let node = target?.parentElement; node; node = node.parentElement) {
      if (node instanceof HTMLDetailsElement) node.open = true;
    }
    root.host.scrollTop = origin.top;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  }

  /** The page was drawn. */
  drawn() { if (!this.page.within) this.steps.sync(); }
  private get dialog() { return this.page.shadowRoot.querySelector<HTMLDialogElement>('.discard'); }

  goTo(step = this.open.step() - 1, { closing = false } = {}) {
    if (this.open.saving()) return false;
    if (this.dialog?.open) {
      this.dialog.close();
      return false;
    }
    const kept = closing ? undefined : this.open.keep(step);
    if (kept) return kept === 'there';
    if (this.open.changed()) {
      this.pending = { step, closing };
      this.dialog?.showModal();
      return false;
    }
    this.returnTo(step);
    return true;
  }

  answer(discard: boolean) {
    const pending = this.pending;
    if (!pending || !this.dialog?.open) return;
    this.dialog.close();
    this.pending = undefined;
    if (!discard) return;
    this.returnTo(pending.step);
    if (pending.closing) this.page.within?.close();
  }

  /** The arrow, or the page's own symbol where there is nothing to go back to. `about`: what is open, or how the settings are.
   *  `tools`: what follows, with the button that closes among it. */
  headerHtml(about: string, fromRooms: boolean, tools: (close: Html | '') => Html | '', overview = false) {
    const { within } = this.page, inside = this.open.step() > 0;
    return html`<header>${inside || within ? html`<button class="btn round back" data-a="back" aria-label=${say('Back')}>${
      haIcon('mdi:arrow-left')}</button>` : ''}<h2>${inside || within ? '' : haIcon('mdi:cog-outline')}${inside && !overview ? about : say('Settings')}</h2>
      <span>${inside && !overview ? html`<button class="row" data-a="directory">${say('Settings')}</button>
        ${fromRooms ? html`<button class="row" data-a="parent">${say('Rooms')}</button>` : ''}` : about}</span>
      ${tools(within ? closeButton({ 'data-a': 'shut' }) : '')}</header>
      ${inside ? html`<dialog class="discard" aria-labelledby="discard-title"><h2 id="discard-title">${say('Discard unsaved changes?')}</h2>
        <nav class="btns"><button autofocus class="btn go" data-a="keep">${say('Keep editing')}</button>
          <button class="btn" data-a="discard">${say('Discard')}</button></nav></dialog>` : ''}`;
  }
}

export const backCss = `
  .discard{${CARD};background:${PANEL};color:${TEXT};width:min(92vw,380px);padding:20px}
  .discard::backdrop{background:#04081499;backdrop-filter:blur(6px)}
  header span:has(.row){display:flex;flex-wrap:wrap;justify-content:end}
  header span .row{color:${SKY};min-height:44px;width:auto;padding-inline:6px}
  header span .row+.row::before{content:"/";color:${SOFT};margin-right:12px}
  header h2{min-width:0;overflow-wrap:anywhere}
  .back+h2{margin-right:auto}
  button[data-a]{scroll-margin-top:80px}
  :host([embedded]) article{width:100%;padding-top:0;border:0;border-radius:0;box-shadow:none;background:none;-webkit-backdrop-filter:none;backdrop-filter:none}
  :host([embedded]) header{position:sticky;top:0;z-index:2;flex-wrap:nowrap;margin-inline:calc(-1*${INSET});padding:12px ${INSET};
    background:${PANEL}}
  :host([embedded]) header span{min-width:0;text-align:right}
`;
