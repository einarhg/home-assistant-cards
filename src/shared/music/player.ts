import { INK, PAPER, SKY, SKY_INK, u } from '../styles.ts';
import { esc } from '../text.ts';
import { ICONS } from './icons.ts';
import type { ICON_PATHS } from './icons.ts';
import { playPosition, readPlayer, trackTime } from './model.ts';
import type { PlayerHass } from './model.ts';

/** Bouncing equaliser bars shown while playing. */
export const eqBars = () => [0, 1, 2, 3, 4].map((i) => `<i style="animation-delay:-${(0.23 * i).toFixed(2)}s"></i>`).join('');

/** CSS pieces: the icon look, used by the player and the music library. */
export const musicCss = {
  icons:
    '.mi{width:50%;height:50%;display:block;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.mi .f{fill:currentColor;stroke-width:1.2}',
};

/**
 * The player, for media player `id`:
 *   art (tap: music library), "Now playing · name", title and artist (tap: HA's details),
 *   progress bar with times (tap to jump), or "Choose music" when nothing is loaded,
 *   shuffle, previous, play/pause, next, music library, then mute and volume (and power).
 * It is a card of its own, the same everywhere: its sizes follow its own width (see playerCss).
 * opts: name    the name after the status (default: the speaker's room, else its HA name)
 *       page    the whole-page layout (Living Room music page): big art beside the rest, no card frame,
 *               sized by the page's --page-u
 *       volume  false: no mute button and volume slider
 *       power   a power button after the volume
 *       extra   HTML added at the end (e.g. a row of speakers)
 * Buttons carry data-pl="<action>" (see bindPlayer).
 */
interface PlayerOptions {
  name?: string;
  page?: boolean;
  volume?: boolean;
  power?: boolean;
  extra?: string;
}

export function playerHtml(hass: PlayerHass | undefined, id?: string, opts: PlayerOptions = {}) {
  const p = readPlayer(hass, id);
  const name = opts.name != null ? opts.name : p.name;
  const pos = playPosition(hass, id);
  const pct = pos ? ((pos.position / pos.duration) * 100).toFixed(2) : 0;
  const vol = p.volume == null ? 0 : p.volume;
  const button = (act: string, icon: keyof typeof ICON_PATHS, label: string, cls = '') =>
    `<button class="${cls}" data-pl="${act}" aria-label="${label}">${ICONS[icon]}</button>`;
  const art = p.art ? ` style="background-image:url('${esc(p.art).replace(/'/g, '%27')}')"` : '';
  return [
    `<div class="pl${opts.page ? ' page' : ''}" data-ent="${esc(id)}"><div class="pl-in">`,
    `<div class="pl-top"><button class="pl-art${p.art ? ' pic' : ''}" data-pl="lib" aria-label="Music library"${art}><ha-icon icon="mdi:music"></ha-icon></button>`,
    `<div class="pl-tt" data-pl="info"><div class="pl-k">${p.playing ? `<span class="eq">${eqBars()}</span>` : ''}<span>${esc(p.status)}${name ? ` · ${esc(name)}` : ''}</span></div>`,
    `<div class="pl-t">${esc(p.title)}</div><div class="pl-s">${esc(p.subtitle) || '&nbsp;'}</div></div></div>`,
    p.idle
      ? '<button class="pl-pick" data-pl="lib"><ha-icon icon="mdi:music-box-multiple"></ha-icon>Choose music</button>'
      : `<div class="pl-prog${pos ? '' : ' off'}"><div class="pl-bar" data-pl="seek"><i style="width:${pct}%"></i></div><div class="pl-times"><span class="pl-pos">${trackTime(pos ? pos.position : 0)}</span><span class="pl-dur">${pos ? '-' + trackTime(pos.duration - pos.position) : ''}</span></div></div>`,
    opts.page && p.stoppable ? '<div class="pl-ctl" style="gap:var(--u)">' : '<div class="pl-ctl">',
    button('shuf', 'shuffle', 'Shuffle', p.shuffle ? 'pl-sh on' : 'pl-sh'),
    button('prev', 'prev', 'Previous'),
    button('pp', p.playing ? 'pause' : 'play', 'Play or pause', 'pl-pp'),
    button('next', 'next', 'Next'),
    p.stoppable ? button('stop', 'stop', 'Stop playback') : '',
    button('lib', 'library', 'Music library'),
    '</div>',
    opts.volume === false ? '' : `<div class="pl-vol">${button('mute', p.muted ? 'muted' : 'sound', 'Mute')}<input class="pl-v" type="range" min="0" max="100" step="1" value="${vol}" style="--p:${vol}%" ${p.volume == null ? 'disabled' : ''} aria-label="Volume">${opts.power ? button('power', 'power', 'Power') : ''}</div>`,
    opts.extra ? `<div class="pl-x">${opts.extra}</div>` : '',
    '</div></div>',
  ].join('');
}

