// Music: which speaker the Home Map controls, the player's taps (the shared player in the side panel and the Media tab), and
// a button per speaker to move the music there. The whole player with the library is the Media tab: the cover opens it, and
// so does holding the speaker on the map.

import type { HassStates } from '../../core/ha.ts';
import { openMoreInfo, stateObj } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { bindPlayer, libraryOf, speakerName } from '../../features/music/music.ts';
import { devicesOf, mainPlayer } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { bindHold } from '../../ui/hold.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import { tabsOf } from './tabs-part.ts';

/** The one the card controls is "on", one just picked "pend". */
function speakerButton(home: Home, hass: HassStates | undefined, id: string, current: string | undefined, moving: string | null) {
  const look = [id === current && 'on', id === moving && id !== current && 'pend'].filter(Boolean).join(' ');
  const { icon = stateObj(hass, id)?.attributes?.device_class === 'tv' ? 'mdi:television' : 'mdi:speaker' }
    = devicesOf(home, 'player').find(({ entity }) => entity === id) ?? {};
  return `<button data-mu="spk" data-ent="${esc(id)}" class="${look}">${haIcon(icon)}${esc(speakerName(home, hass, id))}</button>`;
}

export class MusicPart {
  card: HomeMap;
  /** The volume slider is held: its player isn't drawn. */
  volumeDrag = false;
  /** The speaker picked while nothing plays. */
  private picked: string | null = null;
  /** The speaker the music is moving to, for a while. */
  private pending: { id: string; until: number } | null = null;

  constructor(card: HomeMap) {
    this.card = card;
  }

  reset() {
    this.picked = this.pending = null;
  }

  /** The library module behind the home's main player. */
  private get module() {
    return libraryOf(mainPlayer(this.card.home));
  }

  /** The speakers that can take over the music. */
  speakers() {
    return this.module?.speakers(this.card.hass) ?? [];
  }

  /** A button per speaker to move the music there; none for a single speaker. */
  speakersHtml() {
    const { card: { hass, home }, pending } = this;
    const players = this.speakers();
    const moving = pending && Date.now() < pending.until ? pending.id : null;
    const buttons = players.map((id) => speakerButton(home, hass, id, this.player(), moving));
    return players.length > 1 ? `<div class="speakers" role="group" aria-label="Speaker">${buttons.join('')}</div>` : '';
  }

  /** The player the card controls: the main speaker if it is playing, else whatever plays, else the one picked. */
  player() {
    const { hass: h, home } = this.card;
    const main = mainPlayer(home)?.entity;
    const players = this.speakers();
    const is = (id: string | undefined, s: string) => stateObj(h, id)?.state === s;
    if (is(main, 'playing')) return main;
    return players.find((id) => is(id, 'playing')) || (is(main, 'paused') ? main : players.find((id) => is(id, 'paused'))) || this.picked || main;
  }

  wire() {
    const { card } = this;
    bindPlayer(card.shadowRoot, () => ({
      hass: card.hass,
      call: (domain, service, data) => card.call(domain, service, data),
      card,
      volumeDrag: (active) => {
        this.volumeDrag = active;
        if (!active) card.media.draw();
      },
      library: () => this.open(),
    }));
    bindHold(card.shadowRoot, '[data-act="spk"]', (el) => {
      if (!this.open() && el.dataset.e) openMoreInfo(card, el.dataset.e);
    });
  }

  /** Opens the Media tab. False when the home left it out. */
  private open() {
    const { home, tabs } = this.card;
    if (!tabsOf(home).includes('media')) return false;
    tabs.open('media');
    return true;
  }

  /** Moves the music to a speaker. */
  async moveTo(e?: string) {
    const { card } = this;
    const from = this.player();
    if (!e || e === from) return;
    const state = stateObj(card.hass, from)?.state;
    if (this.module && from && (state === 'playing' || state === 'paused')) {
      if (!(await card.call(...this.module.move(from, e, state === 'playing')))) return;
      card.toast(`Moving the music to ${speakerName(card.home, card.hass, e)}`);
    }
    this.pending = { id: e, until: Date.now() + 15000 };
    this.picked = e;
    card.media.draw();
  }
}
