// The card's page: the top bar, the plan with what lies over it and the side panel, the banner for danger, the room sheet, popups, what
// flies and the toast. It is drawn once for a floor. Each of the card's parts draws what is in its own places, by their ids
// (HomeMap.fill).

import { closeButton } from '../../ui/close.ts';
import { still } from '../../ui/still.ts';
import { html, nothing } from '../../ui/html.ts';
import { menuButton } from '../../ui/menu.ts';
import { tabsOf } from '../../home/tabs.ts';
import { say } from '../../core/say.ts';
import { FLOORS_GAP } from './layout.ts';
import type { FloorsPlace } from './layout.ts';
import type { Floor, Home } from '../../home/home.ts';

/** A button per floor, when there are several. One with a symbol says its name to a mouse and a screen reader. */
const floorsHtml = ({ floors }: Home, floor: Floor) => (floors.length < 2 ? ''
  : html`<div class="pick floors" role="group" aria-label=${say('Floor')}>${floors.map(({ id, name, short }) => {
    const whole = short === name ? nothing : name;
    return html`<button data-floor=${id} title=${whole} aria-label=${whole}
      aria-pressed=${id === floor.id}>${short}</button>`;
  })}</div>`);

/** How much of the height the floors' buttons need in a row, and of the width in a column, however they are now. 0 without any. */
export function floorsSize(root: ShadowRoot) {
  const floors = root.querySelector<HTMLElement>('.floors');
  if (!floors) return { row: 0, column: 0 };
  const now = floors.classList.contains('column');
  floors.classList.remove('column');
  const row = floors.offsetHeight + FLOORS_GAP;
  floors.classList.add('column');
  const column = floors.offsetWidth + FLOORS_GAP;
  floors.classList.toggle('column', now);
  return { row, column };
}

/** Puts the floors' buttons under the plan, beside it, or at the top of the panel that slides over it. */
export function placeFloors(root: ShadowRoot, place: FloorsPlace) {
  const floors = root.querySelector('.floors');
  if (!floors) return;
  floors.classList.toggle('column', place === 'beside');
  const onPanel = place === 'panel';
  if (onPanel === !floors.closest('.stage')) return;
  if (onPanel) root.getElementById('rail')!.before(floors);
  else root.getElementById('plan')!.after(floors);
}

/** The panel has slid up over the plan. */
const isUp = (root: ShadowRoot) => root.getElementById('root')!.scrollTop > 20;

/** How far the panel can still slide up before its edge is right below the top bar, where it can be tapped. Less than 0: it is under the bar. */
const roomAbove = (root: ShadowRoot) =>
  root.getElementById('rail')!.getBoundingClientRect().top - root.querySelector('.head')!.getBoundingClientRect().bottom;

/** Slides the side panel up over the plan, as far as its edge can still be tapped below the top bar, or back. */
export function slidePanel(root: ShadowRoot) {
  const page = root.getElementById('root')!;
  page.scrollTo({ top: isUp(root) ? 0 : Math.min(roomAbove(root), 0.6 * page.clientHeight), behavior: still(root) ? 'auto' : 'smooth' });
  if (still(root)) nameEdge(root);
}

/** The panel's edge says to a screen reader what a tap on it does now. It follows the scrolling, which a busy browser tells of late: a jump says so itself. */
export function nameEdge(root: ShadowRoot) {
  const up = isUp(root), edge = root.querySelector('.grip');
  edge?.setAttribute('aria-expanded', String(up));
  edge?.setAttribute('aria-label', say(up ? 'Back to the map' : 'More below the map'));
}

/** Slides the panel up just as far as this control of it needs to show whole, or `most`. Never down: whoever slid it further has it there. */
export function reveal(root: ShadowRoot, control: string, most = Infinity) {
  const page = root.getElementById('root')!, el = root.querySelector(control);
  if (!el) return;
  const hidden = el.getBoundingClientRect().bottom + 10 - page.getBoundingClientRect().bottom;
  const by = Math.min(Math.max(hidden, 0), most);
  // Back below the top bar is a jump: Firefox ends a slide halfway when the panel gets shorter meanwhile, as when there are no posters after all.
  if (by) page.scrollBy({ top: by, behavior: still(root) || by < 0 ? 'auto' : 'smooth' });
  if (still(root)) nameEdge(root);
}

/** The same for a menu that has the panel to itself. A long one shows from its top: the panel's edge stops at the top bar, or comes back to it. */
export const revealMenu = (root: ShadowRoot, menu: string) => reveal(root, menu, roomAbove(root));

/** Scrolls a box as little as it takes to show all of `el` below `top`, or its upper part where there is no room for more. */
export function bringInto(box: Element, el: Element, top = box.getBoundingClientRect().top) {
  const its = el.getBoundingClientRect();
  box.scrollTop += Math.min(its.top - top, Math.max(0, its.bottom - box.getBoundingClientRect().bottom));
}

/** The tabs, in the top bar and along the bottom edge (`low`). */
const tabsHtml = (home: Home, low = '') => (tabsOf(home).length > 1 ? html`<nav class="pick panels${low}" aria-label=${say('Screens')}></nav>` : '');

/**
 * The cards of the side panel, tab by tab: Home (.rc), Climate (.cm), Lights (.lt), Chores (.cl), and Security or Energy (.dt). Last, what can have
 * all of it. One with nothing in it isn't there, so there are no spaces between their tags (side-styles.ts).
 */
const sideHtml = () => html`<div class="side" id="rail">
  <button class="grip" aria-expanded="false" aria-label=${say('More below the map')}><i></i></button>
  <div class="rc" id="rc-act"></div><div class="rc" id="rc-mu"></div><div class="card rc" id="rc-wx"></div>
  <div class="cm" id="climate-all"></div><div class="pick cm" id="climate-view" role="group" aria-label=${say('Colours on the map')}></div>
  <div class="card cm" id="climate-room"></div>
  <div class="lt" id="lights-all"></div><div class="card lt" id="lights-room"></div>
  <div class="card rc cl" id="chore-vac"></div><div class="cl" id="chore-wash"></div>
  <div class="card rc dt" id="device-tab"></div>
  <div class="card" id="media-deck"></div><div id="media-film"></div></div>`;

export const pageHtml = (home: Home, floor: Floor) => html`<div class="bg" id="bg"></div><div class="shade"></div><div class="alarm"></div>
  <div class="root" id="root">
    <div class="head">${menuButton()}<div class="clock" id="clock"></div><div class="hsep"></div><div class="sum" id="sum"></div>${tabsHtml(home)}
      <div class="chips" id="chips"></div></div>
    <div class="main"><div class="stage" id="stage">
      <div class="around" id="around"><canvas class="ground" id="ground0"></canvas><canvas class="ground" id="ground1"></canvas></div>
      <div class="plan" id="plan"></div>${floorsHtml(home, floor)}
      <div class="overlay" id="overlay" role="group" tabindex="-1"></div></div>${sideHtml()}</div></div>
  ${tabsHtml(home, ' low')}<dialog class="more-tabs" aria-label=${say('More screens')}></dialog>
  <div class="danger banner" id="danger" role="alert"></div>
  <div class="sheet" id="sheet"><div class="sh-head" id="sh-head"></div><div class="sh-body" id="sh-body"></div></div>
  <div class="ov wpop" id="wpop"><div class="wcol">${closeButton({ 'data-act': 'wclose' })}<div class="wbox" id="wbox"></div></div></div>
  <div class="sky" id="sky"></div><div class="toast" id="toast" role="status"></div>${home.photos ? html`<div id="photos"></div>` : ''}`;
