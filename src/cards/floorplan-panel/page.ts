// The card's page: header (clock, summary line, chips, buttons), the plan with the side panel, the smoke
// banner, the room sheet, the laundry popup and the toast. The card fills the parts by id.

import { esc } from '../../shared/text.ts';
import { LAYERS } from './layers.ts';

import type { MapConfig } from './config.ts';

export const pageHtml = (c: MapConfig) =>
  [
    '<div class="bg" id="bg"></div><div class="shade"></div><div class="alarm"></div>',
    '<div class="root" id="root">',
    '<div class="head"><div class="clock"><div class="h1" id="time">--:--</div><div class="h2" id="date"></div>',
    c.climate_path && '<button class="quick-temp" data-shortcut="climate" aria-label="Open heating by room" title="Heating by room"><span id="indoor">Climate</span></button>',
    '</div><div class="hsep"></div>',
    c.climate_path ? '<button class="sum" data-shortcut="climate" aria-label="Open heating by room" title="Heating by room"><span class="s1" id="sum1"></span><span class="s2" id="sum2"></span></button>'
      : '<div class="sum"><div class="s1" id="sum1"></div><div class="s2" id="sum2"></div></div>',
    '<div class="chips">',
    '<button class="chip layer-toggle" type="button" popovertarget="layers" aria-label="Map view" title="Map view"><ha-icon icon="mdi:layers-outline"></ha-icon></button>',
    '<div id="layers" class="layers" popover role="group" aria-label="Map view">',
    ...LAYERS.map(({ id, name, icon }) => `<button type="button" data-view="${id}"><ha-icon icon="mdi:${icon}" aria-hidden="true"></ha-icon>${name}</button>`),
    '</div>',
    '<button class="chip al warn" id="alc" aria-haspopup="dialog" aria-label="Warnings" data-alert style="display:none"><ha-icon icon="mdi:alert-outline"></ha-icon><span class="tx"><span class="a" id="al-a"></span></span></button>',
    c.downstairs && `<button class="chip dn" id="dnb" data-dn aria-label="${esc(c.labels.doorAction)}"><ha-icon icon="mdi:door-open"></ha-icon><div class="tx"><div class="a" id="dn-t">${esc(c.labels.downstairs)}</div></div></button>`,
    c.lock && `<div class="chip lk" data-more="${esc(c.lock)}"><ha-icon id="c-lk-i" icon="mdi:lock"></ha-icon><div class="tx"><div class="a" id="c-lk-a"></div></div></div>`,
    c.goodnight && `<button class="chip gn" id="gnb" data-act="night"><ha-icon icon="mdi:weather-night"></ha-icon><span id="gnb-t">${esc(c.labels.night)}</span></button>`,
    '</div></div>',
    '<div class="main"><div class="stage" id="stage"><div class="plan" id="plan"></div></div><div class="side" id="rail"></div></div></div>',
    '<div class="smoke banner"><ha-icon icon="mdi:smoke-detector-alert"></ha-icon>Smoke detected</div>',
    '<div class="sheet" id="sheet"><div class="sh-head" id="sh-head"></div><div class="sh-body" id="sh-body"></div></div>',
    '<div class="ov wpop" id="wpop"><div class="wcol"><button class="x" data-act="wclose" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button><div class="wbox" id="wbox"></div></div></div>',
    '<div class="toast" id="toast"></div>',
  ].filter(Boolean).join('');
