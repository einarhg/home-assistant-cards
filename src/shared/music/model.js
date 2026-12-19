import { profile } from '../profile.js';
import { areaName, isMissing, stateObj, stateOf } from '../ha.js';
import { clamp } from '../num.js';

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
export function rememberSeek(id, position) {
  seeks[id] = { p: position, t: Date.now() };
}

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

/** A track time from seconds: "3:07", or "1:02:05" past an hour; "0:00" for none. */
export function trackTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const x = Math.floor(sec);
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const s = String(x % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// Elapsed time is ticked independently. Only replace controls for a changed player model.
export function playerSignature(hass, id) {
  const a = stateObj(hass, id)?.attributes;
  return JSON.stringify([readPlayer(hass, id), a?.media_duration, a?.media_position != null]);
}

export const musicAssistantPlayers = (hass) => {
  if (profile.devices.music_library !== 'music_assistant') return [];
  const ents = hass.entities || {};
  return Object.keys(hass.states).filter(
    (id) => id.indexOf('media_player.') === 0 && ents[id] && ents[id].platform === 'music_assistant' && !ents[id].hidden && hass.states[id].state !== 'unavailable',
  );
};
