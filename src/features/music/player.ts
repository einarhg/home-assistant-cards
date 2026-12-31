import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { endless, LARGE } from '../../ui/beat.ts';
import { attributes, html, live, nothing } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { CARD, INSET, px, SKY, SOFT, TEXT, TITLE, TYPE } from '../../ui/styles.ts';
import { say } from '../../core/say.ts';
import { cssUrl } from '../../core/text.ts';
import { ICONS } from './icons.ts';
import type { ICON_PATHS } from './icons.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';

/** Bouncing equaliser bars shown while playing. */
const bar = (height: number) => `transform:scaleY(${height})`;
const EQ = endless('eq', LARGE, bar(0.2), [0.8, bar(1)], [0.8, bar(0.2)]);
export const eqBars = () => [0, 1, 2, 3, 4].map((i) => html`<i style="animation-delay:${EQ.late(0.26 * i)}"></i>`);

/** CSS pieces: the icon look, used by the player and the music library. */
export const musicCss = {
  icons:
    `.mi{width:${px(22)};height:${px(22)};display:block;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:2;
      stroke-linecap:round;stroke-linejoin:round}
    .mi .f{fill:currentColor;stroke-width:1.2}`,
};

/**
 * The player, for media player `id`:
 *   art (tap: music library), "Now playing · name", title and artist (tap: HA's details),
 *   progress bar with times (tap to jump), or "Choose music" when nothing is loaded,
 *   shuffle, previous, play/pause, next, music library, then mute and volume (and power).
 * It is a card of its own, the same everywhere: its sizes follow its own width (see playerCss).
 * opts: name    the name after the status (default: the speaker's room, else its HA name)
 *       page    the whole-page layout (add playerPageCss), as on the room panel: big art beside the rest, no card frame,
 *               sized by the page's --page-u for a small wall panel (375 px high), so buttons and text are big
 *       power   a power button after the volume
 *       strip   one row instead: art, title and play/pause (add playerStripCss). Its value is the attributes
 *               that make the art and title open the whole player
 * Buttons carry data-pl="<action>" (see bindPlayer).
 */
interface PlayerOptions {
  name?: string;
  page?: boolean;
  power?: boolean;
  strip?: Attributes;
}

/** The button for a player with nothing on: it opens the library. */
const chooseMusic = () => html`<button class="btn go pl-pick" data-pl="lib">${haIcon('mdi:music-box-multiple')}${say('Choose music')}</button>`;

/** `volume` in percent, null while the player says none. A finger moves it before Home Assistant knows (bindPlayer). */
export const volumeSlider = (volume: number | null) => html`<input class="pl-v" type="range" min="0" max="100" step="1" value=${volume ?? 0}
  .value=${live(String(volume ?? 0))} style=${live(`--p:${volume ?? 0}%`)} ?disabled=${volume == null} aria-label=${say('Volume')}>`;

/** Press it anywhere, or go through the song with the arrow keys (bindPlayer). */
export const seekBar = () => html`<div class="pl-bar" data-pl="seek" role="slider" tabindex="0" aria-label=${say('Position in the song')}><i></i></div>`;
/** How far a track is, and what is left of it: tickPlayers fills it in. */
const progress = () => html`<div class="pl-prog off">${seekBar()}
  <div class="pl-times"><span class="pl-pos"></span><span class="pl-dur"></span></div></div>`;

