// The room sheet: slides in from the right (landscape) or up from the bottom (portrait) for the open room,
// and its buttons: thermostat, light toggles and brightness bars, scenes, vacuum and other buttons.

import { ThermostatTargets } from '../../shared/dial.ts';
import { lockAction, openMoreInfo, stateOf } from '../../shared/ha.ts';
import { dragBrightness } from '../../shared/level-bar.ts';
import { u } from '../../shared/styles.ts';
import { sheetBodyHtml, sheetHeadHtml } from './sheet.ts';
import type { HomeMap } from './card.ts';

export class SheetPart {
  card: HomeMap;
  dragging: boolean;
  targets: ThermostatTargets;
  releaseTimer: ReturnType<typeof setTimeout> | undefined;
  lastBody = new WeakMap<HTMLElement, string>();
  visibleBoxes = new WeakMap<HTMLElement, ReturnType<HomeMap['visibleBox']>>();

  constructor(card: HomeMap) {
    this.card = card;
    this.dragging = false; // a brightness bar is being dragged: the card doesn't redraw
    this.targets = new ThermostatTargets(card);
  }

  draw() {
    if (this.dragging) return;
    const card = this.card;
    const sr = card.shadowRoot;
    const sheet = sr.getElementById('sheet');
    if (!sheet) return;
    const side = !card.portrait;
    const index = card.room;
    const open = index != null;
    sheet.classList.toggle('open', open);
    if (side) Object.assign(sheet.style, { top: u(14.8), bottom: u(2.2), right: u(2.2), left: 'auto', width: u(50), height: 'auto', transform: open ? 'none' : 'translateX(110%)' });
    else Object.assign(sheet.style, { left: u(2.2), right: u(2.2), bottom: u(2.2), top: 'auto', width: 'auto', height: '58%', transform: open ? 'none' : 'translateY(110%)' });
    if (side && card.classList.contains('compact')) {
      Object.assign(sheet.style, {position:'fixed', top:'calc(var(--header-height,0px) + 8px)', bottom:'8px'});
    } else sheet.style.position = '';
    if (!side && open) {
      // phone: the lower part of what is on screen
      const box = this.visibleBoxes.get(sheet) ?? card.visibleBox();
      this.visibleBoxes.set(sheet, box);
      Object.assign(sheet.style, { top: Math.round(box.top + 0.4 * box.h) + 'px', bottom: 'auto', height: Math.round(0.6 * box.h - 10) + 'px' });
    } else this.visibleBoxes.delete(sheet);
    sheet.inert = !open;
    if (index == null) {
      const old = sr.getElementById('sh-body');
      if (old) { this.lastBody.delete(old); old.replaceChildren(); }
      return;
    }
    const room = card.config.rooms[index];
    if (!room) return;
    const washer = card.model.washerText();
    const heading = sr.getElementById('sh-head');
    if (heading) heading.innerHTML = sheetHeadHtml(room, { temp: card.model.roomTemp(room), washer, occupied: card.model.occupancy(room) === 'occupied' });
    const body = sheetBodyHtml(card.hass, card.config, room, index, {
      fixtureState: (f) => card.model.fixtureState(f),
      heating: card.model.heating(room),
      target: room.climate ? this.targets.get(room.climate) : null,
      vacuumPoint: card.robot.point,
      washer,
    });
    const bodyEl = sr.getElementById('sh-body');
    if (!bodyEl) return;
    const scroll = bodyEl.scrollTop;
    if (this.lastBody.get(bodyEl) === body) return;
    this.lastBody.set(bodyEl, body);
    bodyEl.innerHTML = body;
    bodyEl.scrollTop = scroll;
  }

  /** A data-act button in the sheet. */
  action(el: HTMLElement | SVGElement) {
    const card = this.card;
    const act = el.getAttribute('data-act');
    const c = card.config;
    const room = card.room != null ? c.rooms[card.room] : null;
    if (act === 'cleanroom') {
      const id = el.getAttribute('data-id');
      const name = el.getAttribute('data-n');
      if (id && name) card.report(card.vacuumControl.run('go', { room: id }), `Vacuum heading to ${name.toLowerCase()}`);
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
      card.report(card.call('scene', 'turn_on', { entity_id: el.getAttribute('data-e') }), el.textContent?.trim() ?? '');
      return;
    }
    if (act === 'temp' && room && room.climate) {
      this.targets.step(room.climate, Number(el.dataset.d));
      return;
    }
    if (act === 'mode' && room && room.climate) card.call('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: el.getAttribute('data-m') });
    else if (act === 'lock' && c.lock && el.dataset.e === c.lock && lockAction(stateOf(card.hass, c.lock)) === 'lock') {
      card.call('lock', 'lock', { entity_id: c.lock });
    } else if (act === 'svc') {
      const [domain, service] = el.getAttribute('data-s')?.split('.') ?? [];
      if (domain && service) card.call(domain, service, { entity_id: el.getAttribute('data-e') });
    } else if (act === 'more' && el.dataset.e) openMoreInfo(card, el.dataset.e);
  }

  /** Press or drag along a light's level bar; sets the light when let go (under 2 % = off). */
  dragBar(ev: PointerEvent, bar: HTMLElement) {
    const card = this.card;
    const x = card.model.fixtureByKey(bar.getAttribute('data-bar'));
    if (!x) return;
    clearTimeout(this.releaseTimer);
    this.dragging = true;
    dragBrightness(bar, ev, card, card.model.lightTarget(x.f), {
      finish: (pct) => {
        const body = card.shadowRoot.getElementById('sh-body');
        if (body) this.lastBody.delete(body);
        this.releaseTimer = setTimeout(() => {
          this.dragging = false;
          card.refresh();
        }, pct == null ? 0 : 700);
      },
    });
  }
}
