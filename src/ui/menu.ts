// Home Assistant's own side menu. On a narrow screen it is folded away, and only the top bar has a button for it. When
// kiosk mode hides that bar, nothing leads to the rest of Home Assistant any more: then the card has the button.

import { say } from '../core/say.ts';
import { html } from './html.ts';
import { haIcon } from './icon.ts';

/** Up to this width Home Assistant folds its menu away. */
const FOLDED = '(max-width:870px)';

const lengthOf = (style: CSSStyleDeclaration, name: string) => parseFloat(style.getPropertyValue(name));

/** The height of Home Assistant's top bar above the card, in pixels: 0 when it is hidden, NaN when nothing says (headerHeight in styles.ts). */
export function barHeight(card: Element) {
  const style = getComputedStyle(card);
  const kiosk = lengthOf(style, '--kiosk-header-height');
  return Number.isNaN(kiosk) ? lengthOf(style, '--header-height') : kiosk;
}

/** Whether the menu is there and nothing on the screen opens it. A home that hides the menu too wants it so. */
export const menuIsStuck = (card: Element, hass: { kioskMode?: boolean } | undefined) =>
  barHeight(card) === 0 && matchMedia(FOLDED).matches && !hass?.kioskMode
  && lengthOf(getComputedStyle(card), '--kiosk-sidebar-width') !== 0;

export const menuButton = () => html`<button class="menu" data-menu aria-label=${say('Home Assistant’s menu')}>${haIcon('mdi:menu')}</button>`;

/** Opens the menu. The event must leave the card's shadow root. */
export const openMenu = (card: EventTarget) => card.dispatchEvent(new CustomEvent('hass-toggle-menu', { bubbles: true, composed: true }));
