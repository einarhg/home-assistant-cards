// The player for a page that stays open: the cover is a record's sleeve, and the record slides out and turns while
// music plays. Its buttons are the shared player's (bindPlayer, tickPlayers). CSS: deckCss, after playerCss.

import { LARGE, paced } from '../../ui/beat.ts';
import { html, live, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { FAINT, NAVY, px, SKY, SOFT, TYPE } from '../../ui/styles.ts';
import { say } from '../../core/say.ts';
import { cssUrl } from '../../core/text.ts';
import { ICONS } from './icons.ts';
import type { ICON_PATHS } from './icons.ts';
import { seekBar, volumeSlider } from './player.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';

const button = (act: string, icon: keyof typeof ICON_PATHS, label: string, cls: string | boolean = '') =>
  html`<button class="btn round ${typeof cls === 'string' && cls ? cls : `quiet${cls ? ' on' : ''}`}" data-pl=${act}
      aria-pressed=${typeof cls === 'boolean' ? cls : nothing} aria-label=${label}>${ICONS[icon]}</button>`;

/** Shows media player `id`; `more` goes below the volume (its speakers). How far the song is, tickPlayers fills in. */
export function deckHtml(hass: PlayerHass | undefined, id: string | undefined, more: Html | '') {
  const p = readPlayer(hass, id);
  const volume = p.volume == null ? '' : `${p.volume}%`;
  const one = p.repeat === 'one';
  const repeat = () => button('rep', one ? 'repeatOne' : 'repeat', say(one ? 'Repeat this song' : 'Repeat'), p.repeat !== 'off');
  return html`<div class="pl deck${p.playing ? ' playing' : ''}${p.art ? ' pic' : ''}" data-ent=${id ?? ''}>
    <div class="dk-art" style=${p.art ? `--art:${cssUrl(p.art)}` : nothing}>
      <i class="dk-back"></i><i class="dk-disc"><i></i></i><i class="dk-sleeve">${haIcon('mdi:music')}</i></div>
    <div class="dk-title" data-pl="info" role="button" tabindex="0"><div class="pl-t" title=${p.title}>${p.title}</div>
      <div class="pl-s" title=${p.subtitle || nothing}>${p.subtitle || '\u00a0'}</div></div>
    <div class="dk-prog"><div class="pl-prog off">
      <span class="pl-pos"></span>${seekBar()}<span class="pl-dur"></span></div></div>
    <div class="dk-ctl">
      ${button('shuf', 'shuffle', say('Shuffle'), p.shuffle)}
      ${button('prev', 'prev', say('Previous'))}
      ${button('pp', p.playing ? 'pause' : 'play', say(p.playing ? 'Pause' : 'Play'), 'go large')}
      ${button('next', 'next', say('Next'))}
      ${p.repeat ? repeat() : ''}</div>
    <div class="dk-vol">${button('mute', p.muted ? 'muted' : 'sound', say('Mute'), p.muted)}${volumeSlider(p.volume)}
      <b class="pl-n" .textContent=${live(volume)}></b></div>
    <div class="dk-more">${more}</div></div>`;
}

/** Goes after playerCss. --pic is the height of the picture. */
export const deckCss = `
  .pl.deck{container-type:normal;max-width:none;display:flex;flex-direction:column;min-height:0;font-variant-numeric:tabular-nums}
  .deck>*{flex:none;min-width:0}
  .dk-art{position:relative;height:var(--pic,190px);border-radius:${px(12)};overflow:hidden;background:${NAVY}}
  .dk-art i{position:absolute;display:block}
  .dk-back{inset:-40px;background:var(--art,none) center/cover;filter:blur(26px) saturate(1.25) brightness(.5)}
  .dk-sleeve,.dk-disc{top:50%;left:50%;height:calc(100% - 28px);aspect-ratio:1;transform:translate(-50%,-50%);transition:transform .9s cubic-bezier(.2,.8,.2,1)}
  .dk-sleeve{border-radius:8px;background:#1c2744 var(--art,none) center/cover;box-shadow:0 8px 24px #0009;color:${FAINT}}
  .dk-sleeve ha-icon{position:absolute;inset:0;margin:auto;--mdc-icon-size:44px;width:44px;height:44px}
  .deck.pic .dk-sleeve ha-icon{display:none}
  .dk-disc{border-radius:50%;scale:.94;
    background:conic-gradient(#fff0 0 8%,#ffffff1f 13%,#fff0 19% 57%,#ffffff1f 63%,#fff0 69%),repeating-radial-gradient(circle,#15161b 0 2px,#23252d 2px 3px);
    box-shadow:0 6px 20px #0009}
  .dk-disc i{inset:33%;border-radius:50%;background:#2c3a5f var(--art,none) center/cover}
  .deck.playing .dk-sleeve{transform:translate(-74%,-50%)}
  .deck.playing .dk-disc{transform:translate(-22%,-50%)}
  .deck.playing .dk-disc i{animation:${paced('dk-turn', 5, LARGE)}}
  @keyframes dk-turn{to{transform:rotate(1turn)}}
  .dk-title{margin-top:${px(12)};cursor:pointer}
  .deck .pl-t{margin:0;line-height:1.3}
  .deck .pl-s{line-height:1.3}
  .dk-prog{margin-top:4px}
  .deck .pl-prog{flex-direction:row;align-items:center;gap:${px(10)};height:${px(34)};font-size:${TYPE.small};color:${SOFT}}
  .deck .pl-bar{flex:1}
  .deck .pl-bar:before{top:-16px;bottom:-16px}
  .dk-ctl{display:flex;align-items:center;justify-content:space-between;margin-top:2px}
  .dk-vol{display:flex;align-items:center;gap:10px}
  .deck .pl-v{height:${px(44)};margin:0;background:linear-gradient(90deg,${SKY} var(--p,0%),#ffffff24 var(--p,0%)) center/100% ${px(6)} no-repeat}
  .pl-n{min-width:${px(38)};font-size:${TYPE.small};font-weight:600;text-align:right}
  .dk-more{margin-top:auto}
  .dk-more:empty{display:none}
`;
