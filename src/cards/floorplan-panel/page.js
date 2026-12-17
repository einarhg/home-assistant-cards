// The card's page: header (clock, summary line, chips, buttons), the plan with the side panel, the smoke
// banner, the room sheet, the laundry popup and the toast. The card fills the parts by id.

import { esc } from '../../shared/text.js';

export const pageHtml = (c) =>
  [
    '<div class="bg" id="bg"></div><div class="shade"></div><div class="alarm"></div>',
    '<div class="root" id="root">',
    '<div class="head glass"><div class="clock"><div class="t" id="time">--:--</div><div class="d" id="date"></div></div><div class="hsep"></div><div class="sum"><div class="s1" id="sum1"></div><div class="s2" id="sum2"></div></div>',
    '<div class="chips">',
    '<div class="chip al" id="alc" data-alert style="display:none"><ha-icon icon="mdi:alert-outline"></ha-icon><div class="tx"><div class="a" id="al-a"></div></div></div>',
    '<button class="chip dn" id="dnb" data-dn aria-label="Open the downstairs door"><ha-icon icon="mdi:door-open"></ha-icon><div class="tx"><div class="a" id="dn-t">Open downstairs</div></div></button>',
    `<div class="chip wx" data-more="${esc(c.weather)}"><ha-icon id="c-wx-i" icon="mdi:weather-cloudy"></ha-icon><div class="tx"><div class="a" id="c-wx-a"></div><div class="b" id="c-wx-b"></div></div></div>`,
    '<div class="chip li"><ha-icon id="c-li-i" icon="mdi:lightbulb-group"></ha-icon><div class="tx"><div class="a" id="c-li-a"></div><div class="b" id="c-li-b"></div></div></div>',
    `<div class="chip lk" data-more="${esc(c.lock)}"><ha-icon id="c-lk-i" icon="mdi:lock"></ha-icon><div class="tx"><div class="a" id="c-lk-a"></div><div class="b" id="c-lk-b"></div></div></div>`,
    '<div class="chip ht"><ha-icon id="c-ht-i" icon="mdi:radiator"></ha-icon><div class="tx"><div class="a" id="c-ht-a"></div><div class="b" id="c-ht-b"></div></div></div></div>',
    '<button class="hbtn" id="heatb" data-act="heat" title="Heat view"><ha-icon icon="mdi:thermometer"></ha-icon></button><button class="hbtn" id="gnb" data-act="night"><ha-icon icon="mdi:weather-night"></ha-icon><span id="gnb-t">Goodnight</span></button><button class="alloff" id="alloff"><ha-icon icon="mdi:lightbulb-group-off-outline"></ha-icon><span id="alloff-t">All off</span></button></div>',
    '<div class="main"><div class="stage" id="stage"><div class="plan" id="plan"></div></div><div class="side" id="rail"></div></div></div>',
    '<div class="banner"><ha-icon icon="mdi:smoke-detector-alert"></ha-icon>Smoke detected</div>',
    '<div class="sheet" id="sheet"><div class="sh-head" id="sh-head"></div><div class="sh-body" id="sh-body"></div></div>',
    '<div class="wpop" id="wpop"><div class="wcol"><button class="x" data-act="wclose" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button><div class="wbox" id="wbox"></div></div></div>',
    '<div class="toast" id="toast"></div>',
  ].join('');
