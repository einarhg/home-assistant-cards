// What plays on the TV: a film or an episode, with its controls.

import { attrOf, stateObj } from '../../core/ha.ts';
import type { HassPictures, HassStates } from '../../core/ha.ts';
import { filmModule, isRunning, readFilm } from '../../devices/player/film.ts';
import type { FilmSetup } from '../../devices/player/film.ts';
import { clamp } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { durationText } from '../../core/time.ts';
import { canDo, coverOf, playerCall, playPosition, rememberSeek, seekCall, stopCall, trackTime } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import type { CardHost } from '../../ui/host.ts';
import { attributes, html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';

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
  const playing = isRunning(hass, id);
  const title = a.media_title || from;
  const { media_series_title: series, media_season: season, media_episode: episode } = a;
  const parts = [series, season != null && `S${String(season)}`, episode != null && `E${String(episode)}`];
  const [first, second] = series ? [parts.filter(Boolean).join(' · '), title] : [title, ''];
  const picture = coverOf(hass, id);
  const progress = playPosition(hass, id);
  const status = `${from} · ${say(st.state === 'buffering' ? 'Loading…' : playing ? 'Playing' : 'Paused')}`;
  const button = (action: string, label: string, symbol: string, { off = false, cls = 'quiet' } = {}) =>
    html`<button class="btn round ${cls}" ?disabled=${off} ${attributes({ [player ? 'data-film' : 'data-a']: action })} aria-label=${label}>${
      haIcon(`mdi:${symbol}`)}</button>`;
  // Only what the player can do has a button. Where it is may come and go, so the two beside it wait for that.
  const off = !progress, seeks = canDo(hass, id, 'seek');
  const controls = [
    seeks ? button('back', say('Rewind 10 seconds'), 'rewind-10', { off }) : '',
    canDo(hass, id, playing ? 'pause' : 'play') ? button('playback', say(playing ? 'Pause' : 'Play'), playing ? 'pause' : 'play', { cls: 'go large' }) : '',
    seeks ? button('ahead', say('Skip forward 30 seconds'), 'fast-forward-30', { off }) : '',
    canDo(hass, id, 'stop') ? button('stop', say('Stop playback'), 'stop') : '',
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
      <div class="pl-ctl transport">${controls}</div>
      ${player.extra ?? ''}
    </div></div>`;
  }
  return html`<section class="film">
    ${picture ? html`<img alt="" src=${picture}>` : ''}
    <div><small>${status}</small><strong>${first}</strong>${second}
    ${progress ? html`<progress aria-label=${say('Playback progress')}></progress><small class="times"></small>` : ''}</div>
    <div class="transport">${controls}</div></section>`;
}

/** Why no film shows, for whoever expects one. */
export function noFilmText(hass: HassStates | undefined, setup: FilmSetup) {
  const { why } = readFilm(hass, setup), { player } = setup;
  const name = String(attrOf(hass, player, 'friendly_name') ?? player), source = attrOf(hass, setup.tv, 'source');
  switch (why) {
    case 'unset': return say('Nobody has chosen what plays the film. Settings has a place for it, under Movie night.');
    case 'offline': return say('{name} is offline', { name });
    case 'idle': return say('Nothing is on: {name}', { name });
    case 'tv-off': return say('{name} plays something, and the TV is off', { name });
    case 'tv-other': return source ? say('{name} plays something, and the TV doesn’t show it ({source})', { name, source: String(source) })
      : say('{name} plays something, and the TV doesn’t show it', { name });
    case 'left': return say('{name} was paused {time} ago', { name, time: durationText(Date.now() - Date.parse(stateObj(hass, player)?.last_changed ?? '')) });
    default: return '';
  }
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

export async function controlFilm(card: Pick<CardHost, 'call'> & { hass?: PlayerHass | undefined }, id: string, a: string, tick: () => void) {
  const { hass } = card, does = isRunning(hass, id) ? 'pause' : 'play';
  if (a === 'stop' && canDo(hass, id, 'stop')) {
    await card.call(...stopCall(hass, id));
  } else if (a === 'playback' && canDo(hass, id, does)) {
    await card.call(...playerCall(id, does));
  } else if (a === 'back' || a === 'ahead') {
    const p = playPosition(card.hass, id);
    if (!p) return;
    const position = clamp(Math.round(p.position + (a === 'back' ? -10 : 30)), 0, p.duration);
    if (await card.call(...seekCall(id, position))) {
      rememberSeek(id,position);
      tick();
    }
  }
}

export const filmCss = `
    .film{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin:16px 0 6px;font-size:14px}
    .film img{width:24%;height:118px;object-fit:cover;border-radius:12px}
    .film div{min-width:0;flex:1;overflow-wrap:anywhere}
    .film strong{display:block;font-size:17px;margin:5px 0}
    .film progress{display:block;width:100%;height:8px;margin:9px 0 4px;accent-color:#ffbb63}
    .film .transport{display:flex;align-items:center;flex-basis:100%;justify-content:center;gap:14px}
`;
