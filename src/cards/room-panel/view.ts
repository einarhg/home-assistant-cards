// The pages as HTML, from what model.ts read. Taps are data-act attributes (index.ts handles them).

import { dialSvg } from '../../features/climate/dial.ts';
import { bulbSvg } from '../../ui/bulb.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { WARMTH_SCALE, levelBarHtml } from '../../ui/level-bar.ts';
import { say } from '../../core/say.ts';
import { cap, cssUrl, esc } from '../../core/text.ts';
import { modeName } from '../../devices/climate/thermostat.ts';
import { MODES } from './config.ts';
import type { homePage, readLights, readMovie, readMusic } from './model.ts';

type HomeModel = ReturnType<typeof homePage>;
type HeaderChip = HomeModel['chips'][number];

function tapAttrs(tap: HeaderChip['act']) {
  if (!tap) return '';
  const attrs = [['act', tap.act], ['ent', tap.ent], ['path', tap.path], ['id', tap.id]].filter(([, value]) => value);
  return `${attrs.map(([name, value]) => `data-${name}="${esc(value)}"`).join(' ')} style="cursor:pointer"`;
}

/** The time for the clock. AM and PM are small: the panel is narrow, and 12 hours take more space than 24. */
export const clockHtml = (time: string) => esc(time).replace(/\s*([AP]M)$/i, '<small> $1</small>');

const chip = (x: HeaderChip) => `<div class="chip${x.cls ? ` ${x.cls}` : ''}" ${tapAttrs(x.act)}>${haIcon(x.icon)}${esc(x.text)}</div>`;

