// A section: one thing that a card is about, with a title where it doesn't speak for itself. The space and the line between two of them are
// the section's own, so they are the same between any two, and a card with one section has no line.

import { html } from './html.ts';
import type { Html } from './html.ts';
import { EDGE, px, SKY, SOFT, TYPE } from './styles.ts';

type Part = Html | string;
/** Its title: words, or a button.h that opens a page about it. */
export const titleHtml = (title: Part) => (typeof title === 'string' && title ? html`<div class="h">${title}</div>` : title);

export const sectionHtml = (title: Part, ...body: Part[]) => html`<div class="sec">${titleHtml(title)}${body}</div>`;

export const sectionCss = `
  .sec+.sec{margin-top:${px(14)};padding-top:${px(14)};border-top:1px solid ${EDGE}}
  .sec .h{display:flex;align-items:center;gap:${px(4)};margin-bottom:${px(6)};font-size:${TYPE.small};color:${SOFT};--mdc-icon-size:${px(16)}}
  .sec button.h{position:relative;width:100%;margin-bottom:${px(8)};font-size:${TYPE.words};font-weight:600;color:${SKY};--mdc-icon-size:${px(20)}}
  /* Room for a finger: the space above it, and all of its line. */
  .sec button.h::before{content:"";position:absolute;inset:${px(-14)} 0 ${px(-8)}}
  .sec>.btn{width:100%}
  .sec>.btn+.btn{margin-top:${px(8)}}
`;
