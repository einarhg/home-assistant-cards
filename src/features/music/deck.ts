// The player for a page that stays open: the cover is a record's sleeve, and the record slides out and turns while
// music plays. Only the parts that changed are drawn again, so the record keeps its place through updates.
// Its buttons are the shared player's (bindPlayer, tickPlayers). CSS: deckCss, after playerCss.

import { SKY } from '../../ui/styles.ts';
import { esc } from '../../core/text.ts';
import { ICONS } from './icons.ts';
import type { ICON_PATHS } from './icons.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';

const PROGRESS = '<div class="pl-prog off"><span class="pl-pos"></span><div class="pl-bar" data-pl="seek"><i></i></div><span class="pl-dur"></span></div>';
const button = (act: string, icon: keyof typeof ICON_PATHS, label: string, cls: string | boolean = '') =>
  `<button${cls ? ` class="${cls === true ? 'on' : cls}"` : ''} data-pl="${act}" aria-label="${label}">${ICONS[icon]}</button>`;

export class Deck {
  element = document.createElement('div');
  private drawn: Record<string, string> = {};

  constructor() {
    this.element.className = 'pl deck';
    this.element.innerHTML = '<div class="dk-art"><i class="dk-back"></i><i class="dk-disc"><i></i></i><i class="dk-sleeve"><ha-icon icon="mdi:music"></ha-icon></i></div>'
      + '<div class="dk-title" data-pl="info"></div><div class="dk-prog"></div><div class="dk-ctl"></div><div class="dk-vol"></div><div class="dk-more"></div>';
  }

  private put(part: string, html: string) {
    if (this.drawn[part] === html) return;
    this.drawn[part] = html;
    this.element.querySelector(`.dk-${part}`)!.innerHTML = html;
  }

  /** Shows media player `id`; `more` is HTML below the volume (its speakers), `library` whether one is open beside it. */
  draw(hass: PlayerHass | undefined, id: string | undefined, { more = '', library = false } = {}) {
    const p = readPlayer(hass, id);
    const { element } = this;
    element.dataset.ent = id ?? '';
    element.classList.toggle('playing', p.playing);
    element.classList.toggle('pic', !!p.art);
    const art = element.querySelector<HTMLElement>('.dk-art')!;
    const url = p.art ? `url("${p.art.replace(/["\\\n]/g, encodeURIComponent)}")` : '';
    if (art.style.getPropertyValue('--art') !== url) art.style.setProperty('--art', url); // '' takes it off
    this.put('title', `<div class="pl-t">${esc(p.title)}</div><div class="pl-s">${esc(p.subtitle) || '&nbsp;'}</div>`);
    this.put('prog', p.idle && !library ? '<button class="pl-pick" data-pl="lib"><ha-icon icon="mdi:music-box-multiple"></ha-icon>Choose music</button>' : PROGRESS);
    this.put('ctl', [
      button('shuf', 'shuffle', 'Shuffle', p.shuffle),
      button('prev', 'prev', 'Previous'),
      button('pp', p.playing ? 'pause' : 'play', 'Play or pause', 'pl-pp'),
      button('next', 'next', 'Next'),
      p.repeat ? button('rep', p.repeat === 'one' ? 'repeatOne' : 'repeat', p.repeat === 'one' ? 'Repeat this song' : 'Repeat', p.repeat !== 'off') : '',
    ].join(''));
    const volume = p.volume ?? 0;
    this.put('vol', `${button('mute', p.muted ? 'muted' : 'sound', 'Mute', p.muted)}<input class="pl-v" type="range" min="0" max="100" step="1" value="${volume}" style="--p:${volume}%" ${p.volume == null ? 'disabled' : ''} aria-label="Volume"><b class="pl-n">${p.volume == null ? '' : `${volume}%`}</b>`);
    this.put('more', more);
  }
}

