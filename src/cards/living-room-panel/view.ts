// The pages as HTML, from what model.ts read. Taps are data-act attributes (index.ts handles them).

import { dialSvg } from '../../shared/dial.ts';
import { WARMTH_SCALE, levelBarHtml } from '../../shared/level-bar.ts';
import { SCENE_ICONS } from '../../shared/scenes.ts';
import { cap, esc } from '../../shared/text.ts';
import { MODES } from './config.ts';
import type { LivingConfig } from './config.ts';
import type { readHome, readLights, readMovie, readMusic } from './model.ts';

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

const skyHtml = (background: string) => `<div class="bg" style="background:${background}"></div><div class="shade"></div>`;
const backHtml = '<button class="rb back" data-act="nav" data-path="home" aria-label="Back"><ha-icon icon="mdi:arrow-left"></ha-icon></button>';

/**
 * The room's light: one big dimmer to drag anywhere on, its bulb switching it; then its lamps, one icon each in
 * its own colour (opens the Lights page); then the two scenes.
 */
function lightTile(h: HomeModel) {
  const l = h.light;
  const value = l.offline ? 'Offline' : !l.on ? 'Off' : l.dimmable ? `${l.pct}%` : 'On';
  const dimmer = levelBarHtml({
    level: l.on ? l.pct : 0, rgb: l.rgb, on: l.on, name: String(l.name), label: `${l.name} brightness`, value, cls: 'tall', attrs: 'id="lsl"',
    iconHtml: `<button class="lvb-i bulb" data-act="light" aria-label="Turn ${l.on ? 'off' : 'on'}">${bulbSvg(l)}</button>`,
  });
  const lamps = h.lamps.map((lamp) => `<span class="lamp${lamp.on ? ' on' : ''}${lamp.na ? ' na' : ''}" style="--lc:${lamp.rgb.join(',')}"><ha-icon icon="${esc(lamp.icon)}"></ha-icon></span>`).join('');
  const scenes = h.scenes.map((s) => `<button class="pill scn" data-act="scene" data-ent="${esc(s.entity)}"><ha-icon icon="${esc(s.icon)}"></ha-icon>${esc(s.name)}</button>`).join('');
  return [
    '<div class="card light">', dimmer,
    lamps && `<button class="lamps" data-act="nav" data-path="lights" aria-label="Each lamp">${lamps}<ha-icon class="go" icon="mdi:chevron-right"></ha-icon></button>`,
    scenes && `<div class="scenes">${scenes}</div>`,
    '</div>',
  ].join('');
}

/** The home page. `player` is the one-row player, shown instead of the humidity while something is loaded. */
export function homeHtml(h: HomeModel, c: LivingConfig, player: string) {
  const t = h.thermostat;
  const l = h.light;
  const glow = l.on ? `radial-gradient(circle at 72% 62%,${l.color.replace('rgb(', 'rgba(').replace(')', ',.26)')},rgba(0,0,0,0) 62%)` : 'none';
  const modes = t.modes
    .map((m) => {
      const look = MODES[m] || { icon: 'mdi:thermostat', color: '#8a94ad' };
      return `<button class="mode ${m === t.mode ? 'on' : ''}" style="--mc:${look.color}" data-act="mode" data-mode="${esc(m)}" aria-label="${esc(m)}"><ha-icon icon="${look.icon}"></ha-icon></button>`;
    })
    .join('');
  return [
    `${skyHtml(h.background)}<div class="glow" style="background:${glow}"></div>`,
    '<div class="root">',
    `<div class="head"><div class="when"><div class="h1 clk">${esc(h.clock.time)}</div><div class="h2 dt">${esc(h.clock.date)}</div></div><div class="chips">${h.chips.map(chip).join('')}</div></div>`,
    c.climate && `<div class="card therm"><div class="dial">${dialSvg(t, c.climate, true)}</div><div class="ctl"><button class="rb" data-act="minus" aria-label="Lower"><ha-icon icon="mdi:minus"></ha-icon></button><div class="modes">${modes}</div><button class="rb" data-act="plus" aria-label="Raise"><ha-icon icon="mdi:plus"></ha-icon></button></div></div>`,
    c.light && lightTile(h),
    '<div class="act">',
    c.movie && '<button class="abtn" data-act="nav" data-path="movie"><ha-icon icon="mdi:movie-open-outline"></ha-icon><span>Movie night</span></button>',
    h.scooter ? `<button class="abtn ${h.scooter.on ? 'on' : ''}" data-act="scooter"><ha-icon icon="mdi:scooter-electric"></ha-icon><span>${esc(h.scooter.name)}</span></button>` : '',
    c.vacuum && `<button class="abtn ${h.cleaning ? 'on' : ''}" data-act="cleanup"><ha-icon icon="${h.cleaning ? 'mdi:home-import-outline' : 'mdi:robot-vacuum'}"></ha-icon><span>${h.cleaning ? 'Stop & go home' : c.vacuum_room == null ? 'Start cleanup' : 'Vacuum this room'}</span><small>${esc(h.vacuumText)}</small></button>`,
    c.goodnight && `<button class="abtn ${h.goodnight.on ? 'on' : ''}" data-act="goodnight"><ha-icon icon="mdi:weather-night"></ha-icon><span>${esc(h.goodnight.name)}</span></button>`,
    '</div>',
    player ? `<div class="card low">${player}</div>`
      : c.humidity && `<div class="card low hum"><div class="hv"><b>${h.humidity == null ? '–' : Math.round(h.humidity)}%</b><span>Humidity</span></div><div class="spark">${sparkSvg(h.history)}</div></div>`,
    '</div>',
    smokeHtml(h.smoke),
  ].filter(Boolean).join('');
}

