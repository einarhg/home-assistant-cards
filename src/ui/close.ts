// The button that closes a panel over a page. It is always the same: at the top right, in the row of the title.

import { say } from '../core/say.ts';
import { attributes, html } from './html.ts';
import type { Attributes } from './html.ts';
import { haIcon } from './icon.ts';

/** `tap`: how the card knows a tap on it. The card has the styles of a button (button.ts). */
export const closeButton = (tap: Attributes = {}, label = say('Close')) =>
  html`<button class="btn round x" ${attributes(tap)} aria-label=${label}>${haIcon('mdi:close')}</button>`;
