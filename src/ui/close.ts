// The button that closes a panel over a page. It is always the same: at the top right, in the row of the title.

import { say } from '../core/say.ts';
import { haIcon } from './icon.ts';

/** `attrs`: how the card knows a tap on it. */
export const closeButton = (attrs = '', label = say('Close')) => `<button class="x" ${attrs} aria-label="${label}">${haIcon('mdi:close')}</button>`;

export const closeCss = `
  .x{flex:none;width:44px;height:44px;border-radius:50%;background:rgba(255,255,255,.1);display:grid;place-items:center;
    --mdc-icon-size:23px;transition:scale .12s}
  .x:active{scale:.9}
`;
