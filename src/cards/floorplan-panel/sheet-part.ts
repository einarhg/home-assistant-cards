// Selected room controls replace the rail on wide screens and slide up on phones.

import { ThermostatTargets } from '../../devices/climate/thermostat.ts';
import { canLock, openMoreInfo, stateOf } from '../../core/ha.ts';
import { dragBrightness } from '../../devices/light/brightness.ts';
import { sheetBodyHtml, sheetHeadHtml } from './sheet.ts';
import { devicesOf } from '../../home/home.ts';
import type { HomeMap } from './card.ts';

export class SheetPart {
  card: HomeMap;
  dragging: boolean;
  targets: ThermostatTargets;
  releaseTimer: ReturnType<typeof setTimeout> | undefined;
  /** The HTML last put in the head and the body. */
  private last = new WeakMap<HTMLElement, string>();
  private previousRoom: string | undefined;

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
    const { room } = card;
    const changed = this.previousRoom !== room?.id;
    this.previousRoom = room?.id;
    sheet.classList.toggle('open', !!room);
    sheet.inert = !room;
    if (!room) {
      const old = sr.getElementById('sh-body');
      if (old) { this.last.delete(old); old.replaceChildren(); }
      return;
    }
    const index = card.floor.rooms.indexOf(room);
    const heading = sr.getElementById('sh-head');
    if (heading) this.put(heading, sheetHeadHtml(card.model, room, index, card.side.roomLights(index)));
    const body = sheetBodyHtml(card.model, room, index, {
      target: room.climate ? this.targets.get(room.climate) : null,
      at: (vacuum) => card.roomOf(vacuum)?.id,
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
    const { room } = card;
    const { e: entity = '', id: zone } = el.dataset;
    const vacuum = devicesOf(card.home, 'vacuum').find(({ id }) => id === el.dataset.robot);
    if (act === 'cleanroom' && vacuum && zone && room) {
      void card.report(card.vacuumControl.run(vacuum, { do: 'rooms', zones: [zone] }), `Vacuum heading to ${room.name.toLowerCase()}`);
      return;
    }
    if (act === 'vacreturn' && vacuum) {
      void card.report(card.vacuumControl.run(vacuum, { do: 'home' }), 'Vacuum going home');
      return;
    }
    if (act === 'roompower' && room) {
      card.side.toggleRoom(room);
      return;
    }
    if (act === 'tg') {
      const x = card.model.lampByKey(el.getAttribute('data-k'));
      if (x) card.toggleLamp(x.lamp);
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
    else if (act === 'lock' && canLock(stateOf(card.hass, entity))) {
      card.call('lock', 'lock', { entity_id: entity });
    } else if (act === 'svc') {
      const [domain, service] = el.getAttribute('data-s')?.split('.') ?? [];
      if (domain && service) card.call(domain, service, { entity_id: el.getAttribute('data-e') });
    } else if (act === 'more' && el.dataset.e) openMoreInfo(card, el.dataset.e);
  }

  /** Press or drag along a light's level bar; sets the light when let go (under 2 % = off). */
  dragBar(ev: PointerEvent, bar: HTMLElement) {
    const card = this.card;
    const x = card.model.lampByKey(bar.getAttribute('data-bar'));
    if (!x) return;
    clearTimeout(this.releaseTimer);
    this.dragging = true;
    dragBrightness(bar, ev, card, card.model.lampTarget(x.lamp), {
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
