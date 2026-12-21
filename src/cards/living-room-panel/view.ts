// The two pages as HTML, from what model.js read. Taps are data-act attributes (index.js handles them).

import { panelLinks } from '../../shared/panels.ts';
import { toastCss } from '../../shared/styles.ts';
import { dialSvg } from '../../shared/dial.ts';
import { levelBarHtml } from '../../shared/level-bar.ts';
import { esc } from '../../shared/text.ts';
import { MODES } from './config.ts';
import type { LivingConfig } from './config.ts';
import type { readHome, readMusic } from './model.ts';

type HomeModel = ReturnType<typeof readHome>;
type HeaderChip = HomeModel['chips'][number];

const tapAttrs = (act: HeaderChip['act']) =>
  !act ? '' : `data-act="${act.act}"${act.ent ? ` data-ent="${esc(act.ent)}"` : ''}${act.path ? ` data-path="${act.path}"` : ''} style="cursor:pointer"`;

const chip = (x: HeaderChip) => `<div class="chip${x.cls ? ` ${x.cls}` : ''}" ${tapAttrs(x.act)}><ha-icon icon="${x.icon}"></ha-icon>${esc(x.text)}</div>`;

/** The light bulb button, lit in the light's colour. */
function bulbSvg(l: HomeModel['light']) {
  return [
    '<svg viewBox="-6 -9 76 76">',
    l.on ? `<circle class="halo" cx="32" cy="27" r="28" fill="${l.color}" opacity=".35"/>` : '',
    `<path d="M32 6 C20 6 12 15 12 26 c0 7 4 11 8 15 c2 2 3 4 3 7 h18 c0 -3 1 -5 3 -7 c4 -4 8 -8 8 -15 C52 15 44 6 32 6z" fill="${l.on ? l.color : 'none'}" ${l.on ? `style="filter:drop-shadow(0 0 7px ${l.color})"` : ''} stroke="#fff" stroke-width="2.4" opacity="${l.on ? 1 : 0.5}"/>`,
    '<rect x="23" y="52" width="18" height="4" rx="2" fill="#fff" opacity=".55"/><rect x="26" y="58" width="12" height="3" rx="1.5" fill="#fff" opacity=".55"/></svg>',
  ].join('');
}

