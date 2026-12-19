// Music: the player taps (the shared player in the side panel and the popup), and the music popup: hold
// the speaker on the map to open it; it shows the shared player for the speaker it controls and a button
// per speaker to move the music there.

import { bindHold } from '../../shared/hold.js';
import { bindPlayer, musicAssistantPlayers, openLibrary, playerHtml, tickPlayers } from '../../shared/music.js';
import { closestWith } from './dom.js';
import { POPUP_FRAME, speakersHtml } from './music-popup.js';

export class MusicPart {
  constructor(card) {
    this.card = card;
    this.library = null; // the music library window, while it is open
    this.isOpen = false; // the popup
    this.volumeDrag = false; // the popup's volume slider is held: don't redraw it
    this.picked = null; // the speaker picked in the popup
    this.pending = null; // { id, until }: the speaker the music is moving to
  }

  setHass(hass) {
    if (this.library) this.library.setHass(hass);
  }

  closeLibrary() {
    if (this.library) this.library.close();
  }

  /** The Music Assistant speakers. */
  speakers() {
    return musicAssistantPlayers(this.card.hass);
  }

  /** The player the popup controls: this speaker if it is playing, else whatever plays, else the one picked. */
  player() {
    const h = this.card.hass;
    const c = this.card.config;
    const players = this.speakers();
    const is = (id, s) => h.states[id] && h.states[id].state === s;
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
        if (!active) this.draw();
      },
      library: (id) => {
        if (!this.library) this.library = openLibrary(card, card.hass, id, () => (this.library = null));
      },
    }));
    const up = (el, attr) => closestWith(sr, el, attr);
    bindHold(sr, '[data-act="spk"]', () => this.open(true));
    sr.addEventListener(
      'click',
      (ev) => {
        const t = ev.target;
        if (t.id === 'mpop') {
          ev.stopPropagation();
          this.open(false);
          return;
        }
        const m = up(t, 'data-mu');
        if (m) {
          ev.stopPropagation();
          this.action(m);
        }
      },
      true,
    );
  }

  /** Opens (or closes) the popup. */
  open(open) {
    const sr = this.card.shadowRoot;
    let pop = sr.getElementById('mpop');
    if (!pop) {
      const w = sr.getElementById('wpop');
      if (!w) return;
      w.insertAdjacentHTML('afterend', POPUP_FRAME);
      pop = sr.getElementById('mpop');
    }
    if (!open) {
      pop.classList.remove('open');
      this.isOpen = false;
      this.picked = null;
      return;
    }
    this.isOpen = true;
    sr.getElementById('mu')._h = null;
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
    if (!box || !h.states[P]) return;
    if (this.volumeDrag) return; // the volume slider is held: redraw when it is let go
    const pend = this.pending && Date.now() < this.pending.until ? this.pending.id : null;
    const html = playerHtml(h, P, { extra: `<div class="mu-row">${speakersHtml(h, this.speakers(), P, pend)}</div>` });
    if (box._h !== html) {
      box._h = html;
      box.innerHTML = html;
      tickPlayers(box, h);
    }
  }

  /** A popup button: close, or move the music to a speaker. */
  async action(m) {
    const k = m.getAttribute('data-mu');
    const h = this.card.hass;
    const P = this.player();
    if (k === 'close') {
      this.open(false);
      return;
    }
    if (k === 'spk') {
      const e = m.getAttribute('data-ent');
      if (e === P) return;
      const st = (h.states[P] || {}).state;
      if (st === 'playing' || st === 'paused') {
        if (!(await this.card.call('music_assistant', 'transfer_queue', { entity_id: e, source_player: P, auto_play: st === 'playing' }))) return;
        this.card.toast(`Moving the music to ${(h.states[e].attributes || {}).friendly_name || e}`);
      }
      this.pending = { id: e, until: Date.now() + 15000 };
      this.picked = e;
      this.draw();
    }
  }
}
