// The music popup's markup (now playing, controls, volume, speakers, library button), and the player
// icons the side panel's music card uses too.

import { ICON_PATHS } from '../../shared/music.js';
import { esc } from '../../shared/text.js';

/** A player button icon (shared music icons); `attrs` go on the svg, e.g. ' id="mu-pp"'. */
export const icon = (name, attrs = '') => `<svg${attrs} viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name]}</svg>`;

/** The popup's frame, added once after the laundry popup. */
export const POPUP_FRAME =
  '<div class="wpop" id="mpop"><div class="wcol"><button class="x" data-mu="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button><div class="wbox"><div class="mu" id="mu"></div></div></div></div>';

/** The popup's content; the card fills in the player (mu-a, mu-b, mu-art, mu-pp, mu-sh, mu-v, mu-spk). */
export const POPUP_CONTENT = [
  '<div class="mu-top"><div class="mu-art" id="mu-art"><ha-icon icon="mdi:music"></ha-icon></div><div class="mu-tt"><div class="a" id="mu-a"></div><div class="b" id="mu-b"></div></div></div>',
  `<div class="mu-ctl"><button data-mu="shuf" id="mu-sh" class="sh" title="Shuffle">${icon('shuffle')}</button><button data-mu="prev" aria-label="Previous">${icon('prev')}</button><button class="big" data-mu="pp" aria-label="Play or pause">${icon('play', ' id="mu-pp"')}</button><button data-mu="next" aria-label="Next">${icon('next')}</button><span class="mu-sp"></span></div>`,
  `<div class="mu-vol">${icon('sound', ' class="mvi"')}<input type="range" min="0" max="100" step="1" data-mvol id="mu-v"></div>`,
  '<div class="mu-row" id="mu-spk"></div>',
  '<div class="mu-row"><button data-mu="lib"><ha-icon icon="mdi:playlist-music"></ha-icon>Music library</button></div>',
].join('\n        ');

/** A button per Music Assistant player: the one the popup controls marked "on", playing ones "live". */
export const speakersHtml = (hass, players, current) =>
  players
    .map((id) => {
      const st = hass.states[id];
      return `<button data-mu="spk" data-ent="${id}" class="${id === current ? 'on' : ''}${st.state === 'playing' ? ' live' : ''}"><ha-icon icon="${/tv|webos/i.test(id) ? 'mdi:television' : 'mdi:speaker'}"></ha-icon>${esc(st.attributes.friendly_name || id)}</button>`;
    })
    .join('');