/** Goes after playerCss. --pic is the height of the picture. */
export const deckCss = `
  .pl.deck{container-type:normal;max-width:none;display:flex;flex-direction:column;min-height:0;font-variant-numeric:tabular-nums}
  .deck>*{flex:none;min-width:0}
  .dk-art{position:relative;height:var(--pic,190px);border-radius:16px;overflow:hidden;background:#0a1124}
  .dk-art i{position:absolute;display:block}
  .dk-back{inset:-40px;background:var(--art,none) center/cover;filter:blur(26px) saturate(1.25) brightness(.5)}
  .dk-sleeve,.dk-disc{top:50%;left:50%;height:calc(100% - 28px);aspect-ratio:1;transform:translate(-50%,-50%);transition:transform .9s cubic-bezier(.2,.8,.2,1)}
  .dk-sleeve{border-radius:8px;background:#1c2744 var(--art,none) center/cover;box-shadow:0 10px 30px #000a;color:#7f90b5}
  .dk-sleeve ha-icon{position:absolute;inset:0;margin:auto;--mdc-icon-size:44px;width:44px;height:44px}
  .deck.pic .dk-sleeve ha-icon{display:none}
  .dk-disc{border-radius:50%;scale:.94;background:conic-gradient(#fff0 0 8%,#ffffff1f 13%,#fff0 19% 57%,#ffffff1f 63%,#fff0 69%),repeating-radial-gradient(circle,#15161b 0 2px,#23252d 2px 3px);box-shadow:0 8px 26px #000a}
  .dk-disc i{inset:33%;border-radius:50%;background:#2c3a5f var(--art,none) center/cover}
  .deck.playing .dk-sleeve{transform:translate(-74%,-50%)}
  .deck.playing .dk-disc{transform:translate(-22%,-50%)}
  .deck.playing .dk-disc i{animation:dk-turn 5s linear infinite}
  @keyframes dk-turn{to{transform:rotate(1turn)}}
  @media(prefers-reduced-motion:reduce){.deck.playing .dk-disc i{animation:none}}
  .dk-title{margin-top:14px;cursor:pointer}
  .deck .pl-t{margin:0;font-size:20px;line-height:1.3;letter-spacing:-.01em}
  .deck .pl-s{margin-top:2px;font-size:15px;line-height:1.3;color:#bcc8df;opacity:1}
  .dk-prog{margin-top:4px}
  .deck .pl-prog{flex-direction:row;align-items:center;gap:10px;height:34px;font-size:13px;color:#bcc8df}
  .deck .pl-bar{flex:1;height:5px;border-radius:3px}
  .deck .pl-bar:before{top:-16px;bottom:-16px}
  .deck .pl-pick{height:44px;padding:0 18px;border-radius:22px;font-size:15px;--mdc-icon-size:22px}
  .dk-ctl{display:flex;align-items:center;justify-content:space-between;margin-top:2px}
  .deck :is(.dk-ctl,.dk-vol) button{flex:none;width:48px;height:48px;border-radius:50%;display:grid;place-items:center}
  .deck :is([data-pl=shuf],[data-pl=rep],[data-pl=mute]){color:#9fadc9}
  .deck button.on{color:${SKY}}
  .deck :is(.dk-ctl,.dk-vol) .mi{width:24px;height:24px}
  .deck .dk-ctl .pl-pp{width:56px;height:56px;background:${SKY};color:#062033}
  .dk-vol{display:flex;align-items:center;gap:10px}
  .deck .pl-v{height:44px;margin:0;background:linear-gradient(90deg,#c9d8f2 var(--p,0%),#ffffff24 var(--p,0%)) center/100% 5px no-repeat}
  .deck .pl-v::-webkit-slider-thumb{width:20px;height:20px;box-shadow:0 1px 6px #0008}
  .deck .pl-v::-moz-range-thumb{width:20px;height:20px}
  .pl-n{min-width:38px;font-size:13px;font-weight:550;text-align:right}
  .dk-more{margin-top:auto}
  .dk-more:empty{display:none}
`;
