// How far a curtain or a blind is open, as a small bar. The card gives it its size.

import { html } from '../../ui/html.ts';
import { u } from '../../ui/styles.ts';

/** `open`: 0–100. */
export const openBarHtml = (open: number) => html`<span class="mini" style="--p:${open}%"><i></i></span>`;

export const openBarCss = [
  `.mini{flex:1 1 20px;min-width:20px;max-width:${u(12)};height:${u(1.2)};border-radius:${u(.6)};background:rgba(255,255,255,.14);overflow:hidden}`,
  '.mini i{display:block;height:100%;width:var(--p);background:#d9c7ff}',
].join('');
