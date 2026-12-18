// The side panel (below the map in portrait): music, weather, the vacuum button and the Lights card, and
// the taps there and in the top bar (downstairs door, alert chip, lock chip). Each card in it redraws only
// when its HTML changes.

import { bindHold } from '../../shared/hold.js';
import { openMoreInfo, stateOf } from '../../shared/ha.js';
import { dragBrightness } from '../../shared/level-bar.js';
import { playerHtml, tickPlayers } from '../../shared/music.js';
import { DOWNSTAIRS } from './config.js';
import { closestWith } from './dom.js';
import { lightsCardHtml, vacuumCardHtml, weatherCardHtml } from './rail.js';
import { alerts } from './summary.js';

export class SidePart {
  constructor(card) {
    this.card = card;
    this.progressTimer = null; // moves the music progress every second
    this.rowDragging = false; // a room row is being dragged: don't redraw the Lights card
    this.rowLevel = null; // { ri, p }: a level just set by dragging, shown until HA catches up
    this.rowLevelTimer = null;
  }

  draw() {
    const card = this.card;
    const sr = card.shadowRoot;
    const rail = sr.getElementById('rail');
    if (!rail) return;
    const h = card.hass;
    const c = card.config;
    const put = (id, html, grow) => {
      let el = sr.getElementById(id);
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.className = grow ? 'card rc grow' : 'card rc';
        rail.appendChild(el);
      }
      if (el._h !== html) {
        el._h = html;
        el.innerHTML = html;
      }
    };
    put('rc-mu', playerHtml(h, card.music.player(), { volume: false }));
    put('rc-wx', weatherCardHtml(h, c, card.forecast(), card.dailyForecast()));
    put('rc-vac', vacuumCardHtml(h, c, card.vacuumControl.busy));
    tickPlayers(sr, h);
    if (!this.progressTimer)
      this.progressTimer = setInterval(() => {
        if (!card.isConnected) {
          clearInterval(this.progressTimer);
          this.progressTimer = null;
          return;
        }
        tickPlayers(card.shadowRoot, card.hass);
      }, 1000);
    if (!this.rowDragging) put('rc-li', lightsCardHtml(c.rooms, (f) => card.fixtureState(f), this.rowLevel), true);
  }

  /** Taps in the top bar and side panel (capture phase, before the map's own handler). */
  wire() {
    const card = this.card;
    const sr = card.shadowRoot;
    const up = (el, attr) => closestWith(sr, el, attr);
    this.wireLights();
    sr.addEventListener(
      'click',
      (ev) => {
        if (this.firstClick(ev)) return;
        const t = ev.target;
        const rl = up(t, 'data-rl');
        const al = up(t, 'data-alert');
        const ao = up(t, 'data-aoff');
        const dn = up(t, 'data-dn');
        if (dn) {
          // one tap opens
          ev.stopPropagation();
          card.call('script', 'turn_on', { entity_id: card.config.downstairs || DOWNSTAIRS });
          card.toast('Opening the downstairs door');
          card.header.draw();
          return;
        }
        const vk = up(t, 'data-vac');
        if (vk) {
          ev.stopPropagation();
          const go = vk.getAttribute('data-vac') === 'home';
          card.vacuumControl.run(go ? 'home' : 'go');
          card.toast(go ? 'Vacuum going home' : 'Vacuum cleaning everywhere');
          return;
        }
        if (ao) {
          ev.stopPropagation();
          this.allOff();
          return;
        }
        if (rl) {
          ev.stopPropagation();
          this.toggleRoom(+rl.getAttribute('data-rl'));
          return;
        }
        if (al) {
          ev.stopPropagation();
          const x = alerts(card.hass, card.config)[0];
          if (!x) return;
          if (x.room != null) card.showRoom(x.room);
          else if (x.wash) card.laundry.open(true);
          else if (x.more) openMoreInfo(card, x.more);
        }
      },
      true,
    );
  }

  /** Hold a room row to open the room, drag it sideways to dim it. The click handler skips the click after either. */
  wireLights() {
    const card = this.card;
    const sr = card.shadowRoot;
    bindHold(sr, '[data-rl]', (row) => card.showRoom(Number(row.dataset.rl)), {
      ignore: '[data-rfx]',
      drag: (row, ev) => {
        const ri = Number(row.dataset.rl);
        const ids = this.roomLights(ri).ids.filter((id) => id.startsWith('light.'));
        if (!ids.length) return;
        this.rowDragging = true;
        dragBrightness(row, ev, card, ids, {
          finish: (p) => {
            this.rowDragging = false;
            if (p != null) this.showLevel(ri, p);
            else {
              sr.getElementById('rc-li')._h = null;
              card.refresh();
            }
          },
        });
      },
    });
  }

  /** Checked first by the click handler: fixture icons, the lock chip, a room's "All off". True = handled. */
  firstClick(ev) {
    const card = this.card;
    const up = (attr) => closestWith(card.shadowRoot, ev.target, attr);
    const fb = up('data-rfx');
    if (fb) {
      ev.stopPropagation();
      const k = fb.getAttribute('data-rfx').split(':');
      this.toggleFixture(+k[0], +k[1]);
      return true;
    }
    const lk = up('data-more');
    if (lk && lk.classList.contains('lk') && lk.getAttribute('data-more') === card.config.lock) {
      ev.stopPropagation();
      this.toggleLock();
      return true;
    }
    const ro = up('data-roff');
    if (ro) {
      ev.stopPropagation();
      this.roomOff(+ro.getAttribute('data-roff'));
      return true;
    }
    return false;
  }

  /** Lock chip: one tap locks or unlocks. */
  toggleLock() {
    const card = this.card;
    const id = card.config.lock;
    const locked = stateOf(card.hass, id) === 'locked';
    card.call('lock', locked ? 'unlock' : 'lock', { entity_id: id });
    card.toast(locked ? 'Unlocking the front door' : 'Locking the front door');
  }

  /** Every light on the map off. */
  allOff() {
    const card = this.card;
    const ids = [];
    card.fixtures().forEach((x) =>
      x.f.ids.forEach((id) => {
        if (stateOf(card.hass, id) === 'on') ids.push(id);
      }),
    );
    if (ids.length) card.call('light', 'turn_off', { entity_id: ids });
    card.toast(ids.length ? 'All lights off' : 'Already dark');
  }

  /** Room switch in the Lights card: anything on turns the room off, else every fixture on. */
  toggleRoom(ri) {
    const card = this.card;
    const r = card.config.rooms[ri];
    if (!r) return;
    const { ids, anyOn } = this.roomLights(ri);
    if (!ids.length) return;
    card.call('homeassistant', anyOn ? 'turn_off' : 'turn_on', { entity_id: ids });
    card.toast(`${r.name} lights ${anyOn ? 'off' : 'on'}`);
  }

  roomLights(ri) {
    const card = this.card;
    const fx = (card.config.rooms[ri]?.fixtures || []).filter((f) => !card.fixtureState(f).na);
    const on = fx.filter((f) => card.fixtureState(f).on);
    return { anyOn: on.length > 0, ids: (on.length ? on : fx).flatMap((f) => card.lightTarget(f)) };
  }

  showLevel(ri, p) {
    const card = this.card;
    this.rowLevel = { ri, p };
    clearTimeout(this.rowLevelTimer);
    this.rowLevelTimer = setTimeout(() => {
      this.rowLevel = null;
      card.refresh();
    }, 2500);
    card.refresh();
  }

  toggleFixture(ri, fi) {
    const card = this.card;
    const r = card.config.rooms[ri];
    const f = r && (r.fixtures || [])[fi];
    if (!f) return;
    const q = card.fixtureState(f);
    if (q.na) return;
    card.call('homeassistant', q.on ? 'turn_off' : 'turn_on', { entity_id: card.lightTarget(f) });
    card.toast(`${f.name} ${q.on ? 'off' : 'on'}`);
  }

  /** "All off" in a room's Lights section: every fixture in the room. */
  roomOff(ri) {
    const card = this.card;
    const r = card.config.rooms[ri];
    if (!r) return;
    const ids = [];
    (r.fixtures || []).forEach((f) => {
      if (!card.fixtureState(f).na) card.lightTarget(f).forEach((i) => ids.push(i));
    });
    if (!ids.length) return;
    card.call('homeassistant', 'turn_off', { entity_id: ids });
    card.toast(`${r.name} lights off`);
  }
}
