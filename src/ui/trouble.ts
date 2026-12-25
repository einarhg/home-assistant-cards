// What a card says while there is no home to show, and what the page says when the settings have a mistake but the cards still show
// the home from before.

import { say } from '../core/say.ts';
import { esc } from '../core/text.ts';
import type { Problem } from '../home/rules.ts';
import { homeStore, SETTINGS_PAGE } from '../home/store.ts';
import type { Trouble } from '../home/store.ts';
import { draw } from './html.ts';
import { BOTTOM_EDGE } from './styles.ts';

export const GUIDE = 'https://github.com/einarhg/home-assistant-cards/blob/main/docs/setup.md';

const CSS = `:host{display:block}
  .trouble{padding:16px 18px;border-radius:16px;background:#101d34;color:#e9eef8;
    font:15px/1.5 var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
  .trouble b{font-size:17px}
  .trouble a{color:#7dd3fc}
  .trouble code{color:#f8cf9c}
  .trouble ul{margin:8px 0;padding-left:20px}
  .trouble p{margin:8px 0 0}`;

/** The first mistakes, and where to mend them. */
function mistakes(problems: readonly Problem[]) {
  const shown = problems.slice(0, 5).map(({ path, message }) => `<li><code>${esc(path)}</code> ${esc(message)}</li>`).join('');
  const more = problems.length > 5 ? `${say('And {n} more.', { n: problems.length - 5 })} ` : '';
  return `<ul>${shown}</ul><p>${more}<a href="/${SETTINGS_PAGE}">${say('Open the settings')}</a></p>`;
}

function words(trouble: Trouble): [title: string, text: string] {
  const guide = `<a href="${GUIDE}" target="_blank" rel="noreferrer">${say('How to set up a home')}</a>`;
  switch (trouble.kind) {
    case 'none':
    case 'loading': return ['', ''];
    case 'missing': return [say('This home has no settings yet'), `${say('They go in the dashboard {page}.', { page: `/${SETTINGS_PAGE}` })} ${guide}`];
    case 'unreachable': return [say('The home’s settings can’t be read'), say('Home Assistant didn’t answer. The card keeps trying.')];
    case 'wrong': return [say('The home’s settings have a mistake'), mistakes(trouble.problems)];
  }
}

/** A room or device that a dashboard names wrongly: another one in its place would be taken for the right one. */
export function optionHtml({ option, id, known }: { option: string; id: string; known: readonly string[] }) {
  const list = known.map((one) => `<code>${esc(one)}</code>`).join(', ');
  return boxHtml(
    esc(say('This home has no {option} “{id}”', { option, id })),
    `${say('This card’s options on the dashboard name it.')} ${list && say('The home has: {list}.', { list })}`,
  );
}

export function troubleHtml(trouble: Trouble) {
  const [title, text] = words(trouble);
  return title && boxHtml(title, text);
}
/** Both are HTML. */
function boxHtml(title: string, text: string) {
  return `<style>${CSS}</style><div class="trouble" role="alert"><b>${title}</b><div>${text}</div></div>`;
}

const NOTICE = `:host{position:fixed;left:50%;bottom:max(10px,${BOTTOM_EDGE});transform:translateX(-50%);z-index:40;max-width:min(94vw,640px)}
  div{display:flex;align-items:center;gap:12px;padding:6px 6px 6px 16px;border-radius:26px;background:#3a2410;border:1px solid #f5b66e8c;color:#ffe3c2;
    font:14px/1.35 var(--paper-font-body1_-_font-family,Roboto,sans-serif);box-shadow:0 8px 30px #0008}
  a{color:#ffd9a0;white-space:nowrap}
  button{flex:none;width:40px;height:40px;border:0;border-radius:50%;background:#ffffff1a;color:inherit;font-size:18px;cursor:pointer}`;

/** One for the whole page, while a card on it shows a home that is older than the settings. */
export class TroubleNotice {
  private cards = new Set<object>();
  private leave: (() => void) | undefined;
  private element: HTMLElement | undefined;
  /** Somebody closed it: only another mistake shows it again. */
  private closed = '';

  add(card: object) {
    this.cards.add(card);
    this.leave ??= homeStore.subscribe(() => this.draw());
    this.draw();
  }

  remove(card: object) {
    this.cards.delete(card);
    this.draw();
  }

  private draw() {
    const { home, trouble } = homeStore;
    const problems = trouble.kind === 'wrong' ? trouble.problems : [];
    const [first] = problems;
    const about = problems.map(({ path, message }) => path + message).join();
    if (!about) this.closed = '';
    this.element?.remove();
    this.element = undefined;
    if (!home || !first || !this.cards.size || this.closed === about) return;
    this.element = document.createElement('div');
    this.element.className = 'home-cards-notice';
    const root = this.element.attachShadow({ mode: 'open' });
    draw(`<style>${NOTICE}</style><div role="status">
      <span>${esc(say('The home’s settings have a mistake ({place}). This is the home as it was before.', { place: first.path }))}</span>
      <a href="/${SETTINGS_PAGE}">${say('Open the settings')}</a><button aria-label="${say('Close')}">✕</button></div>`, root);
    root.querySelector('button')!.addEventListener('click', () => {
      this.closed = about;
      this.draw();
    });
    document.body.append(this.element);
  }
}
export const troubleNotice = new TroubleNotice();