export function playerHtml(hass: PlayerHass | undefined, home: Home, id?: string, opts: PlayerOptions = {}) {
  const p = readPlayer(hass, id);
  const name = opts.name ?? devicesOf(home, 'player').find(({ entity }) => entity === id)?.name ?? p.name;
  const button = (act: string, icon: keyof typeof ICON_PATHS, label: string, cls = 'quiet') =>
    html`<button class="btn round ${cls}" data-pl=${act} ?disabled=${p.offline && act !== 'lib'}
      aria-pressed=${act === 'mute' ? p.muted : act === 'shuf' ? p.shuffle : nothing} aria-label=${label}>${ICONS[icon]}</button>`;
  const cover = (label: string, tap: Attributes) => html`<button class="pl-art${p.art ? ' pic' : ''}" ${attributes(tap)} aria-label=${label}
    style=${p.art ? `background-image:${cssUrl(p.art)}` : nothing}>${haIcon('mdi:music')}</button>`;
  // An empty line keeps its height.
  const subtitle = html`<div class="pl-s" title=${p.subtitle || nothing}>${p.subtitle || '\u00a0'}</div>`;
  const playPause = button('pp', p.playing ? 'pause' : 'play', say(p.playing ? 'Pause' : 'Play'), 'go large');
  if (opts.strip) {
    return html`<div class="pl strip" data-ent=${id ?? ''}>${cover(say('Open the player'), opts.strip)}
      <div class="pl-tt" ${attributes(opts.strip)}><div class="pl-t" title=${p.title}>${p.title}</div>${subtitle}</div>
      ${playPause}</div>`;
  }
  return html`<div class="pl${opts.page ? ' page' : ''}" data-ent=${id ?? ''}><div class="pl-in">
    <div class="pl-top">${cover(say('Music library'), { 'data-pl': 'lib' })}<div class="pl-tt" data-pl="info" role="button" tabindex="0">
      <div class="pl-k">${p.playing ? html`<span class="eq">${eqBars()}</span>` : ''}<span>${p.status}${name ? ` · ${name}` : ''}</span></div>
      <div class="pl-t" title=${p.title}>${p.title}</div>${subtitle}</div></div>
    ${p.offline ? '' : p.idle ? chooseMusic() : progress()}
    <div class="pl-ctl">
      ${button('shuf', 'shuffle', say('Shuffle'), p.shuffle ? 'quiet on' : 'quiet')}
      ${button('prev', 'prev', say('Previous'))}
      ${playPause}
      ${button('next', 'next', say('Next'))}
      ${p.stoppable ? button('stop', 'stop', say('Stop playback')) : ''}
      ${button('lib', 'library', say('Music library'))}
    </div>
    <div class="pl-vol">${button('mute', p.muted ? 'muted' : 'sound', say('Mute'))}${volumeSlider(p.volume)}
      ${opts.power ? button('power', 'power', say('Power [button]')) : ''}</div>
    </div></div>`;
}

/** A long title takes a second line before it is cut. */
const twoLines = 'white-space:normal;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2';

/**
 * The player's look, with the styles of a button (button.ts). It is a card of its own, and its scale follows its own width (a container
 * query), so it looks the same in every card: only larger or smaller as a whole.
 */
export const playerCss = `
  ${musicCss.icons}
  ${EQ.keyframes}
  :is(.pl-ctl,.dk-ctl) .mi{width:${px(20)};height:${px(20)}}
  :is(.pl-ctl,.dk-ctl) .go .mi{width:${px(24)};height:${px(24)}}
  .pl{container-type:inline-size;min-width:0;width:100%;max-width:576px}
  .pl-in{--s:clamp(.7px,calc(100cqw/372),1.5px);display:flex;flex-direction:column;gap:${px(10)};padding:${INSET};color:${TEXT};${CARD}}
  .pl-top{display:flex;align-items:center;gap:${px(12)};min-width:0}
  .pl .pl-art{-webkit-appearance:none;appearance:none;flex:none;width:${px(64)};height:${px(64)};margin:0;padding:0;border:0;border-radius:${px(12)};
    background:#ffffff14 center/cover no-repeat;display:flex;align-items:center;justify-content:center;color:${SOFT};cursor:pointer}
  .pl-art.pic ha-icon{visibility:hidden}
  .pl-art ha-icon{--mdc-icon-size:${px(30)}}
  .pl-tt{flex:1;min-width:0;cursor:pointer}
  .pl-k{display:flex;align-items:center;gap:${px(6)};font-size:${TYPE.small};color:${SOFT};white-space:nowrap;overflow:hidden}
  .pl-k span:last-child{overflow:hidden;text-overflow:ellipsis}
  .pl .eq{display:inline-flex;align-items:flex-end;gap:2px;height:${px(12)};flex:none}
  .pl .eq i{width:${px(3)};height:100%;background:${SKY};border-radius:1px;transform:scaleY(.4);transform-origin:bottom;animation:${EQ.run}}
  .pl-t{${TITLE};margin-top:${px(2)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pl-s{font-size:${TYPE.small};color:${SOFT};margin-top:${px(1)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .pl-prog{display:flex;flex-direction:column;gap:${px(4)}}
  .pl-prog.off{visibility:hidden}
  .pl-bar{position:relative;height:${px(5)};border-radius:${px(3)};background:#ffffff24;cursor:pointer}
  .pl-bar:focus-visible{outline:2px solid ${SKY};outline-offset:5px}
  .pl-bar:before{content:"";position:absolute;left:0;right:0;top:${px(-11)};bottom:${px(-11)}}
  .pl-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:inherit;background:${SKY}}
  .pl-times{display:flex;justify-content:space-between;font-size:${TYPE.small};color:${SOFT};font-variant-numeric:tabular-nums}
  .pl-pick{align-self:flex-start}
  .pl-ctl{display:flex;align-items:center;justify-content:space-between}
  .pl-prog+.pl-ctl,.pl-pick+.pl-ctl{margin-top:${px(-8)}}
  .pl-vol{display:flex;align-items:center;gap:${px(6)};margin:${px(-6)} 0}
  .pl .pl-v{-webkit-appearance:none;appearance:none;flex:1;min-width:0;height:${px(5)};margin:0 ${px(4)};border:0;border-radius:${px(3)};outline:none;
    background:linear-gradient(90deg,${SKY} 0%,${SKY} var(--p,0%),#ffffff24 var(--p,0%),#ffffff24 100%)}
  .pl-v::-webkit-slider-thumb{-webkit-appearance:none;width:${px(24)};height:${px(24)};border-radius:50%;background:#fff;border:0}
  .pl-v::-moz-range-thumb{width:${px(24)};height:${px(24)};border-radius:50%;background:#fff;border:0}
  .pl-v:focus-visible{outline:2px solid ${SKY};outline-offset:5px}
  .pl-v:disabled{opacity:.35}
`;

