// Music: which speaker the Home Map controls, the player's taps, and a button per speaker to move the music there. The cover
// opens the library (media-part.ts), and so does holding the speaker on the plan.

import type { HassStates } from '../../core/ha.ts';
import { openMoreInfo, stateObj } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { bindPlayer, libraryOf, playerNow, speakerName } from '../../features/music/music.ts';
import { devicesOf, mainPlayer } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { bindHold } from '../../ui/hold.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';

/** The one the card controls is "on", one just picked "pend". */
function speakerButton(home: Home, hass: HassStates | undefined, id: string, current: string | undefined, moving: string | null) {
  const look = [id === current && 'on', id === moving && id !== current && 'pend'].filter(Boolean).join(' ');
  const { icon = stateObj(hass, id)?.attributes?.device_class === 'tv' ? 'mdi:television' : 'mdi:speaker' }
    = devicesOf(home, 'player').find(({ entity }) => entity === id) ?? {};
  return html`<button data-mu="spk" data-ent=${id} class=${look} aria-pressed=${id === current}>${haIcon(icon)}${speakerName(home, hass, id)}</button>`;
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
  speakersHtml(): Html | '' {
    const { card: { hass, home }, pending } = this;
    const players = this.speakers();
    const moving = pending && Date.now() < pending.until ? pending.id : null;
    const buttons = players.map((id) => speakerButton(home, hass, id, this.player(), moving));
    return players.length > 1 ? html`<div class="speakers" role="group" aria-label=${say('Speaker')}>${buttons}</div>` : '';
  }

  /** The player the card controls: the main speaker if it is playing, else whatever plays, else the one picked. */
  player() {
    const { hass, home } = this.card;
    return playerNow(hass, home, this.module ? this.speakers() : undefined, this.picked);
  }

  wire() {
    const { card } = this;
    bindPlayer(card.shadowRoot, () => ({
      hass: card.hass,
      call: (domain, service, data) => card.call(domain, service, data),
      card,
      volumeDrag: (active) => {
        this.volumeDrag = active;
        if (!active) card.redraw();
      },
      library: () => card.media.openLibrary(),
    }));
    bindHold(card.shadowRoot, '[data-act="spk"]', (el) => {
      if (!card.media.openLibrary() && el.dataset.e) openMoreInfo(card, el.dataset.e);
    });
  }

  /** Moves the music to a speaker. */
  async moveTo(e?: string) {
    const { card } = this;
    const from = this.player();
    if (!e || e === from) return;
    const state = stateObj(card.hass, from)?.state;
    if (this.module && from && (state === 'playing' || state === 'paused')) {
      if (!(await card.call(...this.module.move(from, e, state === 'playing')))) return;
      card.toast(say('Moving the music to {name}', { name: speakerName(card.home, card.hass, e) }));
    }
    this.pending = { id: e, until: Date.now() + 15000 };
    this.picked = e;
    card.redraw();
  }
}
