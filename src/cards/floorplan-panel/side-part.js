// The side panel (below the map in portrait): music, weather, the vacuum button and the Lights card, and
// the taps there and in the top bar (downstairs door, alert chip, lock chip). Each card in it redraws only
// when its HTML changes.

import { openMoreInfo, stateOf } from '../../shared/ha.js';
import { playerHtml, tickPlayers } from '../../shared/music.js';
import { DOWNSTAIRS } from './config.js';
import { closestWith } from './dom.js';
import { lightsCardHtml, vacuumCardHtml, weatherCardHtml } from './rail.js';
import { alerts } from './summary.js';

export class SidePart {
  constructor(card) {
    this.card = card;
    this.lightsWired = false;
    this.progressTimer = null; // moves the music progress every second
    this.rowHeld = false; // a room row was held or dragged: skip the click that follows
    this.rowPress = null; // { b, x, y, id, d, p }: a room row being pressed or dragged
    this.rowTimer = null;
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
        el.className = grow ? 'rc grow' : 'rc';
        rail.appendChild(el);
      }
      if (el._h !== html) {
        el._h = html;
        el.innerHTML = html;
      }
    };
    put('rc-mu', playerHtml(h, card.music.player(), { volume: false }));
    put('rc-wx', weatherCardHtml(h, c, card.forecast(), card.dailyForecast()));
    put('rc-vac', vacuumCardHtml(h, c));
    if (!this.lightsWired) {
      this.lightsWired = true;
      this.wireLights();
    }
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
          card.call('vacuum', go ? 'return_to_base' : 'start', { entity_id: card.config.vacuum });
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
          if (this.rowHeld) {
            this.rowHeld = false;
            return;
          }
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
    const up = (el, attr) => closestWith(sr, el, attr);
    const stop = () => clearTimeout(this.rowTimer);
    sr.addEventListener(
      'pointerdown',
      (ev) => {
        const b = up(ev.target, 'data-rl');
        if (!b || up(ev.target, 'data-rfx')) return;
        this.rowHeld = false;
        stop();
        this.rowPress = { b, x: ev.clientX, y: ev.clientY, id: ev.pointerId, d: false };
        this.rowTimer = setTimeout(() => {
          this.rowHeld = true;
          this.rowPress = null;
          card.showRoom(+b.getAttribute('data-rl'));
        }, 550);
      },
      true,
    );
    sr.addEventListener(
      'pointermove',
      (ev) => {
        const g = this.rowPress;
        if (!g || g.id !== ev.pointerId) return;
        const dx = ev.clientX - g.x;
        const dy = ev.clientY - g.y;
        if (!g.d) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
            stop();
            this.rowPress = null;
            return;
          }
          if (Math.abs(dx) < 8) return;
          g.d = true;
          stop();
          this.rowDragging = true;
          g.b.classList.add('drag', 'on');
          try {
            g.b.setPointerCapture(ev.pointerId);
          } catch (err) {
            /* the pointer is gone already */
          }
        }
        const rc = g.b.getBoundingClientRect();
        g.p = Math.max(1, Math.min(100, Math.round(((ev.clientX - rc.left) / rc.width) * 100)));
        g.b.style.setProperty('--lp', `${g.p}%`);
        const tx = g.b.querySelector('.rc-lp');
        if (tx) tx.textContent = `${g.p}%`;
        ev.preventDefault();
      },
      true,
    );
    const end = () => {
      stop();
      const g = this.rowPress;
      this.rowPress = null;
      if (!g || !g.d) return;
      this.rowDragging = false;
      this.rowHeld = true;
      g.b.classList.remove('drag');
      if (g.p) this.dimRoom(+g.b.getAttribute('data-rl'), g.p);
    };
    sr.addEventListener('pointerup', end, true);
    sr.addEventListener('pointercancel', end, true);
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
    const fx = (r.fixtures || []).filter((f) => !card.fixtureState(f).na);
    const on = fx.filter((f) => card.fixtureState(f).on);
    const ids = [];
    (on.length ? on : fx).forEach((f) => card.lightTarget(f).forEach((i) => ids.push(i)));
    if (!ids.length) return;
    card.call('homeassistant', on.length ? 'turn_off' : 'turn_on', { entity_id: ids });
    card.toast(`${r.name} lights ${on.length ? 'off' : 'on'}`);
  }

  /** Dims a room: the lights that are on, or all of them when none are. Shows the new level for a moment until HA catches up. */
  dimRoom(ri, p) {
    const card = this.card;
    const r = card.config.rooms[ri];
    if (!r) return;
    const fx = (r.fixtures || []).filter((f) => !card.fixtureState(f).na);
    const on = fx.filter((f) => card.fixtureState(f).on);
    const ids = [];
    (on.length ? on : fx).forEach((f) =>
      card.lightTarget(f).forEach((i) => {
        if (i.indexOf('light.') === 0) ids.push(i);
      }),
    );
    if (!ids.length) return;
    card.call('light', 'turn_on', { entity_id: ids, brightness_pct: p });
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
