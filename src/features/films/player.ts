// What plays on the TV: a film or an episode, with its controls.

import { stateOf, stateObj } from '../../core/ha.ts';
import type { HassPictures, HassStates } from '../../core/ha.ts';
import { filmModule } from '../../devices/player/film.ts';
import type { FilmSetup } from '../../devices/player/film.ts';
import { clamp } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { canStop, coverOf, playPosition, trackTime, rememberSeek } from '../../devices/player/player.ts';
import type { CardHost } from '../../ui/host.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { CONTROL } from '../../ui/styles.ts';

/**
 * What player `id` is playing. By default the block in the films menu (.film, filmCss). `player` draws it
 * as the shared music player instead (playerCss): `page` the whole-page layout (playerPageCss), `extra` at its end. Its
 * buttons then carry data-film, not data-a. How far it is, tickFilm and tickPlayers fill in.
 */
export function filmHtml(
  hass: (HassStates & HassPictures) | undefined, setup: FilmSetup, id?: string, player?: { page?: boolean; extra?: Html | '' },
) {
  const st = stateObj(hass, id);
  if (!id || !st) return '';
  const { id: module, name, icon } = filmModule(setup);
  const from = module === 'general' ? say('TV') : name;
  const a = st.attributes ?? {};
  const playing = st.state === 'playing';
  const title = a.media_title || from;
  const { media_series_title: series, media_season: season, media_episode: episode } = a;
  const parts = [series, season != null && `S${String(season)}`, episode != null && `E${String(episode)}`];
  const [first, second] = series ? [parts.filter(Boolean).join(' · '), title] : [title, ''];
  const picture = coverOf(hass, id);
  const progress = playPosition(hass, id);
  const status = `${from} · ${say(playing ? 'Playing' : 'Paused')}`;
  const button = (action: string, label: string, symbol: string, { off = false, cls = '' } = {}) =>
    html`<button class=${cls || nothing} ?disabled=${off} ${attributes({ [player ? 'data-film' : 'data-a']: action })} aria-label=${label}>${
      haIcon(`mdi:${symbol}`)}</button>`;
  const off = !(progress && (Number(a.supported_features) & 2));
  const controls = [
    button('back', say('Rewind 10 seconds'), 'rewind-10', { off }),
    button('playback', say(playing ? 'Pause' : 'Play'), playing ? 'pause' : 'play', { cls: 'pl-pp' }),
    button('ahead', say('Skip forward 30 seconds'), 'fast-forward-30', { off }),
    canStop(hass, id) ? button('stop', say('Stop playback'), 'stop') : '',
  ];
  if (player) {
    const art = picture ? html`<img class="pl-art" style="object-fit:cover" alt="" src=${picture}>` : html`<div class="pl-art">${haIcon(icon)}</div>`;
    return html`<div class="pl${player.page ? ' page' : ''}" data-ent=${id}><div class="pl-in">
      <div class="pl-top">${art}<div class="pl-tt" style="cursor:default">
        <div class="pl-k">${status}</div><div class="pl-t">${first}</div><div class="pl-s">${second || '\u00a0'}</div>
      </div></div>
      <div class="pl-prog">
        <div class="pl-bar" style="cursor:default"><i></i></div>
        <div class="pl-times"><span class="pl-pos"></span><span class="pl-dur"></span></div>
      </div>
      <div class="pl-ctl transport" style="--mdc-icon-size:calc(var(--u)*${player.page ? 6 : 3.3})">${controls}</div>
      ${player.extra ?? ''}
    </div></div>`;
  }
  return html`<section class="film">
    ${picture ? html`<img alt="" src=${picture}>` : ''}
    <div><small>${status}</small><strong>${first}</strong>${second}
    ${progress ? html`<progress aria-label=${say('Playback progress')}></progress><small class="times"></small>` : ''}</div>
    <div class="transport">${controls}</div></section>`;
}

export function tickFilm(root: ParentNode, hass: HassStates | undefined, id?: string) {
  const bar = root.querySelector('progress');
  const time = root.querySelector('.times');
  if (!bar || !time) return;
  const p = playPosition(hass, id);
  if (!p) return;
  bar.value = p.position / p.duration;
  time.textContent = trackTime(p.position) + '  /  −' + trackTime(p.duration - p.position);
}

export async function controlFilm(card: Pick<CardHost, 'hass' | 'call'>, id: string, a: string, tick: () => void) {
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

export const filmCss = `
    .film{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:16px 0 6px;font-size:14px}
    .film img{width:24%;height:118px;object-fit:cover;border-radius:10px}
    .film div{min-width:0;flex:1;overflow-wrap:anywhere}
    .film strong{display:block;font-size:17px;margin:5px 0}
    .film progress{display:block;width:100%;height:8px;margin:9px 0 4px;accent-color:#ffbb63}
    .film .transport{display:flex;flex-basis:100%;justify-content:center;gap:18px}
    .film .transport button{width:46px;height:46px;border-radius:50%;background:${CONTROL}}
`;
