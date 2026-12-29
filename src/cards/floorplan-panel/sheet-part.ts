// Selected room controls replace the rail on wide screens and slide up on phones, where the plan makes room for them.

import { openMoreInfo } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { say, sayList } from '../../core/say.ts';
import { coverPosition } from '../../devices/cover.ts';
import { lightRow } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { SceneList } from '../../devices/light/scenes.ts';
import { buttonsOf, callOf } from '../../devices/other/index.ts';
import { roomsBehind } from '../../devices/vacuum/index.ts';
import { lockDoor } from '../../features/device-list/actions.ts';
import { pressKey } from '../../features/device-list/rows.ts';
import { LightControls } from '../../features/lights/controls.ts';
import { HeaterMeters } from './heater-meters.ts';
import { sheetBodyHtml, sheetHeadHtml } from './sheet.ts';
import { devicesOf } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';
import { html, keyed, nothing } from '../../ui/html.ts';
import type { HomeMap } from './card.ts';

export class SheetPart {
  card: HomeMap;
  /** What the plugs of heaters report. */
  meters = new HeaterMeters(() => this.card);
  /** The open room's lamps, here and in Lights, and the panel for one lamp. */
  lights: LightControls;
  private open: LightRow | undefined;
  private scenes = new SceneList();
  private previousRoom: string | undefined;
  /** What the plan was last moved for. */
  private placed = '';

  constructor(card: HomeMap) {
    this.card = card;
    this.lights = new LightControls(card, () => card.lights.opened ?? this.open, () => card.redraw());
  }

  draw() {
    this.meters.connect(this.card.hass);
    this.lights.draw();
    if (this.lights.dragging) return;
    const { card } = this;
    const { hass, home, room, shadowRoot: sr } = card;
    const sheet = sr.getElementById('sheet');
    const body = sr.getElementById('sh-body');
    if (!sheet || !body) return;
    const { previousRoom } = this;
    const changed = previousRoom !== room?.id;
    this.previousRoom = room?.id;
    sheet.classList.toggle('open', !!room);
    // Closed with a key: that goes on from the room on the plan.
    if (!room && sheet.contains(sr.activeElement)) {
      sr.getElementById(`rc${card.floor.rooms.findIndex(({ id }) => id === previousRoom)}`)?.focus({ preventScroll: true });
    }
    sheet.inert = !room;
    // Not with :has(~.sheet.open) in the styles: Firefox doesn't notice there that the sheet opens, and shows one through the other.
    const rail = sr.getElementById('rail')!;
    rail.classList.toggle('behind', !!room);
    rail.inert = !!room;
    if (changed) this.scenes.forget();
    this.open = room && lightRow(hass, home, room);
    if (room && this.open) {
      card.fill('sh-head', sheetHeadHtml(card.model, room, this.open));
      card.fill('sh-body', html`${keyed(room.id, sheetBodyHtml(card.model, room, {
        meters: this.meters, row: this.open, scenes: this.scenes.of(hass, room), target: room.climate ? card.targets.get(room.climate) : null,
        at: (vacuum) => card.roomOf(vacuum)?.id, armed: card.confirm.armed,
      }))}`);
      if (changed) body.scrollTop = 0;
    } else card.fill('sh-body', nothing);
    this.showRoom(room, sheet);
    // The raised plan can put buttons behind the sheet or above the viewport. Keep the map tappable.
    const raised = room && card.matches('.isport,.stacked');
    const order = raised ? -1 : 0;
    for (const button of sr.querySelectorAll<HTMLElement>('#plan [tabindex], #plan button')) {
      if (button.tabIndex !== order) button.tabIndex = order;
    }
    // Not only with :focus-visible: after a click, Firefox doesn’t say that for a key either.
    if (changed && room && sr.activeElement?.matches('[data-room]')) {
      sheet.querySelector<HTMLElement>('[data-act=close]')?.focus({ preventScroll: true });
    }
  }

  /** A tap on "More" scenes or "One at a time": what opens may be below the edge of the sheet, and scrolls into view. */
  unfold(summary: Element) {
    const details = summary.parentElement;
    if (!(details instanceof HTMLDetailsElement)) return;
    details.addEventListener('toggle', () => {
      if (details.open) details.lastElementChild?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }, { once: true });
  }

