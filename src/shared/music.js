// The music player: what a card needs to show and control a speaker (now playing, cover art,
// buttons, volume) and to open the music library. Used by the fancy music card and the overview;
// meant for the Living Room panel and the Home Map popup too.

import { attrOf, openMoreInfo, stateObj } from './ha.js';
import { clamp } from './num.js';

/** Everything a card shows about a media player. */
export function readPlayer(hass, id) {
  const st = stateObj(hass, id);
  const a = (st && st.attributes) || {};
  const state = st ? st.state : 'unavailable';
  const playing = state === 'playing';
  const idle = !playing && state !== 'paused'; // nothing loaded: invite to pick music instead
  const pic = a.entity_picture;
  const vol = parseFloat(a.volume_level);
  return {
    state,
    playing,
    idle,
    muted: a.is_volume_muted,
    art: pic ? (hass.hassUrl && pic.charAt(0) === '/' ? hass.hassUrl(pic) : pic) : '',
    title: idle ? 'Nothing playing' : a.media_title || 'Playing',
    subtitle: idle ? 'Pick a playlist, station or album' : [a.media_artist, a.media_album_name].filter(Boolean).join(' · '),
    volume: Number.isFinite(vol) ? Math.round(100 * vol) : null, // 0–100
  };
}

const svg = (body) => `<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

/** Button icons (CSS: musicCss.icons). Parts with class "f" are filled. */
export const ICONS = {
  prev: svg('<path class="f" d="M18 19 9 12l9-7v14Z"/><path d="M6 5v14"/>'),
  play: svg('<path class="f" d="M8.5 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L10 4.64a1 1 0 0 0-1.5.86Z"/>'),
  pause: svg('<rect class="f" x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect class="f" x="13.9" y="5" width="3.6" height="14" rx="1.2"/>'),
  next: svg('<path class="f" d="m6 5 9 7-9 7V5Z"/><path d="M18 5v14"/>'),
  muted: svg('<path class="f" d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 6 6M22 9l-6 6"/>'),
  sound: svg('<path class="f" d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>'),
};

/** Bouncing equaliser bars shown while playing (CSS: musicCss.eqKeyframes, musicCss.eqBars, and the card's .eq box). */
export const eqBars = () => [0, 1, 2, 3, 4].map((i) => `<i style="animation-delay:-${(0.23 * i).toFixed(2)}s"></i>`).join('');

/** CSS pieces of the player look; each card puts them among its own rules. */
export const musicCss = {
  eqKeyframes: '@keyframes eq{0%,100%{height:20%}50%{height:100%}}',
  eqBars: '.eq i{width:3px;height:40%;background:#7dd3fc;border-radius:1px;animation:eq .9s ease-in-out infinite}',
  icons:
    '.mi{width:50%;height:50%;display:block;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.mi .f{fill:currentColor;stroke-width:1.2}',
  art: '.art img{width:100%;height:100%;object-fit:cover;display:block}',
  muteButton: '.vol .rb{background:none!important;box-shadow:none!important}',
};

/** Mute or unmute. `call(domain, service, data)` is the card's service call. */
export const toggleMute = (call, hass, id) => call('media_player', 'volume_mute', { entity_id: id, is_volume_muted: !attrOf(hass, id, 'is_volume_muted') });

/** Sets the volume from a 0–100 slider value. */
export const setVolume = (call, id, value) => call('media_player', 'volume_set', { entity_id: id, volume_level: clamp(parseInt(value, 10) / 100, 0, 1) });

/**
 * Opens the music library (the Living Room panel's <lr-music-browser>) in a window over the page.
 * It closes on Escape, a tap outside it, its close button, or when something starts playing;
 * then `onClose` runs. Without the library it opens HA's details dialog for the player.
 * Returns { setHass(hass), close() } while open, or null.
 */
export function openLibrary(card, hass, playerId, onClose) {
  if (!customElements.get('lr-music-browser')) {
    openMoreInfo(card, playerId);
    return null;
  }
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
