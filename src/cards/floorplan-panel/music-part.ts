// Music: the player taps (the shared player in the side panel, the Media tab and the popup), and the music popup: hold
// the speaker on the map to open it; it shows the shared player for the speaker it controls and a button
// per speaker to move the music there.

import { bindHold } from '../../ui/hold.ts';
import { LibraryHost, bindPlayer, libraryOf, playerHtml, speakerName, tickPlayers } from '../../features/music/music.ts';
import { mainPlayer } from '../../home/home.ts';
import { POPUP_FRAME, speakersHtml } from './music-popup.ts';
import { stateObj } from '../../core/ha.ts';
import type { HomeMap } from './card.ts';

export class MusicPart {
  card: HomeMap;
  readonly library: LibraryHost;
  isOpen: boolean;
  volumeDrag: boolean;
  picked: string | null;
  pending: { id: string; until: number } | null;
  rendered: string | null | undefined;

  constructor(card: HomeMap) {
    this.card = card;
    this.library = new LibraryHost(card);
    this.isOpen = false; // the popup
    this.volumeDrag = false; // the popup's volume slider is held: don't redraw it
    this.picked = null; // the speaker picked in the popup or the Media tab
    this.pending = null; // { id, until }: the speaker the music is moving to
  }

  /** The library module behind the home's main player. */
  private get module() {
    return libraryOf(mainPlayer(this.card.home));
  }

  /** The speakers that can take over the music. */
  speakers() {
    return this.module?.speakers(this.card.hass) ?? [];
  }

  /** A button per speaker to move the music there, in a row with class `cls`; none for a single speaker. */
  speakersHtml(cls: string) {
    const players = this.speakers();
    const moving = this.pending && Date.now() < this.pending.until ? this.pending.id : null;
    const buttons = speakersHtml(this.card.home, this.card.hass, players, this.player(), moving);
    return players.length > 1 ? `<div class="${cls}" role="group" aria-label="Speaker">${buttons}</div>` : '';
  }

  /** The player the popup and the Media tab control: this speaker if it is playing, else whatever plays, else the one picked. */
  player() {
    const { hass: h, home } = this.card;
    const main = mainPlayer(home)?.entity;
    const players = this.speakers();
    const is = (id: string | undefined, s: string) => stateObj(h, id)?.state === s;
    if (is(main, 'playing')) return main;
    return players.find((id) => is(id, 'playing')) || (is(main, 'paused') ? main : players.find((id) => is(id, 'paused'))) || this.picked || main;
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
      library: (id) => this.library.open(id),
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
    const html = playerHtml(h, this.card.home, P, { extra: this.speakersHtml('mu-row') });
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
      if (this.module && P && (st === 'playing' || st === 'paused')) {
        if (!(await this.card.call(...this.module.move(P, e, st === 'playing')))) return;
        this.card.toast(`Moving the music to ${speakerName(this.card.home, h, e)}`);
      }
      this.pending = { id: e, until: Date.now() + 15000 };
      this.picked = e;
      this.draw();
      this.card.media.draw();
    }
  }
}