  /** Where the sheet comes up from below, the plan moves so that the room stays in view above it. */
  private showRoom(room: MapRoom | undefined, sheet: HTMLElement) {
    const { card, card: { model, shadowRoot: sr } } = this;
    const root = sr.getElementById('root');
    const stage = sr.getElementById('stage');
    const plan = sr.getElementById('plan');
    const head = sr.querySelector<HTMLElement>('.head');
    if (!root || !stage || !plan || !head) return;
    const below = room && card.matches('.isport,.stacked');
    // Only for another room, sheet or screen: whoever scrolls meanwhile keeps their place.
    const placed = below ? [room.id, sheet.offsetHeight, plan.offsetHeight, root.clientHeight].join() : '';
    if (this.placed === placed) return;
    this.placed = placed;
    let lift = 0;
    if (below) {
      // The stage is the first thing in .main, which is what moves: its own offset doesn't count that.
      const top = stage.parentElement!.offsetTop + (stage.clientHeight - plan.offsetHeight) / 2 - root.scrollTop;
      const down = (at: Point) => top + (model.planPercent(...at)[1] / 100) * plan.offsetHeight;
      const edges = room.outline.map(down);
      // How far the plan must go up for the room's lower edge, and how far it can for its upper one.
      const must = Math.max(...edges) + 12 - sheet.offsetTop;
      const can = Math.min(...edges) - 8 - head.offsetHeight;
      // Of a room that is higher than the space, the part around its name shows.
      const name = down((model.portrait && room.labelPortrait) || room.label) - (head.offsetHeight + sheet.offsetTop) / 2;
      lift = must > can ? clamp(name, can, must) : clamp(0, must, can);
    }
    card.style.setProperty('--lift', `${Math.round(-lift)}px`);
  }

  /** A button of a device that is of no kind. */
  private press(id: string | undefined, pressed: string | undefined) {
    const { card } = this;
    const device = devicesOf(card.home, 'other').find((other) => other.id === id);
    const button = device && buttonsOf(card.hass, device).find((one) => one.id === pressed);
    const call = button && callOf(card.hass, device, button.id);
    if (!call) return;
    const sure = !button.confirm || card.confirm.tap(pressKey(device.id, button.id));
    card.redraw();
    if (sure) void card.report(card.call(...call), `${device.name} · ${button.name}`);
  }

  /** A data-act button in the sheet. */
  action(el: HTMLElement | SVGElement) {
    const { card } = this;
    const { room } = card;
    const { act, e: entity = '', id: zone, s: command = '' } = el.dataset;
    const vacuum = devicesOf(card.home, 'vacuum').find(({ id }) => id === el.dataset.robot);
    switch (act) {
      case 'cleanroom':
        if (!vacuum || !zone) return;
        void card.report(card.vacuumControl.run(vacuum, { do: 'rooms', zones: [zone] }), say('The vacuum was asked to clean the {rooms:lower}', {
          rooms: sayList(roomsBehind(card.hass, card.home, vacuum, new Set([zone])).map(({ name }) => name)),
        }));
        return;
      case 'vacreturn':
        if (vacuum) void card.report(card.vacuumControl.run(vacuum, { do: 'home' }), say('The vacuum was asked to go home'));
        return;
      case 'temp':
        if (room?.climate) card.targets.step(room.climate, Number(el.dataset.d));
        return;
      case 'mode':
        if (room?.climate) void card.call('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: el.dataset.m });
        return;
      case 'lock': return lockDoor(card, entity);
      case 'press': return this.press(zone, el.dataset.button);
      case 'svc': {
        const [domain, service] = command.split('.');
        const entities = entity.split(',').filter((id) => domain !== 'cover' || coverPosition(card.hass, id) !== null);
        if (!entities.length) return;
        if (domain && service) void card.call(domain, service, { entity_id: entities.length > 1 ? entities : entities[0] });
        return;
      }
      case 'more':
        if (entity) openMoreInfo(card, entity);
        return;
      default:
    }
  }
}
