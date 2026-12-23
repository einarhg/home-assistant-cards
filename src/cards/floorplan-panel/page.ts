// The card's page: the top bar (clock, summary line, tabs, warnings), the plan with the side panel or another
// tab's screen, the smoke banner, the room sheet, popups, what flies and the toast. The card fills the parts by id.

import { closeButton } from '../../ui/close.ts';
import { haIcon } from '../../ui/icon.ts';
import { tabsHtml } from './tabs-part.ts';
import { esc } from '../../core/text.ts';
import type { Floor, Home } from '../../home/home.ts';

/** A button per floor, when there are several. */
const floorsHtml = ({ floors }: Home, floor: Floor) => floors.length < 2 ? ''
  : `<div class="seg floors" role="group" aria-label="Floor">${floors.map(({ id, name }) =>
    `<button class="${id === floor.id ? 'on' : ''}" data-floor="${esc(id)}" aria-pressed="${id === floor.id}">${esc(name)}</button>`).join('')}</div>`;

export const pageHtml = (home: Home, floor: Floor) =>
  [
    '<div class="bg" id="bg"></div><div class="shade"></div><div class="alarm"></div>',
    '<div class="root" id="root">',
    '<div class="head"><div class="clock"><div class="h1" id="time">--:--</div><div class="h2" id="date"></div></div><div class="hsep"></div>',
    '<div class="sum"><div class="s1" id="sum1"></div><div class="s2" id="sum2"></div></div>',
    tabsHtml(home),
    '<div class="chips">',
    '<button class="chip al warn" id="alc" aria-haspopup="dialog" aria-label="Warnings" data-alert style="display:none">',
    `${haIcon('mdi:alert-outline')}<b id="al-n"></b></button>`,
    '</div></div>',
    '<div class="main"><div class="stage" id="stage"><div class="plan" id="plan"></div>',
    floorsHtml(home, floor),
    '<div class="overlay" id="overlay"></div></div><div class="side" id="rail"></div></div><div class="screen" id="screen"></div></div>',
    tabsHtml(home, true),
    '<div class="smoke banner"><ha-icon icon="mdi:smoke-detector-alert"></ha-icon>Smoke detected</div>',
    '<div class="sheet" id="sheet"><div class="sh-head" id="sh-head"></div><div class="sh-body" id="sh-body"></div></div>',
    `<div class="ov wpop" id="wpop"><div class="wcol">${closeButton('data-act="wclose"')}<div class="wbox" id="wbox"></div></div></div>`,
    '<div class="sky" id="sky"></div><div class="toast" id="toast"></div>',
  ].filter(Boolean).join('');