/** The humidity line over the last 24 h. */
function sparkSvg(values: number[]) {
  if (values.length <= 2) return '<svg viewBox="0 0 200 60" preserveAspectRatio="none"></svg>';
  const lo = Math.min(...values);
  const span = Math.max(Math.max(...values) - lo, 4);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 200).toFixed(1)},${(54 - ((v - lo) / span) * 46).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 200 60" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ad0ff" stop-opacity=".55"/><stop offset="1" stop-color="#6ad0ff" stop-opacity="0"/></linearGradient></defs><polygon points="0,60 ${pts} 200,60" fill="url(#sg)"/><polyline points="${pts}" fill="none" stroke="#8fe0ff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

const smokeHtml = (on: boolean) => (on ? '<div class="smoke"><ha-icon icon="mdi:smoke-detector-alert"></ha-icon><b>SMOKE DETECTED</b></div>' : '');

export function homeHtml(h: HomeModel, c: LivingConfig, css: string) {
  const t = h.thermostat;
  const l = h.light;
  const glow = l.on ? `radial-gradient(circle at 72% 62%,${l.color.replace('rgb(', 'rgba(').replace(')', ',.26)')},rgba(0,0,0,0) 62%)` : 'none';
  const modes = t.modes
    .map((m) => {
      const look = MODES[m] || { icon: 'mdi:thermostat', color: '#8a94ad' };
      return `<button class="mode ${m === t.mode ? 'on' : ''}" style="--mc:${look.color}" data-act="mode" data-mode="${esc(m)}" aria-label="${esc(m)}"><ha-icon icon="${look.icon}"></ha-icon></button>`;
    })
    .join('');
  const scenes = h.scenes.map((s) => `<button class="pill scn" data-act="scene" data-ent="${esc(s.entity)}"><ha-icon icon="${esc(s.icon)}"></ha-icon>${esc(s.name)}</button>`).join('');
  return [
    `<style>${css}${toastCss}</style>`,
    `<div class="bg" style="background:${h.background}"></div><div class="shade"></div><div class="glow" style="background:${glow}"></div>`,
    panelLinks('wall'),
    '<div class="root">',
    `<div class="head"><div><div class="place">${esc(c.name)}</div><div class="h1 clk">${esc(h.clock.time)}</div><div class="h2 dt">${esc(h.clock.date)}</div></div><div class="chips">${h.chips.map(chip).join('')}</div></div>`,
    c.climate && `<div class="card therm"><div class="dial">${dialSvg(t, c.climate, true)}</div><div class="ctl"><button class="rb" data-act="minus" aria-label="Lower"><ha-icon icon="mdi:minus"></ha-icon></button><div class="modes">${modes}</div><button class="rb" data-act="plus" aria-label="Raise"><ha-icon icon="mdi:plus"></ha-icon></button></div></div>`,
    c.light && `<div class="card light" style="--g:${l.on ? l.color : '#8a94ad'}"><div class="lrow"><button class="bulbbtn" data-act="light" aria-label="Toggle light">${bulbSvg(l)}</button><div class="lt" data-act="more" data-ent="${esc(c.light)}"><div class="lname">${esc(l.name)}</div><div class="lpct" id="lpct">${l.offline ? 'Offline' : l.dimmable ? l.pct + '<small>%</small>' : l.on ? 'On' : 'Off'}</div></div></div>`,
    c.light && l.dimmable && levelBarHtml({ level: l.on ? l.pct : 0, rgb: l.rgb, on: l.on, icon: 'mdi:brightness-6', name: 'Brightness', value: l.on ? `${l.pct}%` : 'Off', attrs: 'id="lsl"' }),
    c.light && `<div class="scenes">${scenes}</div></div>`,
    '<div class="act">',
    h.scooter ? `<button class="abtn ${h.scooter.on ? 'on' : ''}" data-act="scooter"><ha-icon icon="mdi:scooter-electric"></ha-icon><span>${esc(h.scooter.name)}</span></button>` : '',
    c.vacuum && `<button class="abtn ${h.cleaning ? 'on' : ''}" data-act="cleanup"><ha-icon icon="${h.cleaning ? 'mdi:home-import-outline' : 'mdi:robot-vacuum'}"></ha-icon><span>${h.cleaning ? 'Stop & go home' : 'Start cleanup'}</span><small>${esc(h.vacuumText)}</small></button>`,
    c.goodnight && `<button class="abtn ${h.goodnight.on ? 'on' : ''}" data-act="goodnight"><ha-icon icon="mdi:weather-night"></ha-icon><span>${esc(h.goodnight.name)}</span></button>`,
    '</div>',
    c.humidity && `<div class="card hum"><div class="hv"><b>${h.humidity == null ? '–' : Math.round(h.humidity)}%</b><span>Humidity</span></div><div class="spark">${sparkSvg(h.history)}</div></div>`,
    '</div>',
    '<div class="toast"></div>',
    smokeHtml(h.smoke),
  ].filter(Boolean).join('');
}

/** The music page: the shared player, big, over the cover art (or the sky), with a back button. */
export function musicHtml(m: ReturnType<typeof readMusic>, css: string, player: string, name: string, hasPlex: boolean, showPlex: boolean) {
  return [
    `<style>${css}${toastCss}</style>`,
    m.art && !showPlex ? `<div class="artbg" style="background-image:url('${esc(m.art)}')"></div>` : `<div class="bg" style="background:${m.background}"></div>`,
    '<div class="shade"></div>',
    panelLinks('media'),
    `<div class="media-head"><button class="rb back" data-act="nav" data-path="home" aria-label="Back"><ha-icon icon="mdi:arrow-left"></ha-icon></button>
      <strong>${esc(name)}</strong>
      ${hasPlex ? `<div class="sources"><button data-act="source" data-source="plex" aria-pressed="${showPlex}">Plex</button><button data-act="source" data-source="music" aria-pressed="${!showPlex}">Music</button></div>` : ''}
    </div>`,
    `<div class="mroot mus">${player}</div>`,
    '<div class="toast"></div>',
    smokeHtml(m.smoke),
  ].join('');
}