/** The Lights page: a bar per lamp (drag to dim, its icon switches it), the warmth of the lit ones, every scene. */
export function lightsHtml(m: ReturnType<typeof readLights>) {
  const on = m.lamps.filter((lamp) => lamp.on).length;
  const lamps = m.lamps.map((lamp, k) => levelBarHtml({
    level: lamp.pct, rgb: lamp.rgb, on: lamp.on, name: lamp.name, value: lamp.na ? 'Offline' : !lamp.on ? 'Off' : lamp.dimmable ? `${lamp.pct}%` : 'On',
    cls: 'tall', attrs: `data-lamp="${k}"`,
    iconHtml: `<button class="lvb-i" data-act="lamp" data-k="${k}" aria-label="Turn ${esc(lamp.name)} ${lamp.on ? 'off' : 'on'}"><ha-icon icon="${esc(lamp.icon)}"></ha-icon></button>`,
  })).join('');
  // Four rows fit. With more scenes than two columns hold, narrower buttons have the icon above the name.
  const columns = Math.max(2, Math.ceil(m.scenes.length / 4));
  const scenes = m.scenes.map((s) => `<button class="${columns > 2 ? 'abtn' : 'pill'}" data-act="scene" data-ent="${esc(s.id)}"><ha-icon icon="${SCENE_ICONS[s.k] || 'mdi:palette'}"></ha-icon><span>${esc(cap(s.nm))}</span></button>`).join('');
  return [
    skyHtml(m.background), backHtml,
    `<div class="lights"><div class="lh"><b>${esc(m.name)} lights</b><span>${on ? `${on} of ${m.lamps.length} on` : 'All off'}</span></div>`,
    `<div class="lgrid">${lamps}<button class="pill" data-act="light"><ha-icon icon="mdi:power"></ha-icon>${on ? 'All off' : 'All on'}</button></div>`,
    `<div class="lside">${levelBarHtml({ level: m.warmth?.level ?? 0, scale: WARMTH_SCALE, icon: 'mdi:thermometer', name: 'Warmth', value: '', cls: m.warmth ? 'warm' : 'warm dis', attrs: 'id="warm"' })}<div class="lsc"${columns > 2 ? ` style="grid-template:none/repeat(${columns},minmax(0,1fr))"` : ''}>${scenes}</div></div></div>`,
    smokeHtml(m.smoke),
  ].join('');
}

/** The Movie night page: a place for the shared menu (index.ts puts it in). */
export const movieHtml = (m: ReturnType<typeof readMovie>) => `${skyHtml(m.background)}${backHtml}<div class="movie"></div>${smokeHtml(m.smoke)}`;

/**
 * The music page: the shared player, big, over the cover art (or the sky), with a back button. While Plex plays on
 * the TV it shows Plex, and two buttons switch between them.
 */
export function musicHtml(m: ReturnType<typeof readMusic>, player: string, showPlex: boolean) {
  const source = (id: string, label: string, on: boolean) =>
    `<button class="rb${on ? ' on' : ''}" data-act="source" data-source="${id}" aria-label="${label}" aria-pressed="${on}"><ha-icon icon="mdi:${id}"></ha-icon></button>`;
  return [
    m.art && !showPlex ? `<div class="artbg" style="background-image:url('${esc(m.art)}')"></div><div class="shade"></div>` : skyHtml(m.background),
    backHtml,
    m.plex ? `<div class="sources">${source('plex', 'Plex', showPlex)}${source('music', 'Music', !showPlex)}</div>` : '',
    `<div class="mroot">${player}</div>`,
    smokeHtml(m.smoke),
  ].join('');
}
