// The music player: what a card needs to show and control a speaker (now playing, cover art,
// buttons, volume), the Music Assistant players and library, and opening the music library.
// Used by the fancy music card, the overview and the Home Map; meant for the Living Room panel too.

import { attrOf, openMoreInfo, stateObj } from './ha.js';
import { clamp } from './num.js';

/** Everything a card shows about a media player. */
export function readPlayer(hass, id) {
  const st = stateObj(hass, id);
  const a = (st && st.attributes) || {};
  const state = st ? st.state : 'unavailable';
  const playing = state === 'playing';
  const idle = !playing && state !== 'paused'; // nothing loaded: invite to pick music instead
  const pic = a.entity_picture_local || a.entity_picture;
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
};

const svg = (body) => `<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${body}</svg>`;

/** Button icons (CSS: musicCss.icons). */
export const ICONS = {
  prev: svg(ICON_PATHS.prev),
  play: svg(ICON_PATHS.play),
  pause: svg(ICON_PATHS.pause),
  next: svg(ICON_PATHS.next),
  muted: svg(ICON_PATHS.muted),
  sound: svg(ICON_PATHS.sound),
  shuffle: svg(ICON_PATHS.shuffle),
  library: svg(ICON_PATHS.library),
};

/** A track time from seconds: "3:07", or "1:02:05" past an hour; "0:00" for none. */
export function trackTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const x = Math.floor(sec);
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const s = String(x % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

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

/** The Music Assistant config entry (its library service needs it). */
export const MUSIC_ASSISTANT_ENTRY = '01KD4QN584MYS6CY90JPGQ9NBN';

/** The Music Assistant players that are there now: not hidden, not unavailable. */
export const musicAssistantPlayers = (hass) => {
  const ents = hass.entities || {};
  return Object.keys(hass.states).filter(
    (id) => id.indexOf('media_player.') === 0 && ents[id] && ents[id].platform === 'music_assistant' && !ents[id].hidden && hass.states[id].state !== 'unavailable',
  );
};

/** The library lists a card offers, and what each asks Music Assistant for. */
export const LIBRARY_TABS = [
  { key: 'playlist', name: 'Playlists', query: { media_type: 'playlist', order_by: 'last_played_desc' } },
  { key: 'fav', name: 'Liked songs', query: { media_type: 'track', favorite: true, order_by: 'random' } },
  { key: 'recent', name: 'Recent', query: { media_type: 'track', order_by: 'last_played_desc' } },
];

/** Fetches up to 40 items of a library list (a LIBRARY_TABS key; any other key means Recent). Resolves to the items. */
export function fetchLibrary(hass, entry, tab) {
  const list = LIBRARY_TABS.find((t) => t.key === tab) || LIBRARY_TABS[LIBRARY_TABS.length - 1];
  const query = Object.assign({ config_entry_id: entry, limit: 40 }, list.query);
  return hass
    .callWS({ type: 'call_service', domain: 'music_assistant', service: 'get_library', service_data: query, return_response: true })
    .then((r) => ((r && r.response) || {}).items || []);
}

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
