// The music popup: its frame (the player inside is the shared one, music.ts) and the row of speakers
// to move the music to.

import { esc } from '../../core/text.ts';

/** The popup's frame, added once after the laundry popup; the card puts the player in #mu. */
export const POPUP_FRAME =
  '<div class="ov wpop" id="mpop"><div class="wcol"><button class="x" data-mu="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button><div class="wbox"><div class="mu" id="mu"></div></div></div></div>';

/** A button per Music Assistant player: the one the popup controls "on", playing ones "live", one just picked "pend". */
import type { HassStates } from '../../core/ha.ts';
import { speakerName } from '../../features/music/music.ts';

export const speakersHtml = (hass: HassStates | undefined, players: string[], current?: string, pending?: string | null) =>
  players
    .map((id) => {
      const st = hass?.states?.[id];
      const cls = ['pill sm', id === current ? 'on' : '', st?.state === 'playing' ? 'playing' : '', id === pending && id !== current ? 'pend' : ''].filter(Boolean).join(' ');
      return `<button data-mu="spk" data-ent="${esc(id)}" class="${cls}"><ha-icon icon="${/tv|webos/i.test(id) ? 'mdi:television' : 'mdi:speaker'}"></ha-icon>${esc(speakerName(hass, id))}</button>`;
    })
    .join('');
