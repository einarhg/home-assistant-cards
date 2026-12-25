// The card's page: the top bar (clock, summary line, tabs, warnings), the plan with the side panel, the banner for danger, the room
// sheet, popups, what flies and the toast. The card fills the parts by id.

import { closeButton } from '../../ui/close.ts';
import { haIcon } from '../../ui/icon.ts';
import { menuButton } from '../../ui/menu.ts';
import { tabsHtml } from './tabs-part.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import type { Floor, Home } from '../../home/home.ts';

/** A button per floor, when there are several. */
const floorsHtml = ({ floors }: Home, floor: Floor) => floors.length < 2 ? ''
  : `<div class="seg floors" role="group" aria-label="${say('Floor')}">${floors.map(({ id, name }) =>
    `<button class="${id === floor.id ? 'on' : ''}" data-floor="${esc(id)}" aria-pressed="${id === floor.id}">${esc(name)}</button>`).join('')}</div>`;

/** Puts the floors' buttons under the plan, or at the top of the panel that slides over it. */
export function placeFloors(root: ShadowRoot, onPanel: boolean) {
  const floors = root.querySelector('.floors');
  if (!floors || onPanel === !floors.closest('.stage')) return;
  if (onPanel) root.getElementById('rail')!.before(floors);
  else root.getElementById('plan')!.after(floors);
}

/** Slides the side panel up over the plan, as far as its edge can still be tapped below the top bar, or back. */
export function slidePanel(root: ShadowRoot) {
  const page = root.getElementById('root')!;
  const room = root.getElementById('rail')!.getBoundingClientRect().top - root.querySelector('.head')!.getBoundingClientRect().bottom;
  page.scrollTo({ top: page.scrollTop > 20 ? 0 : Math.min(room, 0.6 * page.clientHeight), behavior: 'smooth' });
}

export const pageHtml = (home: Home, floor: Floor) =>
  [
    '<div class="bg" id="bg"></div><div class="shade"></div><div class="alarm"></div>',
    '<div class="root" id="root">',
    `<div class="head">${menuButton()}<div class="clock"><div class="h1" id="time">--:--</div><div class="h2" id="date"></div></div><div class="hsep"></div>`,
    '<div class="sum"><div class="s1" id="sum1"></div><div class="s2" id="sum2"></div></div>',
    tabsHtml(home),
    '<div class="chips">',
    `<button class="chip al warn" id="alc" aria-haspopup="dialog" aria-label="${say('Warnings')}" data-alert style="display:none">`,
    `${haIcon('mdi:alert-outline')}<b id="al-n"></b></button>`,
    '</div></div>',
    '<div class="main"><div class="stage" id="stage"><div class="plan" id="plan"></div>',
    floorsHtml(home, floor),
    '<div class="overlay" id="overlay"></div></div><div class="side" id="rail"></div></div></div>',
    tabsHtml(home, true),
    `<div class="danger banner" role="alert">${haIcon('mdi:alert')}<span id="danger"></span></div>`,
    '<div class="sheet" id="sheet"><div class="sh-head" id="sh-head"></div><div class="sh-body" id="sh-body"></div></div>',
    `<div class="ov wpop" id="wpop"><div class="wcol">${closeButton({ 'data-act': 'wclose' })}<div class="wbox" id="wbox"></div></div></div>`,
    '<div class="sky" id="sky"></div><div class="toast" id="toast"></div>',
  ].filter(Boolean).join('');