/** The whole-page layout (playerHtml's `page`, plexHtml's `page`), at the scale of the page. Goes after playerCss. */
export const playerPageCss = `
  .pl.page{max-width:none;container-type:normal}
  .pl.page .pl-in{--s:inherit;display:grid;grid-template-columns:auto minmax(0,1fr);
    grid-template-areas:"art tt" "art prog" "art ctl" "art vol";
    align-items:center;align-content:center;column-gap:${px(22)};row-gap:0;padding:0;border:0;border-radius:0;
    background:none;box-shadow:none;-webkit-backdrop-filter:none;backdrop-filter:none}
  .pl.page .pl-top{display:contents}
  .pl.page .pl-art{grid-area:art;width:min(${px(270)},42vw);height:auto;aspect-ratio:1;box-shadow:0 ${px(11)} ${px(30)} rgba(0,0,0,.55)}
  .pl.page .pl-art ha-icon{--mdc-icon-size:${px(68)}}
  .pl.page .pl-tt{grid-area:tt;align-self:end}
  .pl.page .pl-t{font-size:${TYPE.page};line-height:1.12;margin-top:${px(4)};${twoLines}}
  .pl.page .pl-s{font-size:${TYPE.words};margin-top:${px(3)}}
  .pl.page .pl-prog,.pl.page .pl-pick{grid-area:prog;margin-top:${px(13)}}
  .pl.page .pl-ctl{grid-area:ctl;margin-top:${px(6)}}
  .pl.page :is(.pl-ctl,.pl-vol) .btn{flex:0 1 auto;width:${px(48)};height:auto;min-height:0;aspect-ratio:1}
  .pl.page .pl-ctl .btn.go{width:${px(64)}}
  .pl.page .pl-vol{grid-area:vol;margin-top:${px(6)}}
  @media (orientation:portrait){
    .pl.page .pl-in{grid-template-columns:minmax(0,1fr);grid-template-areas:"art" "tt" "prog" "ctl" "vol";justify-items:stretch}
    .pl.page .pl-art{justify-self:center;width:min(${px(300)},calc(100cqh - ${px(375)}));margin-bottom:${px(11)}}
  }
`;

/** The one-row player (playerHtml's `strip`), without a frame: it sits in a card of its own. Goes after playerCss. The title may take two lines. */
export const playerStripCss = `
  .pl.strip{container-type:normal;max-width:none;display:flex;align-items:center;gap:${px(8)}}
  .pl.strip .pl-art{width:${px(54)};height:${px(54)}}
  .pl.strip .pl-tt{align-self:stretch;display:grid;align-content:center}
  .pl.strip .pl-t{margin-top:0;font-size:${TYPE.words};line-height:1.15;${twoLines}}
  .pl.strip .btn{width:${px(48)};height:${px(48)};min-height:0}
`;
