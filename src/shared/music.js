// The music player: one player used by every card (the Home Map's side panel and popup, the overview,
// the Living Room panel's music page, the fancy music card). playerHtml() draws it, playerCss styles it,
// bindPlayer() makes its buttons, volume and progress bar work, tickPlayers() moves the progress bars.
// Also: the Music Assistant players, and opening the music library window (music-library.js).

import { areaName, attrOf, isMissing, openMoreInfo, stateObj, stateOf } from './ha.js';
import { defineMusicLibrary } from './music-library.js';
import { clamp } from './num.js';
import { INK, PAPER, SKY, SKY_INK, u } from './styles.js';
import { esc } from './text.js';

/** Everything a card shows about a media player. */
export function readPlayer(hass, id) {
  const st = stateObj(hass, id);
  const a = (st && st.attributes) || {};
  const state = st ? st.state : 'unavailable';
  const playing = state === 'playing';
  const paused = state === 'paused';
  // Something loaded: playing, paused, or a last song still shown. Otherwise invite to pick music.
  const loaded = playing || paused || (!!a.media_title && !isMissing(state) && state !== 'off' && state !== 'standby');
  const pic = loaded ? a.entity_picture_local || a.entity_picture : '';
  const vol = parseFloat(a.volume_level);
  return {
    state,
    playing,
    idle: !loaded,
    muted: !!a.is_volume_muted,
    shuffle: !!a.shuffle,
    art: pic ? (hass.hassUrl && pic.charAt(0) === '/' ? hass.hassUrl(pic) : pic) : '',
    status: playing ? 'Now playing' : paused ? 'Paused' : loaded ? 'Last played' : state === 'off' ? 'Off' : 'Music',
    title: loaded ? a.media_title || 'Playing' : 'Nothing playing',
    subtitle: loaded ? [a.media_artist, a.media_album_name].filter(Boolean).join(' · ') : 'Pick a playlist, station or album',
    volume: Number.isFinite(vol) ? Math.round(100 * vol) : null, // 0–100
    name: areaName(hass, id) || a.friendly_name || 'Speaker', // its room, else its own name
  };
}

/** A position just sought to, per player, shown for a few seconds until HA reports it. */
const seeks = {};

/** Where the track is now (seconds): its reported position plus the time since, while playing. Null when unknown. */
export function playPosition(hass, id) {
  const a = (stateObj(hass, id) || {}).attributes || {};
  const duration = parseFloat(a.media_duration);
  let position = parseFloat(a.media_position);
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return null;
  const playing = stateOf(hass, id) === 'playing';
  if (playing && a.media_position_updated_at) {
    const since = (Date.now() - Date.parse(a.media_position_updated_at)) / 1e3;
    if (Number.isFinite(since) && since > 0) position += since;
  }
  const seek = seeks[id];
  if (seek && Date.now() - seek.t < 3000) position = seek.p + (playing ? (Date.now() - seek.t) / 1e3 : 0);
  return { position: clamp(position, 0, duration), duration };
}

/** The drawing inside each button icon (a 24×24 viewBox). Parts with class "f" are filled. */
export const ICON_PATHS = {
  prev: '<path class="f" d="M18 19 9 12l9-7v14Z"/><path d="M6 5v14"/>',
  play: '<path class="f" d="M8.5 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L10 4.64a1 1 0 0 0-1.5.86Z"/>',
  pause: '<rect class="f" x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect class="f" x="13.9" y="5" width="3.6" height="14" rx="1.2"/>',
  next: '<path class="f" d="m6 5 9 7-9 7V5Z"/><path d="M18 5v14"/>',
  muted: '<path class="f" d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 6 6M22 9l-6 6"/>',
  sound: '<path class="f" d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  library: '<path d="M3 6h13M3 12h9M3 18h9M21 15V6"/><circle cx="18.5" cy="16.5" r="2.5"/>',
  power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
};

/** Button icons (CSS: musicCss.icons). */
export const ICONS = Object.fromEntries(Object.entries(ICON_PATHS).map(([k, v]) => [k, `<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${v}</svg>`]));

