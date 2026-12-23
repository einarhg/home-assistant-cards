// Music: the player taps (the shared player in the side panel, the Media tab and the popup), and the music popup: hold
// the speaker on the map to open it; it shows the shared player for the speaker it controls and a button
// per speaker to move the music there.

import { bindHold } from '../../ui/hold.ts';
import { bindPlayer, musicAssistantPlayers, openLibrary, playerHtml, speakerName, tickPlayers } from '../../features/music/music.ts';
import { POPUP_FRAME, speakersHtml } from './music-popup.ts';
import { stateObj } from '../../core/ha.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

export class MusicPart {
  card: HomeMap;
  library: ReturnType<typeof openLibrary> | null;
  isOpen: boolean;
  volumeDrag: boolean;
  picked: string | null;
  pending: { id: string; until: number } | null;
  rendered: string | null | undefined;

  constructor(card: HomeMap) {
    this.card = card;
    this.library = null; // the music library window, while it is open
    this.isOpen = false; // the popup
    this.volumeDrag = false; // the popup's volume slider is held: don't redraw it
    this.picked = null; // the speaker picked in the popup or the Media tab
    this.pending = null; // { id, until }: the speaker the music is moving to
  }

  setHass(hass: MapHass | undefined) {
    if (this.library) this.library.setHass(hass);
  }

  closeLibrary() {
    if (this.library) this.library.close();
  }

  /** The Music Assistant speakers. */
  speakers() {
    return this.card.hass ? musicAssistantPlayers(this.card.hass) : [];
  }

  /** A button per speaker to move the music there, in a row with class `cls`; none for a single speaker. */
  speakersHtml(cls: string) {
    const players = this.speakers();
    const moving = this.pending && Date.now() < this.pending.until ? this.pending.id : null;
    return players.length > 1 ? `<div class="${cls}" role="group" aria-label="Speaker">${speakersHtml(this.card.hass, players, this.player(), moving)}</div>` : '';
  }

  /** The player the popup and the Media tab control: this speaker if it is playing, else whatever plays, else the one picked. */
  player() {
    const h = this.card.hass;
    const c = this.card.config;
    const players = this.speakers();
    const is = (id: string | undefined, s: string) => stateObj(h, id)?.state === s;
    if (is(c.player, 'playing')) return c.player;
    return players.find((id) => is(id, 'playing')) || (is(c.player, 'paused') ? c.player : players.find((id) => is(id, 'paused'))) || this.picked || c.player;
  }

  wire() {
    const card = this.card;
    const sr = card.shadowRoot;
    bindPlayer(sr, () => ({
      hass: card.hass,
      call: (domain, service, data) => card.call(domain, service, data),
      card,
      volumeDrag: (active) => {
        this.volumeDrag = active;
        if (active) return;
        this.draw();
        card.media.draw();
      },
      library: (id) => {
        if (!this.library) this.library = openLibrary(card, card.hass, id, () => (this.library = null));
      },
    }));
    bindHold(sr, '[data-act="spk"]', () => this.open(true));
  }

  /** Opens (or closes) the popup. */
  open(open: boolean) {
    const sr = this.card.shadowRoot;
    let pop = sr.getElementById('mpop');
    if (!pop) {
      const w = sr.getElementById('wpop');
      if (!w) return;
      w.insertAdjacentHTML('afterend', POPUP_FRAME);
      pop = sr.getElementById('mpop');
    }
    if (!pop) return;
    if (!open) {
      pop.classList.remove('open');
      this.isOpen = false;
      this.picked = null;
      return;
    }
    this.isOpen = true;
    this.rendered = null;
    pop.classList.add('open');
    this.card.placePopup(pop);
    this.draw();
  }

  /** The popup: the shared player for the speaker it controls, and a button per speaker to move the music there. */
  draw() {
    if (!this.isOpen) return;
    const h = this.card.hass;
    const sr = this.card.shadowRoot;
    const P = this.player();
    const box = sr.getElementById('mu');
    if (!box || !stateObj(h, P)) return;
    if (this.volumeDrag) return; // the volume slider is held: redraw when it is let go
    const html = playerHtml(h, P, { extra: this.speakersHtml('mu-row') });
    if (this.rendered !== html) {
      this.rendered = html;
      box.innerHTML = html;
      tickPlayers(box, h);
    }
  }

  /** A button: close the popup, or move the music to a speaker. */
  async action(m: Element) {
    const k = m.getAttribute('data-mu');
    const h = this.card.hass;
    const P = this.player();
    if (k === 'close') {
      this.open(false);
      return;
    }
    if (k === 'spk') {
      const e = m.getAttribute('data-ent');
      if (!e || e === P) return;
      const st = stateObj(h, P)?.state;
      if (st === 'playing' || st === 'paused') {
        if (!(await this.card.call('music_assistant', 'transfer_queue', { entity_id: e, source_player: P, auto_play: st === 'playing' }))) return;
        this.card.toast(`Moving the music to ${speakerName(h, e)}`);
      }
      this.pending = { id: e, until: Date.now() + 15000 };
      this.picked = e;
      this.draw();
      this.card.media.draw();
    }
  }
}
