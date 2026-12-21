// The card's page: header (clock, summary line, chips, buttons), the plan with the side panel, the smoke
// banner, the room sheet, the laundry popup and the toast. The card fills the parts by id.

import { esc, isDashboardPath } from '../../shared/text.ts';
import { LAYERS } from './layers.ts';

import type { MapConfig } from './config.ts';

const PANELS = [
  ['overview', 'Overview', 'view-dashboard-outline'],
  ['lights', 'Lights', 'lightbulb-outline'],
  ['climate', 'Climate', 'thermometer'],
  ['media', 'Media', 'play-circle-outline'],
  ['wall', 'Wall', 'tablet-dashboard'],
] as const;

function navigation(paths: MapConfig['panel_paths']) {
  const links = PANELS.filter(([key]) => isDashboardPath(paths[key]));
  if (!links.length) return '';
  return `<nav class="panels seg" aria-label="Panels">
    <button data-panel="map" class="on" aria-current="page" aria-label="Home Map" title="Home Map"><ha-icon icon="mdi:floor-plan"></ha-icon><span>Home Map</span></button>
    ${links.map(([key, name, icon]) => `<button data-panel="${key}" aria-label="${name}" title="${name}"><ha-icon icon="mdi:${icon}"></ha-icon><span>${name}</span></button>`).join('')}
  </nav>`;
}

export const pageHtml = (c: MapConfig) =>
  [
    '<div class="bg" id="bg"></div><div class="shade"></div><div class="alarm"></div>',
    '<div class="root" id="root">',
    '<div class="head"><div class="clock"><div class="h1" id="time">--:--</div><div class="h2" id="date"></div>',
    c.heating && '<button class="quick-temp" data-shortcut="climate" aria-label="Open heating by room" title="Heating by room"><span id="indoor">Climate</span></button>',
    '</div><div class="hsep"></div>',
    c.heating ? '<button class="sum" data-shortcut="climate" aria-label="Open heating by room" title="Heating by room"><span class="s1" id="sum1"></span><span class="s2" id="sum2"></span></button>'
      : '<div class="sum"><div class="s1" id="sum1"></div><div class="s2" id="sum2"></div></div>',
    navigation(c.panel_paths),
    '<div class="chips">',
    '<button class="chip al warn" id="alc" aria-haspopup="dialog" aria-label="Warnings" data-alert style="display:none"><ha-icon icon="mdi:alert-outline"></ha-icon><span class="tx"><span class="a" id="al-a"></span></span></button>',
    c.lock && `<button class="chip lk" data-more="${esc(c.lock)}"><ha-icon id="c-lk-i" icon="mdi:lock"></ha-icon><span class="tx"><span class="a" id="c-lk-a"></span></span></button>`,
    '</div></div>',
    '<div class="main"><div class="stage" id="stage"><div class="plan" id="plan"></div>',
    '<button class="chip layer-toggle" type="button" popovertarget="layers" aria-label="Map view" title="Map view"><ha-icon icon="mdi:layers-outline"></ha-icon></button>',
    '<div id="layers" class="layers" popover role="group" aria-label="Map view">',
    ...LAYERS.map(({ id, name, icon }) => `<button type="button" data-view="${id}"><ha-icon icon="mdi:${icon}" aria-hidden="true"></ha-icon>${name}</button>`),
    '</div></div><div class="side" id="rail"></div></div></div>',
    '<div class="smoke banner"><ha-icon icon="mdi:smoke-detector-alert"></ha-icon>Smoke detected</div>',
    '<div class="sheet" id="sheet"><div class="sh-head" id="sh-head"></div><div class="sh-body" id="sh-body"></div></div>',
    '<div class="ov wpop" id="wpop"><div class="wcol"><button class="x" data-act="wclose" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button><div class="wbox" id="wbox"></div></div></div>',
    '<div class="toast" id="toast"></div>',
  ].filter(Boolean).join('');
