// The way back from a form or an editor of the page: the arrow at the top, and the browser's Back.

import { say } from '../../../core/say.ts';
import { armedAttributes, ConfirmTap } from '../../../ui/confirm-tap.ts';
import { attributes, html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { TRAY } from '../../../ui/panel.ts';
import { Steps } from '../../../ui/steps.ts';

interface Page {
  readonly shadowRoot: ShadowRoot;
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

  start() { this.steps.start(); }
  stop() {
    this.steps.stop();
    this.stay();
  }
  /** The page was drawn. */
  drawn() { this.steps.sync(); }
  /** Something was typed: the next Back asks again. */
  stay() { this.leaving.clear(); }

  /** One step back, or to `step`. False when the page stays, to finish saving or to ask first. */
  goTo(step = this.open.step() - 1) {
    const { open, page } = this;
    if (open.saving()) return false;
    const leave = !open.changed() || this.leaving.tap('back');
    if (leave) {
      this.stay();
      open.show(step);
    }
    page.redraw();
    if (!leave) page.toast(say('Not saved yet. Go back again to drop what you changed'));
    return leave;
  }

  /** The arrow, or the page's own symbol where there is nothing to go back to. */
  headingHtml() {
    const name = say('Back'), inside = this.open.step() > 0;
    return html`${inside ? html`<button class="back" data-a="back" aria-label=${name}
      ${attributes(armedAttributes(this.leaving.isArmed('back'), name))}>${haIcon('mdi:arrow-left')}</button>` : ''}<h2>${
      inside ? '' : haIcon('mdi:home-edit')}Home cards</h2>`;
  }
}

export const backCss = `
  .back{flex:none;width:44px;height:44px;border-radius:50%;background:${TRAY}}
  .back[data-armed]{color:#f8cf9c}
  .back+h2{margin-right:auto}
`;