/**
 * The player's look. The player is its own card, and its unit --u is a share of its own width
 * (a container query), so it looks the same in every card: only bigger or smaller as a whole.
 * --pl-max caps the unit (default 8px); a whole-page player sets it higher.
 * Its frame is the house glass (glassCss); --pl-bg replaces the glass where the page behind is unknown.
 */
export const playerCss = `
  ${musicCss.icons}
  @keyframes eq{0%,100%{height:20%}50%{height:100%}}
  .pl{container-type:inline-size;min-width:0;width:100%;max-width:calc(var(--pl-max,8px) * 72)}
  .pl-in{--u:clamp(4.5px,2.2cqw,var(--pl-max,8px));display:flex;flex-direction:column;gap:${u(1.4)};padding:${u(2)} ${u(2.2)} ${u(1.6)};border-radius:${u(3)};color:#fff;
    background:var(--pl-bg,rgba(255,255,255,.07));border:1px solid rgba(255,255,255,.12);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
  .pl button{font:inherit;color:inherit;-webkit-appearance:none;appearance:none;border:0;margin:0;padding:0;background:none;cursor:pointer;transition:scale .12s,opacity .3s,color .3s}
  .pl button:active{scale:.9}
  .pl-top{display:flex;align-items:center;gap:${u(1.6)};min-width:0}
  .pl .pl-art{flex:none;width:${u(9)};height:${u(9)};border-radius:${u(1.6)};background:rgba(255,255,255,.08) center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.45)}
  .pl-art.pic ha-icon{visibility:hidden}
  .pl-art ha-icon{--mdc-icon-size:${u(4.2)}}
  .pl-tt{flex:1;min-width:0;cursor:pointer}
  .pl-k{display:flex;align-items:center;gap:${u(0.8)};font-size:${u(1.5)};letter-spacing:.1em;text-transform:uppercase;opacity:.62;white-space:nowrap;overflow:hidden}
  .pl-k span:last-child{overflow:hidden;text-overflow:ellipsis}
  .pl .eq{display:inline-flex;align-items:flex-end;gap:2px;height:${u(1.6)};flex:none}
  .pl .eq i{width:3px;height:40%;background:${SKY};border-radius:1px;animation:eq .9s ease-in-out infinite}
  .pl-t{font-size:${u(2.4)};font-weight:600;margin-top:${u(0.5)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pl-s{font-size:${u(1.8)};opacity:.7;margin-top:${u(0.3)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pl-prog{display:flex;flex-direction:column;gap:${u(0.6)}}
  .pl-prog.off{visibility:hidden}
  .pl-bar{position:relative;height:${u(0.7)};border-radius:${u(0.35)};background:rgba(255,255,255,.14);cursor:pointer}
  .pl-bar:before{content:"";position:absolute;left:0;right:0;top:${u(-1.4)};bottom:${u(-1.4)}}
  .pl-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:inherit;background:${SKY};transition:width 1s linear}
  .pl-times{display:flex;justify-content:space-between;font-size:${u(1.4)};opacity:.6;font-variant-numeric:tabular-nums}
  .pl .pl-pick{align-self:flex-start;display:flex;align-items:center;gap:${u(0.8)};height:${u(5.4)};padding:0 ${u(2.2)};border-radius:${u(2.7)};background:${PAPER};color:${INK};font-size:${u(1.9)};font-weight:600}
  .pl-pick ha-icon{--mdc-icon-size:${u(2.8)}}
  .pl-ctl{display:flex;align-items:center;justify-content:space-between}
  .pl-prog+.pl-ctl,.pl-pick+.pl-ctl{margin-top:${u(-1)}}
  .pl-ctl button,.pl-vol button{flex:none;width:${u(5.6)};height:${u(5.6)};border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.85}
  .pl-ctl .pl-sh{opacity:.45}
  .pl-ctl .pl-sh.on{opacity:1;color:${SKY}}
  .pl-ctl .pl-pp{width:${u(7.4)};height:${u(7.4)};background:${SKY};color:${SKY_INK};opacity:1;box-shadow:0 0 ${u(2.4)} rgba(125,211,252,.35)}
  .pl-pp .mi{width:44%;height:44%}
  .pl-vol{display:flex;align-items:center;gap:${u(0.8)}}
  .pl .pl-v{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:${u(0.8)};margin:0 ${u(0.6)};border:0;border-radius:${u(0.4)};outline:none;
    background:linear-gradient(90deg,${SKY} 0%,${SKY} var(--p,0%),rgba(255,255,255,.14) var(--p,0%),rgba(255,255,255,.14) 100%)}
  .pl-v::-webkit-slider-thumb{-webkit-appearance:none;width:${u(3.4)};height:${u(3.4)};border-radius:50%;background:#fff;box-shadow:0 0 ${u(1)} rgba(0,0,0,.4);border:0}
  .pl-v::-moz-range-thumb{width:${u(3.4)};height:${u(3.4)};border-radius:50%;background:#fff;border:0}
  .pl-v:disabled{opacity:.35}
  .pl-x{min-width:0}

  .pl.page{max-width:none;container-type:normal}
  .pl.page .pl-in{--u:var(--page-u,1vmin);display:grid;grid-template-columns:auto minmax(0,1fr);grid-template-areas:"art tt" "art prog" "art ctl" "art vol" "art x";
    align-items:center;align-content:center;column-gap:${u(7)};row-gap:0;padding:0;border:0;border-radius:0;background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}
  .pl.page .pl-top{display:contents}
  .pl.page .pl-art{grid-area:art;width:min(${u(72)},42vw);height:auto;aspect-ratio:1;border-radius:${u(3.4)};box-shadow:0 ${u(3)} ${u(8)} rgba(0,0,0,.55),0 0 0 1px rgba(255,255,255,.08)}
  .pl.page .pl-art ha-icon{--mdc-icon-size:${u(18)}}
  .pl.page .pl-tt{grid-area:tt;align-self:end}
  .pl.page .pl-k{font-size:${u(1.9)};gap:${u(1)}}
  .pl.page .eq{height:${u(2.2)}}
  .pl.page .eq i{width:${u(0.5)}}
  .pl.page .pl-t{font-size:${u(5.6)};line-height:1.12;margin-top:${u(1.2)}}
  .pl.page .pl-s{font-size:${u(3)};margin-top:${u(0.8)}}
  .pl.page .pl-prog,.pl.page .pl-pick{grid-area:prog;margin-top:${u(4)}}
  .pl.page .pl-prog{gap:${u(1)}}
  .pl.page .pl-bar{height:${u(1)};border-radius:${u(0.5)}}
  .pl.page .pl-times{font-size:${u(2)}}
  .pl.page .pl-pick{height:${u(8)};padding:0 ${u(4)};border-radius:${u(4)};font-size:${u(2.8)}}
  .pl.page .pl-pick ha-icon{--mdc-icon-size:${u(4.4)}}
  .pl.page .pl-ctl{grid-area:ctl;justify-content:flex-start;gap:${u(3.4)};margin-top:${u(1.6)}}
  .pl.page .pl-ctl button,.pl.page .pl-vol button{width:${u(9)};height:${u(9)}}
  .pl.page .pl-ctl .pl-pp{width:${u(14)};height:${u(14)};box-shadow:0 0 ${u(5)} rgba(125,211,252,.4)}
  .pl.page .pl-vol{grid-area:vol;gap:${u(1.4)};margin-top:${u(2.4)}}
  .pl.page .pl-v{height:${u(1.1)}}
  .pl.page .pl-v::-webkit-slider-thumb{width:${u(4.6)};height:${u(4.6)}}
  .pl.page .pl-v::-moz-range-thumb{width:${u(4.6)};height:${u(4.6)}}
  .pl.page .pl-x{grid-area:x}
  @media (orientation:portrait){
    .pl.page .pl-in{grid-template-columns:minmax(0,1fr);grid-template-areas:"art" "tt" "prog" "ctl" "vol" "x";justify-items:stretch}
    .pl.page .pl-art{justify-self:center;width:min(${u(80)},44vh);margin-bottom:${u(5)}}
    .pl.page .pl-ctl{justify-content:space-between}
  }
`;
