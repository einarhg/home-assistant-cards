// The room sheet: slides in from the right (landscape) or up from the bottom (portrait) for the open room,
// and its buttons: thermostat, light toggles and brightness bars, scenes, vacuum and other buttons.

import { attrOf, openMoreInfo } from '../../shared/ha.js';
import { clamp, oneDecimal } from '../../shared/num.js';
import { u } from '../../shared/styles.js';
import { sheetBodyHtml, sheetHeadHtml } from './sheet.js';

export class SheetPart {
  constructor(card) {
    this.card = card;
    this.dragging = false; // a brightness bar is being dragged: the card doesn't redraw
    this.targets = {}; // thermostat targets set here that HA hasn't reported back yet
    this.targetTimer = null;
  }

  draw() {
    const card = this.card;
    const sr = card.shadowRoot;
    const sheet = sr.getElementById('sheet');
    const side = !card.portrait;
    const open = card.room != null;
    sheet.classList.toggle('open', open);
    if (side) Object.assign(sheet.style, { top: u(14.8), bottom: u(2.2), right: u(2.2), left: 'auto', width: u(50), height: 'auto', transform: open ? 'none' : 'translateX(110%)' });
    else Object.assign(sheet.style, { left: u(2.2), right: u(2.2), bottom: u(2.2), top: 'auto', width: 'auto', height: '58%', transform: open ? 'none' : 'translateY(110%)' });
    if (!side && open) {
      // phone: the lower part of what is on screen
      if (!sheet._vb) sheet._vb = card.visibleBox();
      Object.assign(sheet.style, { top: Math.round(sheet._vb.top + 0.4 * sheet._vb.h) + 'px', bottom: 'auto', height: Math.round(0.6 * sheet._vb.h - 10) + 'px' });
    } else sheet._vb = null;
    const room = open ? card.config.rooms[card.room] : null;
    if (!room) return;
    const washer = card.washerText();
    sr.getElementById('sh-head').innerHTML = sheetHeadHtml(room, { temp: card.roomTemp(room), washer, occupied: card.occupied(room) });
    const body = sheetBodyHtml(card.hass, card.config, room, card.room, {
      fixtureState: (f) => card.fixtureState(f),
      heating: card.heating(room),
      target: room.climate ? this.targets[room.climate] : null,
      vacuumPoint: card.robot.point,
      washer,
    });
    const bodyEl = sr.getElementById('sh-body');
    const scroll = bodyEl.scrollTop;
    bodyEl.innerHTML = body;
    bodyEl.scrollTop = scroll;
  }

  /** A data-act button in the sheet. */
  action(el) {
    const card = this.card;
    const act = el.getAttribute('data-act');
    const h = card.hass;
    const c = card.config;
    const room = card.room != null ? c.rooms[card.room] : null;
    if (act === 'cleanroom') {
      const id = el.getAttribute('data-id');
      const name = el.getAttribute('data-n');
      card.call('xiaomi_miot', 'call_action', { entity_id: c.vacuum, siid: 2, aiid: 16, params: [String(id)] });
      card.toast(`Vacuum heading to ${name.toLowerCase()}`);
      card.refresh();
      return;
    }
    if (act === 'vacreturn') {
      card.call('vacuum', 'return_to_base', { entity_id: c.vacuum });
      card.toast('Vacuum going home');
      card.refresh();
      return;
    }
    if (act === 'close') {
      card.showRoom(null);
      return;
    }
    if (act === 'tg') {
      const x = card.fixtureByKey(el.getAttribute('data-k'));
      if (x) card.toggleFixture(x.f);
      return;
    }
    if (act === 'scene') {
      card.call('scene', 'turn_on', { entity_id: el.getAttribute('data-e') });
      card.toast(el.textContent.trim());
      return;
    }
    if (act === 'temp' && room && room.climate) {
      // one step up or down; sent to HA once the taps stop
      const step = parseFloat(attrOf(h, room.climate, 'target_temp_step')) || 0.5;
      const current = this.targets[room.climate] != null ? this.targets[room.climate] : parseFloat(attrOf(h, room.climate, 'temperature'));
      if (!Number.isFinite(current)) return;
      const min = parseFloat(attrOf(h, room.climate, 'min_temp')) || 5;
      const max = parseFloat(attrOf(h, room.climate, 'max_temp')) || 30;
      const target = clamp(Math.round((current + step * +el.getAttribute('data-d')) / step) * step, min, max);
      this.targets[room.climate] = target;
      const val = card.shadowRoot.getElementById('tgt-v');
      if (val) val.textContent = `${oneDecimal(target)}°`;
      clearTimeout(this.targetTimer);
      const id = room.climate;
      this.targetTimer = setTimeout(() => {
        card.call('climate', 'set_temperature', { entity_id: id, temperature: target }).then(() =>
          setTimeout(() => {
            delete this.targets[id];
          }, 4e3),
        );
      }, 900);
      return;
    }
    if (act === 'mode' && room && room.climate) card.call('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: el.getAttribute('data-m') });
    else if (act === 'svc') {
      const [domain, service] = el.getAttribute('data-s').split('.');
      card.call(domain, service, { entity_id: el.getAttribute('data-e') });
    } else if (act === 'more') openMoreInfo(card, el.getAttribute('data-e'));
  }

  /** Drag on a brightness bar; sets the light when let go (under 2 % = off). */
  dragBar(ev, bar) {
    const card = this.card;
    const x = card.fixtureByKey(bar.getAttribute('data-bar'));
    if (!x) return;
    ev.preventDefault();
    this.dragging = true;
    bar.classList.add('drag');
    bar.classList.remove('off');
    try {
      bar.setPointerCapture(ev.pointerId);
    } catch (e) {
      /* the pointer is gone already */
    }
    const box = bar.getBoundingClientRect();
    let pct = 0;
    const label = card.shadowRoot.getElementById(`pc${x.key}`);
    const show = (e) => {
      pct = Math.round(100 * clamp((e.clientX - box.left) / box.width, 0, 1));
      bar.style.setProperty('--p', `${pct}%`);
      if (label) label.textContent = pct ? `${pct}%` : 'Off';
    };
    show(ev);
    const move = (e) => show(e);
    const end = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', end);
      bar.removeEventListener('pointercancel', end);
      bar.classList.remove('drag');
      const target = card.lightTarget(x.f);
      const done = pct < 2 ? card.call('light', 'turn_off', { entity_id: target }) : card.call('light', 'turn_on', { entity_id: target, brightness_pct: pct });
      Promise.resolve(done).then(() =>
        setTimeout(() => {
          this.dragging = false;
          card.refresh();
        }, 700),
      );
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }
}
