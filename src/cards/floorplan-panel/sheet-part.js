// The room sheet: slides in from the right (landscape) or up from the bottom (portrait) for the open room,
// and its buttons: thermostat, light toggles and brightness bars, scenes, vacuum and other buttons.

import { ThermostatTargets } from '../../shared/dial.ts';
import { openMoreInfo } from '../../shared/ha.ts';
import { dragBrightness } from '../../shared/level-bar.ts';
import { u } from '../../shared/styles.ts';
import { sheetBodyHtml, sheetHeadHtml } from './sheet.js';

export class SheetPart {
  constructor(card) {
    this.card = card;
    this.dragging = false; // a brightness bar is being dragged: the card doesn't redraw
    this.targets = new ThermostatTargets(card);
  }

  draw() {
    if (this.dragging) return;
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
    const washer = card.model.washerText();
    sr.getElementById('sh-head').innerHTML = sheetHeadHtml(room, { temp: card.model.roomTemp(room), washer, occupied: card.model.occupied(room) });
    const body = sheetBodyHtml(card.hass, card.config, room, card.room, {
      fixtureState: (f) => card.model.fixtureState(f),
      heating: card.model.heating(room),
      target: room.climate ? this.targets.get(room.climate) : null,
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
    const c = card.config;
    const room = card.room != null ? c.rooms[card.room] : null;
    if (act === 'cleanroom') {
      const id = el.getAttribute('data-id');
      const name = el.getAttribute('data-n');
      card.report(card.vacuumControl.run('go', { room: id }), `Vacuum heading to ${name.toLowerCase()}`);
      return;
    }
    if (act === 'vacreturn') {
      card.report(card.vacuumControl.run('home'), 'Vacuum going home');
      return;
    }
    if (act === 'close') {
      card.showRoom(null);
      return;
    }
    if (act === 'tg') {
      const x = card.model.fixtureByKey(el.getAttribute('data-k'));
      if (x) card.toggleFixture(x.f);
      return;
    }
    if (act === 'scene') {
      card.report(card.call('scene', 'turn_on', { entity_id: el.getAttribute('data-e') }), el.textContent.trim());
      return;
    }
    if (act === 'temp' && room && room.climate) {
      this.targets.step(room.climate, Number(el.dataset.d));
      return;
    }
    if (act === 'mode' && room && room.climate) card.call('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: el.getAttribute('data-m') });
    else if (act === 'svc') {
      const [domain, service] = el.getAttribute('data-s').split('.');
      card.call(domain, service, { entity_id: el.getAttribute('data-e') });
    } else if (act === 'more') openMoreInfo(card, el.getAttribute('data-e'));
  }

  /** Press or drag along a light's level bar; sets the light when let go (under 2 % = off). */
  dragBar(ev, bar) {
    const card = this.card;
    const x = card.model.fixtureByKey(bar.getAttribute('data-bar'));
    if (!x) return;
    clearTimeout(this.releaseTimer);
    this.dragging = true;
    dragBrightness(bar, ev, card, card.model.lightTarget(x.f), {
      finish: (pct) => {
        this.releaseTimer = setTimeout(() => {
          this.dragging = false;
          card.refresh();
        }, pct == null ? 0 : 700);
      },
    });
  }
}
