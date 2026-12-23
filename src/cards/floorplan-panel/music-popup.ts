// The music popup: its frame (the player inside is the shared one, features/music/) and the row of speakers
// to move the music to.

import type { HassStates } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { speakerName } from '../../features/music/music.ts';
import { devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { haIcon } from '../../ui/icon.ts';

/** The popup's frame, added once after the laundry popup; the card puts the player in #mu. */
export const POPUP_FRAME = [
  `<div class="ov wpop" id="mpop"><div class="wcol"><button class="x" data-mu="close" aria-label="Close">${haIcon('mdi:close')}</button>`,
  '<div class="wbox"><div class="mu" id="mu"></div></div></div></div>',
].join('');

/** A button per speaker: the one the popup controls "on", playing ones "live", one just picked "pend". */
export const speakersHtml = (home: Home, hass: HassStates | undefined, players: string[], current?: string, pending?: string | null) =>
  players.map((id) => {
    const { state, attributes } = hass?.states?.[id] ?? {};
    const look = ['pill sm', id === current && 'on', state === 'playing' && 'playing', id === pending && id !== current && 'pend'].filter(Boolean).join(' ');
    const { icon = attributes?.device_class === 'tv' ? 'mdi:television' : 'mdi:speaker' } = devicesOf(home, 'player').find(({ entity }) => entity === id) ?? {};
    return `<button data-mu="spk" data-ent="${esc(id)}" class="${look}">${haIcon(icon)}${esc(speakerName(home, hass, id))}</button>`;
  }).join('');