/** The humidity line over the last 24 h. */
function sparkSvg(values: number[]) {
  if (values.length <= 2) return '<svg viewBox="0 0 200 60" preserveAspectRatio="none"></svg>';
  const lo = Math.min(...values);
  const span = Math.max(Math.max(...values) - lo, 4);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 200).toFixed(1)},${(54 - ((v - lo) / span) * 46).toFixed(1)}`).join(' ');
  return [
    '<svg viewBox="0 0 200 60" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">',
    '<stop offset="0" stop-color="#6ad0ff" stop-opacity=".55"/><stop offset="1" stop-color="#6ad0ff" stop-opacity="0"/>',
    `</linearGradient></defs><polygon points="0,60 ${pts} 200,60" fill="url(#sg)"/>`,
    `<polyline points="${pts}" fill="none" stroke="#8fe0ff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"`,
    ' vector-effect="non-scaling-stroke"/></svg>',
  ].join('');
}

const dangerHtml = (danger: HomeModel['danger']) => (danger ? `<div class="danger" role="alert">${haIcon(danger.icon)}<b>${esc(danger.text)}</b></div>` : '');

const skyHtml = (background: string) => `<div class="bg" style="background:${background}"></div><div class="shade"></div>`;
const backHtml = () => `<button class="rb back" data-act="nav" data-path="home" aria-label="${say('Back')}">${haIcon('mdi:arrow-left')}</button>`;

/**
 * The room's light: one big dimmer to drag anywhere on, its bulb switching it; then its lamps, one icon each in
 * its own colour (opens the Lights page); then the two scenes.
 */
function lightTile(h: HomeModel) {
  const l = h.light, name = String(l.name);
  const value = l.offline ? say('Offline') : !l.on ? say('Off') : l.dimmable ? `${l.pct}%` : say('On');
  const bulb = bulbSvg(l.on ? l.color : null, { box: '-6 -9 76 76' });
  const dimmer = levelBarHtml({
    level: l.on ? l.pct : 0, rgb: l.rgb, on: l.on, name, label: say('{name} brightness', { name }), value, attrs: 'id="lsl"',
    cls: `tall${value.length > 8 ? ' long' : ''}`,
    iconHtml: `<button class="lvb-i" data-act="light" aria-label="${say(l.on ? 'Turn off' : 'Turn on')}">${bulb}</button>`,
  });
  const lamps = h.lamps.map(({ on, na, rgb, icon }) =>
    `<span class="lamp${on ? ' on' : ''}${na ? ' na' : ''}" style="--lc:${rgb.join(',')}">${haIcon(icon)}</span>`).join('');
  const scenes = h.scenes.map(({ entity, icon = 'mdi:palette', name }) =>
    `<button class="pill scn" data-act="scene" data-ent="${esc(entity)}">${haIcon(icon)}${esc(name)}</button>`).join('');
  return [
    '<div class="card light">', dimmer,
    lamps && [
      `<button class="lamps" data-act="nav" data-path="lights" aria-label="${say('Each lamp')}">${lamps}`,
      '<ha-icon class="go" icon="mdi:chevron-right"></ha-icon></button>',
    ].join(''),
    scenes && `<div class="scenes">${scenes}</div>`,
    '</div>',
  ].join('');
}

/** So many modes of a thermostat fit beside − and +. */
const MOST_MODES = 3;

/** The home page. `player` is the one-row player, shown instead of the humidity while something is loaded. */
export function homeHtml(h: HomeModel, player: Html | string) {
  const t = h.thermostat;
  const l = h.light;
  const glow = l.on ? `radial-gradient(circle at 72% 62%,${l.color.replace('rgb(', 'rgba(').replace(')', ',.26)')},rgba(0,0,0,0) 62%)` : 'none';
  const mode = (m: string, attrs: string) => {
    const { icon, color } = MODES[m] || { icon: 'mdi:thermostat', color: '#8a94ad' };
    // It glows only while the thermostat is at work.
    const look = `class="mode${m !== t.mode ? '' : t.heating || t.cooling ? ' on live' : ' on'}" style="--mc:${color}"`;
    return `<button ${look} ${attrs}>${haIcon(icon)}</button>`;
  };
  // More of them would be too small for a finger: then the one it is in opens the thermostat's details, which have them all.
  const now = esc(say('Modes: now {mode}', { mode: modeName(t.mode) }));
  const modes = t.modes.length > MOST_MODES ? mode(t.mode, `data-act="more" data-ent="${esc(h.climate)}" aria-label="${now}"`)
    : t.modes.map((m) => mode(m, `data-act="mode" data-mode="${esc(m)}" aria-label="${esc(modeName(m))}" aria-pressed="${m === t.mode}"`)).join('');
  const step = (act: 'minus' | 'plus', label: string) =>
    `<button class="rb${t.target == null ? ' dis' : ''}" data-act="${act}" aria-label="${label}">${haIcon(`mdi:${act}`)}</button>`;
  const button = (look: string, tap: string, icon: string, name: string, note = '') =>
    `<button class="abtn${look}" ${tap}>${haIcon(icon)}<span>${name}</span>${note && `<small>${esc(note)}</small>`}</button>`;
  const humidity = h.humidity == null ? '–' : Math.round(h.humidity);
  return [
    `${skyHtml(h.background)}<div class="glow" style="background:${glow}"></div>`,
    '<div class="root">',
    `<div class="head"><div class="when"><div class="h1 clk">${clockHtml(h.clock.time)}</div><div class="h2 dt">${esc(h.clock.date)}</div></div>`,
    `<div class="chips">${h.chips.map(chip).join('')}</div></div>`,
    h.climate && [
      `<div class="card therm"><div class="dial">${dialSvg(t, h.climate, { large: true })}</div>`,
      `<div class="ctl">${step('minus', say('Lower'))}${step('plus', say('Raise'))}<div class="modes">${modes}</div></div></div>`,
    ].join(''),
    h.hasLight && lightTile(h),
    '<div class="act">',
    h.films && button('', 'data-act="nav" data-path="movie"', 'mdi:movie-open-outline', esc(h.films)),
    ...h.vacuums.map(({ id, cleaning, single, text }) => button(cleaning ? ' on' : ' ', `data-act="cleanup" data-id="${esc(id)}"`,
      cleaning ? 'mdi:home-import-outline' : 'mdi:robot-vacuum', say(cleaning ? 'Stop & go home' : single ? 'Vacuum this room' : 'Start cleanup'), text)),
    ...h.actions.map(({ on, run, icon, name }) => button(on ? ' on' : ' ', `data-act="action" data-id="${esc(run)}"`, icon, esc(name))),
    '</div>',
    player ? `<div class="card low">${player}</div>`
      : h.hasHumidity && [
        `<div class="card low hum"><div class="hv"><b>${humidity}%</b><span>${say('Humidity')}</span></div>`,
        `<div class="spark">${sparkSvg(h.history)}</div></div>`,
      ].join(''),
    '</div>',
    dangerHtml(h.danger),
  ].filter(Boolean).join('');
}

/** The Lights page: a bar per lamp (drag to dim, its icon switches it), the warmth of the lit ones, every scene. */
export function lightsHtml(m: ReturnType<typeof readLights>) {
  const on = m.lamps.filter((lamp) => lamp.on).length;
  const lamps = m.lamps.map((lamp, k) => levelBarHtml({
    level: lamp.pct, rgb: lamp.rgb, on: lamp.on, name: lamp.name, 
    value: lamp.na ? say('Offline') : !lamp.on ? say('Off') : lamp.dimmable ? `${lamp.pct}%` : say('On'),
    cls: 'tall', attrs: `data-lamp="${k}"`,
    iconHtml: [
      `<button class="lvb-i" data-act="lamp" data-k="${k}" aria-label="${esc(say(lamp.on ? 'Turn {name} off' : 'Turn {name} on', { name: lamp.name }))}">`,
      haIcon(lamp.icon), '</button>',
    ].join(''),
  })).join('');
  // Four rows fit. With more scenes than two columns hold, narrower buttons have the icon above the name.
  const columns = Math.max(2, Math.ceil(m.scenes.length / 4));
  const scenes = m.scenes.map(({ id, icon, name }) =>
    `<button class="${columns > 2 ? 'abtn' : 'pill'}" data-act="scene" data-ent="${esc(id)}">${haIcon(icon)}<span>${esc(cap(name))}</span></button>`).join('');
  const warmth = levelBarHtml({
    level: m.warmth?.level ?? 0, scale: WARMTH_SCALE, icon: 'mdi:thermometer', name: say('Warmth'), value: '',
    cls: m.warmth ? 'warm' : 'warm dis', attrs: 'id="warm"',
  });
  return [
    skyHtml(m.background), backHtml(),
    `<div class="lights"><div class="lh"><b>${esc(say('{name} lights', { name: m.name }))}</b>`,
    `<span>${on ? say('{n} of {all} on', { n: on, all: m.lamps.length }) : say('All off')}</span></div>`,
    `<div class="lgrid">${lamps}<button class="pill" data-act="light">${haIcon('mdi:power')}${say(on ? 'All off [button]' : 'All on [button]')}</button></div>`,
    `<div class="lside">${warmth}`,
    `<div class="lsc"${columns > 2 ? ` style="grid-template:none/repeat(${columns},minmax(0,1fr))"` : ''}>${scenes}</div></div></div>`,
    dangerHtml(m.danger),
  ].join('');
}

/** The Movie night page: a place for the shared menu (index.ts puts it in). */
export const movieHtml = (m: ReturnType<typeof readMovie>) => `${skyHtml(m.background)}${backHtml()}<div class="movie"></div>${dangerHtml(m.danger)}`;

/**
 * The music page: the shared player, big, over the cover art (or the sky), with a back button. While a film plays on
 * the TV it shows that, and two buttons switch between them. `film`: the film player's name and icon.
 */
export function musicHtml(m: ReturnType<typeof readMusic>, player: Html | string, film: { name: string; icon: string }, showFilm: boolean) {
  const source = (id: string, icon: string, label: string, on: boolean) =>
    `<button class="rb${on ? ' on' : ''}" data-act="source" data-source="${id}" aria-label="${esc(label)}" aria-pressed="${on}">${haIcon(icon)}</button>`;
  const sources = () => source('film', film.icon, film.name, showFilm) + source('music', 'mdi:music', say('Music'), !showFilm);
  return [
    m.art && !showFilm ? `<div class="artbg" style="background-image:${esc(cssUrl(m.art))}"></div><div class="shade"></div>` : skyHtml(m.background),
    backHtml(),
    m.film ? `<div class="sources">${sources()}</div>` : '',
    `<div class="mroot">${player}</div>`,
    dangerHtml(m.danger),
  ].join('');
}
