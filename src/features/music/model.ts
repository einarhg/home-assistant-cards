import { profile } from '../../home/profile.ts';
import { areaName, isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassRegistry, HassStates } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';

/** Everything a card shows about a media player. */
export interface PlayerHass extends HassStates, HassRegistry {
  hassUrl?(path: string): string;
}

/** Music Assistant's library can be browsed (else "Choose music" opens HA's own dialog). */
export const hasLibrary = profile.devices.music_library === 'music_assistant';

/** A speaker's short name: the profile's, else HA's. */
export const speakerName = (hass: HassStates | undefined, id: string) =>
  profile.devices.speakers?.[id] ?? String(stateObj(hass, id)?.attributes?.friendly_name || id);

export function canStop(hass: HassStates | undefined, id?: string) {
  return !!(Number(stateObj(hass, id)?.attributes?.supported_features) & 16384); // MediaPlayerEntityFeature.STOP
}

export function readPlayer(hass: PlayerHass | undefined, id?: string) {
  const st = stateObj(hass, id);
  const a = (st && st.attributes) || {};
  const state = st ? st.state : 'unavailable';
  const playing = state === 'playing';
  const paused = state === 'paused';
  // Something loaded: playing, paused, or a last song still shown. Otherwise invite to pick music.
  const loaded = playing || paused || (!!a.media_title && !isMissing(state) && state !== 'off' && state !== 'standby');
  const pic = loaded ? a.entity_picture_local || a.entity_picture : '';
  const vol = parseFloat(String(a.volume_level));
  return {
    state,
    playing,
    idle: !loaded,
    stoppable: (playing || paused) && canStop(hass, id),
    muted: !!a.is_volume_muted,
    shuffle: !!a.shuffle,
    repeat: Number(a.supported_features) & 262144 ? String(a.repeat || 'off') : '', // MediaPlayerEntityFeature.REPEAT_SET: off, all, one
    art: typeof pic === 'string' && pic ? (hass?.hassUrl && pic.startsWith('/') ? hass.hassUrl(pic) : pic) : '',
    status: playing ? 'Now playing' : paused ? 'Paused' : loaded ? 'Last played' : state === 'off' ? 'Off' : 'Music',
    title: loaded ? String(a.media_title || 'Playing') : 'Nothing playing',
    subtitle: loaded ? [a.media_artist, a.media_album_name].filter(Boolean).join(' · ') : 'Pick a playlist, station or album',
    volume: Number.isFinite(vol) ? Math.round(100 * vol) : null, // 0–100
    name: (id && areaName(hass, id)) || String(a.friendly_name || 'Speaker'), // its room, else its own name
  };
}

/** A position just sought to, per player, shown for a few seconds until HA reports it. */
const seeks: Record<string, { p: number; t: number } | undefined> = {};
export function rememberSeek(id: string, position: number) {
  seeks[id] = { p: position, t: Date.now() };
}

/** Where the track is now (seconds): its reported position plus the time since, while playing. Null when unknown. */
export function playPosition(hass: HassStates | undefined, id?: string) {
  const a = stateObj(hass, id)?.attributes || {};
  const duration = parseFloat(String(a.media_duration));
  let position = parseFloat(String(a.media_position));
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(position)) return null;
  const playing = stateOf(hass, id) === 'playing';
  if (playing && a.media_position_updated_at) {
    const since = (Date.now() - Date.parse(String(a.media_position_updated_at))) / 1e3;
    if (Number.isFinite(since) && since > 0) position += since;
  }
  const seek = id ? seeks[id] : undefined;
  if (seek && Date.now() - seek.t < 3000) position = seek.p + (playing ? (Date.now() - seek.t) / 1e3 : 0);
  return { position: clamp(position, 0, duration), duration };
}

/** A track time from seconds: "3:07", or "1:02:05" past an hour; "0:00" for none. */
export function trackTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const x = Math.floor(sec);
  const h = Math.floor(x / 3600);
  const m = Math.floor((x % 3600) / 60);
  const s = String(x % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}

// Elapsed time is ticked independently. Only replace controls for a changed player model.
export function playerSignature(hass: PlayerHass | undefined, id?: string) {
  const a = stateObj(hass, id)?.attributes;
  return JSON.stringify([readPlayer(hass, id), a?.media_duration, a?.media_position != null]);
}

export const musicAssistantPlayers = (hass: PlayerHass) => {
  if (!hasLibrary) return [];
  const ents = hass.entities || {};
  return Object.keys(hass.states || {}).filter((id) => {
    const entry = ents[id];
    return id.startsWith('media_player.') && entry?.platform === 'music_assistant' &&
      !entry.hidden && stateOf(hass, id) !== 'unavailable';
  });
};
