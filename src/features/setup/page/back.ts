// The head of the page, with the way back from a form or an editor: the arrow, and the browser's Back. In a window over another page the
// arrow leads out of it too, and that page has the browser's Back.

import { say } from '../../../core/say.ts';
import { ConfirmTap } from '../../../ui/confirm-tap.ts';
import { closeButton, closeCss } from '../../../ui/close.ts';
import { attributes, html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { CONTROL, PANEL } from '../../../ui/styles.ts';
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
  toast(text: string): void;
}
interface Open {
  /** How far what is open is from the page itself. */
  step(): number;
  saving(): boolean;
  /** Closing it would lose something. */
  changed(): boolean;
  /** Shows an earlier step. */
  show(step: number): void;
}

export class Back {
  private readonly page: Page;
  private readonly open: Open;
  private readonly steps: Steps;
  /** Going back from what isn't saved takes two taps, or two times Back. */
  private readonly leaving: ConfirmTap;

  constructor(page: Page, open: Open) {
    this.page = page;
    this.open = open;
    this.steps = new Steps(open.step, (step) => this.goTo(step));
    this.leaving = new ConfirmTap(() => page.redraw(), { root: page.shadowRoot });
  }

  start() { if (!this.page.within) this.steps.start(); }
  stop() {
    this.steps.stop();
    this.stay();
  }
  /** The page was drawn. */
  drawn() { if (!this.page.within) this.steps.sync(); }
  /** Something was typed: the next Back asks again. */
  stay() { this.leaving.clear(); }

  /** One step back, or to `step`. False when the page stays, to finish saving or to ask first. `closing`: its window closes after that. */
  goTo(step = this.open.step() - 1, { closing = false } = {}) {
    const { open, page } = this;
    if (open.saving()) return false;
    const leave = !open.changed() || this.leaving.tap(closing ? 'shut' : 'back');
    if (leave) {
      this.stay();
      open.show(step);
    }
    page.redraw();
    if (!leave) page.toast(say(closing ? 'Not saved yet. Close again to drop what you changed'
      : 'Not saved yet. Go back again to drop what you changed'));
    return leave;
  }

  /** The arrow, or the page's own symbol where there is nothing to go back to. `about`: what is open, or how the settings are. */
  headerHtml(about: string) {
    const { within } = this.page, inside = this.open.step() > 0;
    /** A button that waits for a second tap says so in its name. */
    const waits = (key: string, name: string) => {
      const armed = this.leaving.isArmed(key);
      return { tap: { 'data-a': key, 'data-armed': armed ? '' : undefined }, name: armed ? say('Tap again: {name}', { name }) : name };
    };
    const back = waits('back', say('Back')), shut = waits('shut', say('Close'));
    return html`<header>${inside || within ? html`<button class="back" ${attributes(back.tap)} aria-label=${back.name}>${
      haIcon('mdi:arrow-left')}</button>` : ''}<h2>${inside || within ? '' : haIcon('mdi:cog-outline')}${say('Settings')}</h2>
      <span>${about}</span>${within ? closeButton(shut.tap, shut.name) : ''}</header>`;
  }
}

export const backCss = `
  .back{flex:none;width:44px;height:44px;border-radius:50%;background:${CONTROL}}
  .back[data-armed]{color:#f8cf9c}
  .back+h2{margin-right:auto}
  ${closeCss}
  :host([embedded]) article{background:transparent;border:0;border-radius:0;width:100%;padding-top:0}
  :host([embedded]) header{position:sticky;top:0;z-index:2;flex-wrap:nowrap;margin-inline:calc(-1*clamp(14px,3cqw,32px));padding:12px clamp(14px,3cqw,32px);
    background:${PANEL}}
  :host([embedded]) header span{min-width:0;text-align:right}
`;
