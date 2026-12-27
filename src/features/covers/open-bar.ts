// How far a curtain or a blind is open, as a small bar: a dark track, filled in the tint of what is on. The card gives it its size.

import { html } from '../../ui/html.ts';
import { ACTIVE, TINT_EDGE, u } from '../../ui/styles.ts';

/** `open`: 0–100. */
export const openBarHtml = (open: number) => html`<span class="mini" style="--p:${open}%"><i></i></span>`;

export const openBarCss = [
  `.mini{flex:1 1 20px;min-width:20px;max-width:${u(12)};height:${u(1.2)};border-radius:${u(.6)};background:#04102485;
    box-shadow:inset 0 0 0 1px #dceeff24;overflow:hidden}`,
  `.mini i{display:block;height:100%;width:var(--p);border-radius:inherit;background:color-mix(in srgb,${ACTIVE} 50%,#101f36);
    box-shadow:inset 0 0 0 1px ${TINT_EDGE}}`,
].join('');