/** A track time from seconds: "3:07", or "1:02:05" past an hour; "0:00" for none. */
export function trackTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const x = Math.floor(sec);
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const s = String(x % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

/** Bouncing equaliser bars shown while playing. */
export const eqBars = () => [0, 1, 2, 3, 4].map((i) => `<i style="animation-delay:-${(0.23 * i).toFixed(2)}s"></i>`).join('');

/** CSS pieces: the icon look, used by the player and the music library. */
export const musicCss = {
  icons:
    '.mi{width:50%;height:50%;display:block;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.mi .f{fill:currentColor;stroke-width:1.2}',
};

/**
 * The player, for media player `id`:
 *   art (tap: music library), "Now playing · name", title and artist (tap: HA's details),
 *   progress bar with times (tap to jump), or "Choose music" when nothing is loaded,
 *   shuffle, previous, play/pause, next, music library, then mute and volume (and power).
 * It is a card of its own, the same everywhere: its sizes follow its own width (see playerCss).
 * opts: name    the name after the status (default: the speaker's room, else its HA name)
 *       page    the whole-page layout (Living Room music page): big art beside the rest, no card frame,
 *               sized by the page's --page-u
 *       volume  false: no mute button and volume slider
 *       power   a power button after the volume
 *       extra   HTML added at the end (e.g. a row of speakers)
 * Buttons carry data-pl="<action>" (see bindPlayer).
 */
export function playerHtml(hass, id, opts = {}) {
  const p = readPlayer(hass, id);
  const name = opts.name != null ? opts.name : p.name;
  const pos = playPosition(hass, id);
  const pct = pos ? ((pos.position / pos.duration) * 100).toFixed(2) : 0;
  const vol = p.volume == null ? 0 : p.volume;
  const button = (act, icon, label, cls = '') => `<button class="${cls}" data-pl="${act}" aria-label="${label}">${ICONS[icon]}</button>`;
  const art = p.art ? ` style="background-image:url('${esc(p.art).replace(/'/g, '%27')}')"` : '';
  return [
    `<div class="pl${opts.page ? ' page' : ''}" data-ent="${esc(id)}"><div class="pl-in">`,
    `<div class="pl-top"><button class="pl-art${p.art ? ' pic' : ''}" data-pl="lib" aria-label="Music library"${art}><ha-icon icon="mdi:music"></ha-icon></button>`,
    `<div class="pl-tt" data-pl="info"><div class="pl-k">${p.playing ? `<span class="eq">${eqBars()}</span>` : ''}<span>${esc(p.status)}${name ? ` · ${esc(name)}` : ''}</span></div>`,
    `<div class="pl-t">${esc(p.title)}</div><div class="pl-s">${esc(p.subtitle) || '&nbsp;'}</div></div></div>`,
    p.idle
      ? '<button class="pl-pick" data-pl="lib"><ha-icon icon="mdi:music-box-multiple"></ha-icon>Choose music</button>'
      : `<div class="pl-prog${pos ? '' : ' off'}"><div class="pl-bar" data-pl="seek"><i style="width:${pct}%"></i></div><div class="pl-times"><span class="pl-pos">${trackTime(pos ? pos.position : 0)}</span><span class="pl-dur">${pos ? '-' + trackTime(pos.duration - pos.position) : ''}</span></div></div>`,
    '<div class="pl-ctl">',
    button('shuf', 'shuffle', 'Shuffle', p.shuffle ? 'pl-sh on' : 'pl-sh'),
    button('prev', 'prev', 'Previous'),
    button('pp', p.playing ? 'pause' : 'play', 'Play or pause', 'pl-pp'),
    button('next', 'next', 'Next'),
    button('lib', 'library', 'Music library'),
    '</div>',
    opts.volume === false ? '' : `<div class="pl-vol">${button('mute', p.muted ? 'muted' : 'sound', 'Mute')}<input class="pl-v" type="range" min="0" max="100" step="1" value="${vol}" style="--p:${vol}%" ${p.volume == null ? 'disabled' : ''} aria-label="Volume">${opts.power ? button('power', 'power', 'Power') : ''}</div>`,
    opts.extra ? `<div class="pl-x">${opts.extra}</div>` : '',
    '</div></div>',
  ].join('');
}

/** What playerHtml shows changes with these: a card redraws the player when they change. */
export function playerSignature(hass, id) {
  const s = stateObj(hass, id);
  if (!s) return 'x';
  const a = s.attributes || {};
  return [s.state, a.media_title, a.media_artist, a.media_album_name, a.entity_picture, a.volume_level, a.is_volume_muted, a.shuffle, a.media_duration, a.friendly_name].join('|');
}

/**
 * Makes the players in `root` work. ctx() gives { hass, call(domain, service, data), card, library(id) }:
 * `card` for HA's details dialog, `library(id)` opens the music library for a player.
 * The volume is sent when the slider is let go. volumeDrag(active) holds redraws until HA catches up.
 */
export function bindPlayer(root, ctx) {
  let pointer = null;
  let release;
  root.addEventListener('pointerdown', (ev) => {
    if (!ev.target.classList?.contains('pl-v')) return;
    clearTimeout(release);
    pointer = ev.pointerId;
    ctx().volumeDrag(true);
    // Native range inputs capture the pointer during a drag, including outside the card.
  });
  const finish = (ev) => {
    if (pointer !== ev.pointerId) return;
    pointer = null;
    release = setTimeout(() => ctx().volumeDrag(false), ev.type === 'pointercancel' ? 0 : 600);
  };
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(type, finish);

  const playerOf = (el) => {
    const pl = el.closest && el.closest('.pl');
    return pl && pl.getAttribute('data-ent');
  };
  root.addEventListener('click', (ev) => {
    const el = ev.target.closest && ev.target.closest('[data-pl]');
    const id = el && playerOf(el);
    if (!id) return;
    ev.stopPropagation();
    const { hass, call, card, library } = ctx();
    const media = (service, data = {}) => call('media_player', service, { entity_id: id, ...data });
    const act = el.getAttribute('data-pl');
    if (act === 'pp') media('media_play_pause');
    else if (act === 'prev') media('media_previous_track');
    else if (act === 'next') media('media_next_track');
    else if (act === 'shuf') media('shuffle_set', { shuffle: !attrOf(hass, id, 'shuffle') });
    else if (act === 'mute') toggleMute(call, hass, id);
    else if (act === 'power') media(stateOf(hass, id) === 'off' ? 'turn_on' : 'turn_off');
    else if (act === 'info') openMoreInfo(card, id);
    else if (act === 'lib') library(id);
    else if (act === 'seek') {
      const duration = parseFloat(attrOf(hass, id, 'media_duration'));
      if (!(duration > 0)) return;
      const box = el.getBoundingClientRect();
      const f = clamp((ev.clientX - box.left) / (box.width || 1), 0, 1);
      media('media_seek', { seek_position: Math.round(f * duration) });
      seeks[id] = { p: f * duration, t: Date.now() };
      tickPlayers(root, hass);
    }
  });
  root.addEventListener('input', (ev) => {
    const el = ev.target;
    if (el.classList && el.classList.contains('pl-v')) el.style.setProperty('--p', `${el.value}%`);
  });
  root.addEventListener('change', (ev) => {
    const el = ev.target;
    const id = el.classList && el.classList.contains('pl-v') && playerOf(el);
    if (id) setVolume(ctx().call, id, el.value);
  });
}

/** Moves the progress bars and times of the players in `root` to where the tracks are now. Call every second. */
export function tickPlayers(root, hass) {
  if (!root || !hass) return;
  root.querySelectorAll('.pl[data-ent]').forEach((pl) => {
    const prog = pl.querySelector('.pl-prog');
    if (!prog) return;
    const pos = playPosition(hass, pl.getAttribute('data-ent'));
    prog.classList.toggle('off', !pos);
    if (!pos) return;
    prog.querySelector('i').style.width = `${((pos.position / pos.duration) * 100).toFixed(2)}%`;
    prog.querySelector('.pl-pos').textContent = trackTime(pos.position);
    prog.querySelector('.pl-dur').textContent = `-${trackTime(pos.duration - pos.position)}`;
  });
}

/**
 * The player's look. The player is its own card, and its unit --u is a share of its own width
 * (a container query), so it looks the same in every card: only bigger or smaller as a whole.
 * --pl-max caps the unit (default 8px); a whole-page player sets it higher.
 * Its frame is the house glass (glassCss); --pl-bg replaces the glass where the page behind is unknown.
 */
export const playerCss = `
  ${musicCss.icons}
  @keyframes eq{0%,100%{height:20%}50%{height:100%}}
  .pl{container-type:inline-size;min-width:0;width:100%;max-width:calc(var(--pl-max,8px) * 72)}
  .pl-in{--u:clamp(4.5px,2.2cqw,var(--pl-max,8px));display:flex;flex-direction:column;gap:${u(1.4)};padding:${u(2)} ${u(2.2)} ${u(1.6)};border-radius:${u(3)};color:#fff;
    background:var(--pl-bg,rgba(255,255,255,.07));border:1px solid rgba(255,255,255,.12);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
  .pl button{font:inherit;color:inherit;-webkit-appearance:none;appearance:none;border:0;margin:0;padding:0;background:none;cursor:pointer;transition:scale .12s,opacity .3s,color .3s}
  .pl button:active{scale:.9}
  .pl-top{display:flex;align-items:center;gap:${u(1.6)};min-width:0}
  .pl .pl-art{flex:none;width:${u(9)};height:${u(9)};border-radius:${u(1.6)};background:rgba(255,255,255,.08) center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.45)}
  .pl-art.pic ha-icon{visibility:hidden}
  .pl-art ha-icon{--mdc-icon-size:${u(4.2)}}
  .pl-tt{flex:1;min-width:0;cursor:pointer}
  .pl-k{display:flex;align-items:center;gap:${u(0.8)};font-size:${u(1.5)};letter-spacing:.1em;text-transform:uppercase;opacity:.62;white-space:nowrap;overflow:hidden}
  .pl-k span:last-child{overflow:hidden;text-overflow:ellipsis}
  .pl .eq{display:inline-flex;align-items:flex-end;gap:2px;height:${u(1.6)};flex:none}
  .pl .eq i{width:3px;height:40%;background:${SKY};border-radius:1px;animation:eq .9s ease-in-out infinite}
  .pl-t{font-size:${u(2.4)};font-weight:600;margin-top:${u(0.5)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pl-s{font-size:${u(1.8)};opacity:.7;margin-top:${u(0.3)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pl-prog{display:flex;flex-direction:column;gap:${u(0.6)}}
  .pl-prog.off{visibility:hidden}
  .pl-bar{position:relative;height:${u(0.7)};border-radius:${u(0.35)};background:rgba(255,255,255,.14);cursor:pointer}
  .pl-bar:before{content:"";position:absolute;left:0;right:0;top:${u(-1.4)};bottom:${u(-1.4)}}
  .pl-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:inherit;background:${SKY};transition:width 1s linear}
  .pl-times{display:flex;justify-content:space-between;font-size:${u(1.4)};opacity:.6;font-variant-numeric:tabular-nums}
  .pl .pl-pick{align-self:flex-start;display:flex;align-items:center;gap:${u(0.8)};height:${u(5.4)};padding:0 ${u(2.2)};border-radius:${u(2.7)};background:${PAPER};color:${INK};font-size:${u(1.9)};font-weight:600}
  .pl-pick ha-icon{--mdc-icon-size:${u(2.8)}}
  .pl-ctl{display:flex;align-items:center;justify-content:space-between}
  .pl-prog+.pl-ctl,.pl-pick+.pl-ctl{margin-top:${u(-1)}}
  .pl-ctl button,.pl-vol button{flex:none;width:${u(5.6)};height:${u(5.6)};border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.85}
  .pl-ctl .pl-sh{opacity:.45}
  .pl-ctl .pl-sh.on{opacity:1;color:${SKY}}
  .pl-ctl .pl-pp{width:${u(7.4)};height:${u(7.4)};background:${SKY};color:${SKY_INK};opacity:1;box-shadow:0 0 ${u(2.4)} rgba(125,211,252,.35)}
  .pl-pp .mi{width:44%;height:44%}
  .pl-vol{display:flex;align-items:center;gap:${u(0.8)}}
  .pl .pl-v{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:${u(0.8)};margin:0 ${u(0.6)};border:0;border-radius:${u(0.4)};outline:none;
    background:linear-gradient(90deg,${SKY} 0%,${SKY} var(--p,0%),rgba(255,255,255,.14) var(--p,0%),rgba(255,255,255,.14) 100%)}
  .pl-v::-webkit-slider-thumb{-webkit-appearance:none;width:${u(3.4)};height:${u(3.4)};border-radius:50%;background:#fff;box-shadow:0 0 ${u(1)} rgba(0,0,0,.4);border:0}
  .pl-v::-moz-range-thumb{width:${u(3.4)};height:${u(3.4)};border-radius:50%;background:#fff;border:0}
  .pl-v:disabled{opacity:.35}
  .pl-x{min-width:0}

  .pl.page{max-width:none;container-type:normal}
  .pl.page .pl-in{--u:var(--page-u,1vmin);display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"art tt" "art prog" "art ctl" "art vol" "art x";
    align-items:center;align-content:center;column-gap:${u(7)};row-gap:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}
  .pl.page .pl-top{display:contents}
  .pl.page .pl-art{grid-area:art;width:min(${u(72)},42vw);height:auto;aspect-ratio:1;border-radius:${u(3.4)};box-shadow:0 ${u(3)} ${u(8)} rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)}
  .pl.page .pl-art ha-icon{--mdc-icon-size:${u(18)}}
  .pl.page .pl-tt{grid-area:tt;align-self:end}
  .pl.page .pl-k{font-size:${u(1.9)};gap:${u(1)}}
  .pl.page .eq{height:${u(2.2)}}
  .pl.page .eq i{width:${u(0.5)}}
  .pl.page .pl-t{font-size:${u(5.6)};line-height:1.12;margin-top:${u(1.2)}}
  .pl.page .pl-s{font-size:${u(3)};margin-top:${u(0.8)}}
  .pl.page .pl-prog,.pl.page .pl-pick{grid-area:prog;margin-top:${u(4)}}
  .pl.page .pl-prog{gap:${u(1)}}
  .pl.page .pl-bar{height:${u(1)};border-radius:${u(0.5)}}
  .pl.page .pl-times{font-size:${u(2)}}
  .pl.page .pl-pick{height:${u(8)};padding:0 ${u(4)};border-radius:${u(4)};font-size:${u(2.8)}}
  .pl.page .pl-pick ha-icon{--mdc-icon-size:${u(4.4)}}
  .pl.page .pl-ctl{grid-area:ctl;justify-content:flex-start;gap:${u(3.4)};margin-top:${u(1.6)}}
  .pl.page .pl-ctl button,.pl.page .pl-vol button{width:${u(9)};height:${u(9)}}
  .pl.page .pl-ctl .pl-pp{width:${u(14)};height:${u(14)};box-shadow:0 0 ${u(5)} rgba(125,211,252,.4)}
  .pl.page .pl-vol{grid-area:vol;gap:${u(1.4)};margin-top:${u(2.4)}}
  .pl.page .pl-v{height:${u(1.1)}}
  .pl.page .pl-v::-webkit-slider-thumb{width:${u(4.6)};height:${u(4.6)}}
  .pl.page .pl-v::-moz-range-thumb{width:${u(4.6)};height:${u(4.6)}}
  .pl.page .pl-x{grid-area:x}
  @media (orientation:portrait){
    .pl.page .pl-in{grid-template-columns:minmax(0,1fr);grid-template-areas:"art" "tt" "prog" "ctl" "vol" "x";justify-items:stretch}
    .pl.page .pl-art{justify-self:center;width:min(${u(80)},44vh);margin-bottom:${u(5)}}
    .pl.page .pl-ctl{justify-content:space-between}
  }
`;

/** Mute or unmute. `call(domain, service, data)` is the card's service call. */
export const toggleMute = (call, hass, id) => call('media_player', 'volume_mute', { entity_id: id, is_volume_muted: !attrOf(hass, id, 'is_volume_muted') });

/** Sets the volume from a 0–100 slider value. */
export const setVolume = (call, id, value) => call('media_player', 'volume_set', { entity_id: id, volume_level: clamp(parseInt(value, 10) / 100, 0, 1) });

/** The Music Assistant players that are there now: not hidden, not unavailable. */
export const musicAssistantPlayers = (hass) => {
  const ents = hass.entities || {};
  return Object.keys(hass.states).filter(
    (id) => id.indexOf('media_player.') === 0 && ents[id] && ents[id].platform === 'music_assistant' && !ents[id].hidden && hass.states[id].state !== 'unavailable',
  );
};

/**
 * Opens the music library window (<lr-music-browser>, src/shared/music-library.js) over the page,
 * for player `playerId`.
 * It closes on Escape, a tap outside it, its close button, or when something starts playing;
 * then `onClose` runs.
 * Returns { setHass(hass), close() }.
 */
export function openLibrary(card, hass, playerId, onClose) {
  defineMusicLibrary();
  const backdrop = document.createElement('div');
  backdrop.setAttribute(
    'style',
    'position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)',
  );
  const box = document.createElement('div');
  box.setAttribute('style', 'position:relative;width:min(100vw,680px);height:min(100%,820px);border-radius:min(22px,3vmin);overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.5)');
  const browser = document.createElement('lr-music-browser');
  browser.style.setProperty('--u', 'min(1vmin,5.2px)');
  const onKey = (ev) => {
    if (ev.key === 'Escape') close();
  };
  const close = () => {
    if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
    document.removeEventListener('keydown', onKey);
    onClose();
  };
  browser.addEventListener('lr-close', close);
  browser.addEventListener('lr-played', close);
  backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) close();
  });
  document.addEventListener('keydown', onKey);
  browser.entity = playerId;
  box.appendChild(browser);
  backdrop.appendChild(box);
  document.body.appendChild(backdrop);
  browser.hass = hass;
  return {
    setHass: (h) => {
      browser.hass = h;
    },
    close,
  };
}
