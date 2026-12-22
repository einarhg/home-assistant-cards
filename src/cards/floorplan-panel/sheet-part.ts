// Selected room controls replace the rail on wide screens and slide up on phones.

import { ThermostatTargets } from '../../shared/dial.ts';
import { lockAction, openMoreInfo, stateOf } from '../../shared/ha.ts';
import { dragBrightness } from '../../shared/level-bar.ts';
import { sheetBodyHtml, sheetHeadHtml } from './sheet.ts';
import type { HomeMap } from './card.ts';

export class SheetPart {
  card: HomeMap;
  dragging: boolean;
  targets: ThermostatTargets;
  releaseTimer: ReturnType<typeof setTimeout> | undefined;
  /** The HTML last put in the head and the body. */
  private last = new WeakMap<HTMLElement, string>();
  private previousRoom: number | null = null;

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
    const index = card.room;
    const changed = this.previousRoom !== index;
    this.previousRoom = index;
    sheet.classList.toggle('open', index != null);
    sheet.inert = index == null;
    if (index == null) {
      const old = sr.getElementById('sh-body');
      if (old) { this.last.delete(old); old.replaceChildren(); }
      return;
    }
    const room = card.config.rooms[index];
    if (!room) return;
    const washer = card.model.washerText();
    const heading = sr.getElementById('sh-head');
    if (heading) this.put(heading, sheetHeadHtml(room, index, { lights: card.side.roomLights(index), temp: card.model.roomTemp(room), washer, occupied: card.model.occupancy(room) === 'occupied' }));
    const body = sheetBodyHtml(card.hass, card.config, room, index, {
      fixtureState: (f) => card.model.fixtureState(f),
      heating: card.model.heating(room),
      target: room.climate ? this.targets.get(room.climate) : null,
      vacuumPoint: card.robot.point,
      washer,
    });
    const bodyEl = sr.getElementById('sh-body');
    if (!bodyEl) return;
    const scroll = changed ? 0 : bodyEl.scrollTop;
    const expanded = !changed && bodyEl.querySelector('details')?.open;
    if (!this.put(bodyEl, body)) return;
    const more = bodyEl.querySelector('details');
    if (more && expanded) more.open = true;
    bodyEl.scrollTop = scroll;
  }

  /** Redraws `el` only when its HTML changed, so a button isn't replaced under a finger. Whether it was. */
  private put(el: HTMLElement, html: string) {
    if (this.last.get(el) === html) return false;
    this.last.set(el, html);
    el.innerHTML = html;
    return true;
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
    if (act === 'roompower' && card.room != null) {
      card.side.toggleRoom(card.room);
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
        if (body) this.last.delete(body);
        this.releaseTimer = setTimeout(() => {
          this.dragging = false;
          card.refresh();
        }, pct == null ? 0 : 700);
      },
    });
  }
}
