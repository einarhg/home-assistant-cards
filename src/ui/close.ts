// The button that closes a panel over a page. It is always the same: at the top right, in the row of the title.

import { say } from '../core/say.ts';
import { attributes, html } from './html.ts';
import type { Attributes } from './html.ts';
import { haIcon } from './icon.ts';
import { CONTROL, EDGE } from './styles.ts';

/** `tap`: how the card knows a tap on it. */
export const closeButton = (tap: Attributes = {}, label = say('Close')) =>
  html`<button class="x" ${attributes(tap)} aria-label=${label}>${haIcon('mdi:close')}</button>`;

export const closeCss = `
  .x{flex:none;width:44px;height:44px;border-radius:50%;background:${CONTROL};box-shadow:inset 0 0 0 1px ${EDGE};display:grid;place-items:center;
    --mdc-icon-size:23px;transition:scale .12s}
  .x:active{scale:.9}
`;
