// Media players: what they play and where in it they are. Any media_player entity works.

import { areaName, isMissing, pictureUrl, stateObj, stateOf } from '../../core/ha.ts';
import type { HassPictures, HassRegistry, HassStates } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import type { Call } from '../facts.ts';

export interface PlayerHass extends HassStates, HassRegistry, HassPictures {}

/** Something is on: it plays, waits, or loads. */
export const runs = (state: string) => ['playing', 'paused', 'buffering'].includes(state);

/** What a player says that it can do, by the numbers of Home Assistant (MediaPlayerEntityFeature). */
const CAN = { pause: 1, seek: 2, on: 128, off: 256, source: 2048, stop: 4096, play: 16384 } as const;
export const canDo = (hass: HassStates | undefined, id: string | undefined, what: keyof typeof CAN) =>
  !!(Number(stateObj(hass, id)?.attributes?.supported_features) & CAN[what]);

/** Asks something of a player. `canDo` says whether it can. */
const PLAYER_SERVICES = {
  toggle: 'media_play_pause', play: 'media_play', pause: 'media_pause', stop: 'media_stop',
  previous: 'media_previous_track', next: 'media_next_track', on: 'turn_on', off: 'turn_off',
} as const;
export const playerCall = (id: string, does: keyof typeof PLAYER_SERVICES): Call => ['media_player', PLAYER_SERVICES[does], { entity_id: id }];
/** Ends what a player plays. A Cast player is turned off, which closes the app: asked to stop, some apps answer only after ten seconds. */
export const stopCall = (hass: PlayerHass | undefined, id: string) => playerCall(id, isCast(hass, id) && canDo(hass, id, 'off') ? 'off' : 'stop');
export const isCast = (hass: HassRegistry | undefined, id: string) => hass?.entities?.[id]?.platform === 'cast';
/** `position`: in seconds. */
export const seekCall = (id: string, position: number): Call => ['media_player', 'media_seek', { entity_id: id, seek_position: position }];
export const shuffleCall = (id: string, on: boolean): Call => ['media_player', 'shuffle_set', { entity_id: id, shuffle: on }];
export const repeatCall = (id: string, repeat: string): Call => ['media_player', 'repeat_set', { entity_id: id, repeat }];
export const muteCall = (id: string, muted: boolean): Call => ['media_player', 'volume_mute', { entity_id: id, is_volume_muted: muted }];
/** `level`: 0–100, as on a slider. */
export const volumeCall = (id: string, level: number): Call => ['media_player', 'volume_set', { entity_id: id, volume_level: clamp(level / 100, 0, 1) }];

/** The address of the cover of what a player has loaded, or ''. */
export function coverOf(hass: (HassStates & HassPictures) | undefined, id?: string) {
  const { entity_picture_local: local, entity_picture: picture } = stateObj(hass, id)?.attributes ?? {};
  return pictureUrl(hass, local || picture);
}

/** Everything a card shows about a media player. */
export function readPlayer(hass: PlayerHass | undefined, id?: string) {
  const st = stateObj(hass, id);
  const a = (st && st.attributes) || {};
  const state = st ? st.state : 'unavailable';
  const playing = state === 'playing';
  const paused = state === 'paused';
  // Something loaded: playing, paused, or a last song still shown. Otherwise invite to pick music.
  const loaded = playing || paused || (!!a.media_title && !isMissing(state) && state !== 'off' && state !== 'standby');
  const vol = parseFloat(String(a.volume_level));
  return {
    state,
    playing,
    paused,
    offline: isMissing(state),
    idle: !loaded,
    stoppable: (playing || paused) && canDo(hass, id, 'stop'),
    muted: !!a.is_volume_muted,
    shuffle: !!a.shuffle,
    repeat: Number(a.supported_features) & 262144 ? String(a.repeat || 'off') : '', // MediaPlayerEntityFeature.REPEAT_SET: off, all, one
    art: loaded ? coverOf(hass, id) : '',
    status: say(playing ? 'Now playing' : paused ? 'Paused' : loaded ? 'Last played' : state === 'off' ? 'Off' : 'Music'),
    title: isMissing(state) ? say('Offline') : loaded ? String(a.media_title || say('Playing')) : say('Nothing playing'),
    subtitle: isMissing(state) ? '' : loaded ? [a.media_artist, a.media_album_name].filter(Boolean).join(' · ')
      : say('Pick a playlist, station or album'),
    volume: !isMissing(state) && Number.isFinite(vol) ? Math.round(100 * vol) : null, // 0–100
    name: (id && areaName(hass, id)) || String(a.friendly_name || say('Speaker')), // its room, else its own name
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
