// The pages, from what model.ts read. Taps are data-act attributes (index.ts handles them).

import { dialSvg } from '../../features/climate/dial.ts';
import { bulbSvg } from '../../ui/bulb.ts';
import { armedAttributes, twoTapName } from '../../ui/confirm-tap.ts';
import { attributes, html, nothing, svg } from '../../ui/html.ts';
import type { Attributes, Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { SOFT } from '../../ui/styles.ts';
import { WARMTH_SCALE, levelBarHtml } from '../../ui/level-bar.ts';
import { say } from '../../core/say.ts';
import { cap, cssUrl } from '../../core/text.ts';
import { modeName } from '../../devices/climate/thermostat.ts';
import { alarmPage } from './alarm.ts';
import { MODES } from './config.ts';
import { coverRows, coverTile } from './covers.ts';
import { buttonsThatFit } from './space.ts';
import type { homePage, readAlarmPage, readCoverPage, readLights, readMovie, readMusic } from './model.ts';

type HomeModel = ReturnType<typeof homePage>;
type HeaderChip = HomeModel['chips'][number];

const tapOf = (tap: HeaderChip['act']): Attributes => (tap ? {
  'data-act': tap.act, 'data-ent': tap.ent || undefined, 'data-path': tap.path || undefined, 'data-id': tap.id || undefined,
} : {});

/** The time for the clock. AM and PM are small: the panel is narrow, and 12 hours take more space than 24. */
export function clockHtml(time: string) {
  const [, hours, half] = /^(.*?)\s*([AP]M)?$/i.exec(time)!;
  return html`${hours}${half ? html`<small> ${half}</small>` : ''}`;
}

const chip = ({ act, cls, icon, text }: HeaderChip) => (act
  ? html`<button class="btn${cls ? ` ${cls}` : ''}" ${attributes({ ...tapOf(act), ...(act.armed && armedAttributes(true, say('Mark emptied'))) })}>${
    haIcon(icon)}${act.armed == null ? text : twoTapName(act.armed, text)}</button>`
  : html`<div class="chip${cls ? ` ${cls}` : ''}">${haIcon(icon)}${text}</div>`);

/** The way to the player that has no room on a low screen. Beside the others there is no room for its name. */
const playerChip = () => html`<button class="btn round" data-act="nav" data-path="music" aria-label=${say('Music')}>${haIcon('mdi:music')}</button>`;

/** The humidity line over the last 24 h. */
function sparkSvg(values: number[]) {
  if (values.length <= 2) return html`<svg viewBox="0 0 200 60" preserveAspectRatio="none"></svg>`;
  const lo = Math.min(...values);
  const span = Math.max(Math.max(...values) - lo, 4);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 200).toFixed(1)},${(54 - ((v - lo) / span) * 46).toFixed(1)}`).join(' ');
  return html`<svg viewBox="0 0 200 60" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stop-color="#6ad0ff" stop-opacity=".55"/><stop offset="1" stop-color="#6ad0ff" stop-opacity="0"/>
    </linearGradient></defs>${svg`<polygon points="0,60 ${pts} 200,60" fill="url(#sg)"></polygon>
    <polyline points=${pts} fill="none" stroke="#8fe0ff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"
      vector-effect="non-scaling-stroke"></polyline>`}</svg>`;
}

const dangerHtml = (danger: HomeModel['danger']) => (danger ? html`<div class="danger" role="alert">${haIcon(danger.icon)}<b>${danger.text}</b></div>` : '');

const skyHtml = (background: string) => html`<div class="bg" style="background:${background}"></div><div class="shade"></div>`;
const backHtml = () => html`<button class="btn round back" data-act="nav" data-path="home" aria-label=${say('Back')}>${haIcon('mdi:arrow-left')}</button>`;
/** A page that is opened from another one, with the way back. */
const pageHtml = (m: Pick<HomeModel, 'background' | 'danger'>, body: Html) => html`${skyHtml(m.background)}${backHtml()}${body}${dangerHtml(m.danger)}`;

/**
 * The room's light: one big dimmer to drag anywhere on, its bulb switching it; then its lamps, one icon each in
 * its own colour (opens the Lights page); then the two scenes.
 */
function lightTile(h: HomeModel, short: boolean) {
  const l = h.light, name = String(l.name);
  const value = h.allApart ? say('Each light on its own') : l.offline ? say('Offline') : !l.on ? say('Off') : l.dimmable ? `${l.pct}%` : say('On');
  const bulb = bulbSvg(l.on ? l.color : null, { box: '-6 -9 76 76' });
  const dimmer = levelBarHtml({
    disabled: l.offline || !l.dimmable,
    level: l.on ? l.pct : 0, rgb: l.rgb, on: l.on, name, label: say('{name} brightness', { name }), value, attrs: { id: 'lsl' },
    cls: `tall${value.length > 8 ? ' long' : ''}`,
    iconHtml: h.allApart ? html`<span class="lvb-i">${bulb}</span>`
      : html`<button class="lvb-i" data-act="light" aria-label=${say(l.on ? 'Turn off' : 'Turn on')}>${bulb}</button>`,
  });
  const lamps = h.lamps.map(({ on, na, rgb, icon }) =>
    html`<span class="lamp${on ? ' on' : ''}${na ? ' na' : ''}" style="--lc:${rgb.join(',')}">${haIcon(icon)}</span>`);
  return html`<div class="card light">${dimmer}
    ${lamps.length ? html`<button class="btn lamps" data-act="nav" data-path="lights" aria-label=${say('Each lamp')}>${lamps}
      <ha-icon class="go" icon="mdi:chevron-right"></ha-icon></button>` : ''}
    ${short ? '' : scenesHtml(h)}</div>`;
}

/** The room's favourite scenes. */
const scenesHtml = ({ scenes }: HomeModel) => (scenes.length ? html`<div class="scenes">${scenes.map(({ entity, icon = 'mdi:palette', name }) =>
  html`<button class="btn" data-act="scene" data-ent=${entity}>${haIcon(icon)}${name}</button>`)}</div>` : '');

/** So many modes of a thermostat fit below − and +. Fewer are beside them. */
const MOST_MODES = 3;

function thermostatTile(h: HomeModel) {
  const t = h.thermostat;
  const mode = (m: string, look: string, tap: Attributes) => {
    const { icon, color } = MODES[m] || { icon: 'mdi:thermostat', color: '#8a94ad' };
    // It has its colour only while the thermostat is at work.
    return html`<button class=${look} style="--c:${t.heating || t.cooling ? color : SOFT}" ${attributes(tap)}>${haIcon(icon)}</button>`;
  };
  // More of them would be too small for a finger: then the one it is in opens the thermostat's details, which have them all.
  const modes = t.modes.length > MOST_MODES
    ? mode(t.mode, 'btn round on modes', { 'data-act': 'more', 'data-ent': h.climate, 'aria-label': say('Modes: now {mode}', { mode: modeName(t.mode) }) })
    : html`<div class="pick modes" role="group" aria-label=${say('Thermostat mode')}>${t.modes.map((m) =>
      mode(m, 'mode', { 'data-act': 'mode', 'data-mode': m, 'aria-label': modeName(m), 'aria-pressed': m === t.mode }))}</div>`;
  const step = (act: 'minus' | 'plus', label: string) =>
    html`<button class="btn round${t.target == null ? ' dis' : ''}" data-act=${act} aria-label=${label}>${haIcon(`mdi:${act}`)}</button>`;
  return html`<div class="card therm"><div class="dial">${dialSvg(t, h.climate, { large: true })}</div>
    <div class="ctl${t.modes.length === MOST_MODES ? ' tall' : ''}">
      ${step('minus', say('Lower'))}${step('plus', say('Raise'))}${modes}</div></div>`;
}

/** `note`: a line below its name. `off`: it can't be used now. */
interface ButtonLook { note?: string; twoTaps?: boolean | undefined; armed?: boolean; off?: boolean }
/** Films, the robots and the room's own buttons. */
function buttonsOf(h: HomeModel) {
  const button = (look: string, tap: Attributes, icon: string, name: string, x: ButtonLook = {}) => {
    const { note, twoTaps, armed = false, off } = x;
    return html`<button class="btn tile${look}" ${attributes({ ...tap, ...armedAttributes(armed, name) })} ?disabled=${off}>${haIcon(icon)}<span>${
      twoTaps ? twoTapName(armed, name) : name}</span>${note ? html`<small>${note}</small>` : ''}</button>`;
  };
  return [
    ...(h.films ? [button('', { 'data-act': 'nav', 'data-path': 'movie' }, 'mdi:movie-open-outline', h.films)] : []),
    ...h.vacuums.map(({ id, cleaning, name, text, offline, ...taps }) => button(cleaning ? ' on' : ' ', { 'data-act': 'cleanup', 'data-id': id },
      cleaning ? 'mdi:home-import-outline' : 'mdi:robot-vacuum', name, { note: text, off: offline, ...taps })),
    ...h.actions.map(({ on, key, icon, name, ...taps }) => button(on ? ' on' : ' ', { 'data-act': 'action', 'data-id': key }, icon, name, taps)),
  ];
}

const humidityTile = (h: HomeModel) => html`<div class="card low hum">
  <div class="hv"><b>${h.humidity == null ? '–' : Math.round(h.humidity)}%</b><span>${say('Humidity')}</span></div>
  <div class="spark">${sparkSvg(h.history)}</div></div>`;

/** The low tile: the one-row player while something is loaded, else the humidity. */
const lowTile = (h: HomeModel, player: Html | '') => (player ? html`<div class="card low">${player}</div>` : h.hasHumidity ? humidityTile(h) : '');

/** What a low screen has no room for on Home. */
function restOf(h: HomeModel, player: Html | '') {
  const buttons = buttonsOf(h), fit = buttonsThatFit(h);
  const others = [scenesHtml(h), lowTile(h, player)].filter(Boolean);
  // A page for one button isn't worth a tap: that button goes where the way to the page would be.
  return others.length || buttons.length > fit + 1 ? { first: buttons.slice(0, fit), rest: buttons.slice(fit), others } : { first: buttons, rest: [], others };
}

/** The page More of a low screen. */
export function restHtml(h: HomeModel, player: Html | '') {
  const { rest, others } = restOf(h, player);
  return pageHtml(h, html`<div class="rest"><div class="lh"><b>${h.name}</b></div>${rest.length ? html`<div class="act">${rest}</div>` : ''}${others}</div>`);
}

const restButton = () => html`<button class="btn tile" data-act="nav" data-path="rest">${haIcon('mdi:dots-horizontal')}<span>${say('More')}</span></button>`;

/**
 * The home page. `player` is the one-row player, shown instead of the humidity while something is loaded. The clock ticks on its own.
 * `short`: there is only room for what is used most, and a way to the rest.
 */
export function homeHtml(h: HomeModel, player: Html | '', short = false) {
  const { light: l } = h, { first, rest, others } = restOf(h, player);
  const buttons = !short ? buttonsOf(h) : rest.length || others.length ? [...first, restButton()] : first;
  // Below the curtains there is less room for them.
  const layout = short && h.covers && buttons.length === 2 ? ' two' : !h.covers || buttons.length < 3 ? '' : buttons.length === 3 ? ' rows' : ' two';
  const glow = l.on ? `radial-gradient(circle at 72% 62%,${l.color.replace('rgb(', 'rgba(').replace(')', ',.26)')},rgba(0,0,0,0) 62%)` : 'none';
  return html`${skyHtml(h.background)}<div class="glow" style="background:${glow}"></div>
    <div class="root${h.covers ? ' with-cov' : ''}">
      <div class="head"><div class="when"><div class="h1 clk"></div><div class="h2 dt"></div></div>
        <div class="chips">${h.chips.map(chip)}${short && h.player ? playerChip() : ''}</div></div>
      ${h.climate ? thermostatTile(h) : ''}
      ${h.hasLight ? lightTile(h, short) : ''}
      ${h.covers ? coverTile(h.covers) : ''}
      <div class="act${layout}">${buttons}</div>
      ${short ? '' : lowTile(h, player)}
    </div>
    ${dangerHtml(h.danger)}`;
}

/** The Lights page: a bar per lamp (drag to dim, its icon switches it), the warmth of the lit ones, every scene. */
export function lightsHtml(m: ReturnType<typeof readLights>) {
  const together = m.lamps.filter(({ apart }) => !apart); // what the button for all of them switches
  const on = together.filter((lamp) => lamp.on).length;
  const lamps = m.lamps.map((lamp, k) => levelBarHtml({
    disabled: lamp.na || !lamp.dimmable, level: lamp.pct, rgb: lamp.rgb, on: lamp.on, name: lamp.name, note: lamp.apart ? say('On its own') : '',
    value: lamp.na ? say('Offline') : !lamp.on ? say('Off') : lamp.dimmable ? `${lamp.pct}%` : say('On'),
    cls: 'tall', attrs: { 'data-lamp': k },
    iconHtml: html`<button class="lvb-i" data-act="lamp" data-k=${k} aria-label=${say(lamp.on ? 'Turn {name} off' : 'Turn {name} on', { name: lamp.name })}>${
      haIcon(lamp.icon)}</button>`,
  }));
  const all = () => html`<button class="btn" data-act="lamps">${haIcon('mdi:power')}${say(on ? 'All off [button]' : 'All on [button]')}</button>`;
  // Four rows fit. With more scenes than two columns hold, narrower buttons have the icon above the name.
  const columns = Math.max(2, Math.ceil(m.scenes.length / 4));
  const scenes = m.scenes.map(({ id, icon, name }) =>
    html`<button class="btn${columns > 2 ? ' tile' : ''}" data-act="scene" data-ent=${id}>${haIcon(icon)}<span>${cap(name)}</span></button>`);
  const warmth = levelBarHtml({
    disabled: !m.warmth, range: m.warmth ?? undefined,
    level: m.warmth?.level ?? 0, scale: WARMTH_SCALE, icon: 'mdi:thermometer', name: say('Warmth'), value: '',
    cls: m.warmth ? 'warm' : 'warm dis', attrs: { id: 'warm' },
  });
  return pageHtml(m, html`<div class="lights"><div class="lh"><b>${say('{name} lights', { name: m.name })}</b>
        <span>${m.lamps.some((lamp) => lamp.on) ? together.length ? say('{n} of {all} on', { n: on, all: together.length })
          : say('Each light on its own') : say('All off')}</span></div>
      <div class="lgrid">${lamps}${together.length ? all() : ''}</div>
      <div class="lside">${warmth}
        <div class="lsc" style=${columns > 2 ? `grid-template:none/repeat(${columns},minmax(0,1fr))` : nothing}>${scenes}</div></div></div>`);
}

/** The page of the curtains: a row for each. */
export const coversHtml = ({ covers, ...m }: ReturnType<typeof readCoverPage>) =>
  pageHtml(m, html`<div class="covers"><div class="lh"><b>${covers?.name}</b></div>${covers ? coverRows(covers) : ''}</div>`);

/** The page of the alarm. */
export const alarmHtml = ({ alarm, covers, name, ...m }: ReturnType<typeof readAlarmPage>) => pageHtml(m, alarmPage(name, alarm, covers, clockHtml));

/** The Movie night page, with the menu that other cards have too. */
export const movieHtml = (m: ReturnType<typeof readMovie>, menu: HTMLElement) =>
  pageHtml(m, html`<div class="movie">${menu}</div>`);

/**
 * The music page: the shared player, big, over the cover art (or the sky), with a back button. While a film plays on
 * the TV it shows that, and two buttons switch between them. `film`: the film player's name and icon.
 */
export function musicHtml(m: ReturnType<typeof readMusic>, player: Html | '', film: { name: string; icon: string }, showFilm: boolean) {
  const source = (id: string, icon: string, label: string, on: boolean) =>
    html`<button class="btn round" data-act="source" data-source=${id} aria-label=${label} aria-pressed=${on}>${haIcon(icon)}</button>`;
  return html`${m.art && !showFilm ? html`<div class="artbg" style="background-image:${cssUrl(m.art)}"></div><div class="shade"></div>` : skyHtml(m.background)}
    ${backHtml()}
    ${m.film ? html`<div class="sources">${source('film', film.icon, film.name, showFilm)}${source('music', 'mdi:music', say('Music'), !showFilm)}</div>` : ''}
    <div class="mroot">${player}</div>
    ${dangerHtml(m.danger)}`;
}
