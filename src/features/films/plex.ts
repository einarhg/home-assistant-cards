import { attrOf, stateOf, stateObj } from '../../core/ha.ts';
import type { ServiceData, HassStates } from '../../core/ha.ts';

import { clamp } from '../../core/num.ts';
import { esc } from '../../core/text.ts';
import { canStop, playPosition, trackTime, rememberSeek } from '../music/model.ts';

// A disconnected Plex client can keep its last playing state indefinitely.
export function activePlex(hass: HassStates | undefined, plex?: string, tv?: string) {
  if (tv && (attrOf(hass, tv, 'source') !== 'Plex' || !['playing', 'paused'].includes(stateOf(hass, tv)))) return;
  return plex && ['playing', 'paused'].includes(stateOf(hass, plex)) ? plex : undefined;
}

/**
 * What Plex is playing, with its controls. By default the Movie night block (.plex, plexCss). `player` draws it
 * as the shared music player instead (playerCss): `page` the whole-page layout (playerPageCss), `idle` as low as a player with
 * nothing loaded, so the Home Map's card keeps its height. Its buttons then carry data-plex, not data-a.
 */
export function plexHtml(hass: HassStates | undefined, id?: string, player?: { idle?: boolean; page?: boolean }) {
  const st = stateObj(hass, id);
  if (!id || !st) return '';
  const a = st.attributes ?? {};
  const playing = st.state === 'playing';
  const title = a.media_title || 'Plex';
  const episode = a.media_series_title ? [a.media_series_title, a.media_season != null ? 'S'+String(a.media_season) : '', a.media_episode != null ? 'E'+String(a.media_episode) : ''].filter(Boolean).join(' · ') : '';
  const picture = String(a.entity_picture_local || a.entity_picture || '');
  const progress = playPosition(hass, id);
  const seek = progress && (Number(a.supported_features) & 2) ? '' : 'disabled';
  const action = player ? 'data-plex' : 'data-a';
  const stop = canStop(hass, id);
  const controls = `<button ${action}="back" aria-label="Rewind 10 seconds" ${seek}><ha-icon icon="mdi:rewind-10"></ha-icon></button>
      <button class="pl-pp" ${action}="playback" aria-label="${playing ? 'Pause' : 'Play'}"><ha-icon icon="mdi:${playing ? 'pause' : 'play'}"></ha-icon></button>
      <button ${action}="ahead" aria-label="Skip forward 30 seconds" ${seek}><ha-icon icon="mdi:fast-forward-30"></ha-icon></button>
      ${stop ? `<button ${action}="stop" aria-label="Stop playback"><ha-icon icon="mdi:stop"></ha-icon></button>` : ''}`;
  if (player) {
    const art = picture.startsWith('/') && !picture.startsWith('//')
      ? `<img class="pl-art" style="object-fit:cover" alt="" src="${esc(picture)}">`
      : '<div class="pl-art"><ha-icon icon="mdi:plex"></ha-icon></div>';
    return `<div class="pl${player.page ? ' page' : ''}" data-ent="${esc(id)}"><div class="pl-in">
      <div class="pl-top">${art}<div class="pl-tt" style="cursor:default">
        <div class="pl-k">Plex · ${playing ? 'Playing' : 'Paused'}</div>
        <div class="pl-t">${esc(episode || title)}</div><div class="pl-s">${episode ? esc(title) : '&nbsp;'}</div>
      </div></div>
      <div class="pl-prog"${player.idle ? ' style="height:calc(var(--u)*5.4);justify-content:center"' : ''}>
        <div class="pl-bar" style="cursor:default"><i></i></div>
        <div class="pl-times"><span class="pl-pos"></span><span class="pl-dur"></span></div>
      </div>
      <div class="pl-ctl transport" style="--mdc-icon-size:calc(var(--u)*${player.page ? 6 : 3.3})">${controls}</div>
    </div></div>`;
  }
  return `<section class="plex">
    ${picture.startsWith('/') && !picture.startsWith('//') ? `<img alt="" src="${esc(picture)}">` : ''}
    <div><small>Plex · ${playing ? 'Playing' : 'Paused'}</small>
    <strong>${esc(episode || title)}</strong>${episode ? esc(title) : ''}
    ${progress ? '<progress aria-label="Playback progress"></progress><small class="times"></small>' : ''}</div>
    <div class="transport">${controls}</div></section>`;
}

export function tickPlex(root: ParentNode, hass: HassStates | undefined, id?: string) {
  const bar = root.querySelector('progress');
  const time = root.querySelector('.times');
  if (!bar || !time) return;
  const p = playPosition(hass, id);
  if (!p) return;
  bar.value = p.position / p.duration;
  time.textContent = trackTime(p.position) + '  /  −' + trackTime(p.duration - p.position);
}

export async function controlPlex(card: { hass?: HassStates | undefined; call(domain: string, service: string, data: ServiceData): Promise<boolean> }, id: string, a: string, tick: () => void) {
  if (a === 'stop' && canStop(card.hass, id)) {
    await card.call('media_player', 'media_stop', {entity_id:id});
  } else if (a === 'playback') {
    await card.call('media_player', stateOf(card.hass,id) === 'playing' ? 'media_pause' : 'media_play', {entity_id:id});
  } else if (a === 'back' || a === 'ahead') {
    const p = playPosition(card.hass, id);
    if (!p) return;
    const position = clamp(Math.round(p.position + (a === 'back' ? -10 : 30)), 0, p.duration);
    if (await card.call('media_player','media_seek',{entity_id:id,seek_position:position})) {
      rememberSeek(id,position);
      tick();
    }
  }
}

export const plexCss = `
    .plex{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:16px 0 6px;font-size:14px}
    .plex img{width:24%;height:118px;object-fit:cover;border-radius:10px}
    .plex div{min-width:0;flex:1;overflow-wrap:anywhere}
    .plex strong{display:block;font-size:17px;margin:5px 0}
    .plex progress{display:block;width:100%;height:8px;margin:9px 0 4px;accent-color:#ffbb63}
    .plex .transport{display:flex;flex-basis:100%;justify-content:center;gap:18px}
    .plex .transport button{width:46px;height:46px;border-radius:50%;background:#ffffff12}
`;
