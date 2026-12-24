// Selected room controls replace the rail on wide screens and slide up on phones, where the plan makes room for them.

import { openMoreInfo } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { roomLights } from '../../devices/light/lamps.ts';
import { SceneList } from '../../devices/light/scenes.ts';
import { buttonsOf, callOf } from '../../devices/other/index.ts';
import { lockDoor } from '../../features/actions/actions.ts';
import { LightControls } from '../../features/lights/controls.ts';
import { lampsIn } from '../../features/lights/model.ts';
import { roomLightsHtml } from '../../features/lights/room.ts';
import type { OpenRoom } from '../../features/lights/room.ts';
import { pressKey, sheetBodyHtml, sheetHeadHtml } from './sheet.ts';
import { devicesOf } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import type { Point } from '../../home/plan.ts';
import type { HomeMap } from './card.ts';

/** So many scenes show at once. The rest are behind their count. */
const FIRST_SCENES = 3;

export class SheetPart {
  card: HomeMap;
  /** The open room's lamps, here and in Lights, and the panel for one lamp. */
  lights: LightControls;
  private open: OpenRoom | undefined;
  private scenes = new SceneList();
  /** The HTML last put in the head and the body. */
  private last = new WeakMap<HTMLElement, string>();
  private previousRoom: string | undefined;
  /** What the plan was last moved for. */
  private placed = '';

  constructor(card: HomeMap) {
    this.card = card;
    this.lights = new LightControls(card, () => card.lights.opened ?? this.open, () => {
      this.last = new WeakMap();
      card.lights.forget();
    });
  }

  draw() {
    this.lights.draw();
    if (this.lights.dragging) return;
    const { card } = this;
    const { hass, home, room, shadowRoot: sr } = card;
    const sheet = sr.getElementById('sheet');
    const body = sr.getElementById('sh-body');
    const head = sr.getElementById('sh-head');
    if (!sheet || !body || !head) return;
    const changed = this.previousRoom !== room?.id;
    this.previousRoom = room?.id;
    sheet.classList.toggle('open', !!room);
    sheet.inert = !room;
    // Not with :has(~.sheet.open) in the styles: Firefox doesn't notice there that the sheet opens, and shows one through the other.
    sr.getElementById('rail')?.classList.toggle('behind', !!room);
    if (changed) this.scenes.forget();
    this.open = room && { row: room, lamps: lampsIn(hass ?? {}, room, home) };
    if (!room || !this.open) {
      this.last.delete(body);
      body.replaceChildren();
      this.showRoom(undefined, sheet);
      return;
    }
    this.put(head, sheetHeadHtml(card.model, room, roomLights(hass, room.lamps)));
    const html = roomLightsHtml(hass, this.open, this.scenes.of(hass, room), FIRST_SCENES) + sheetBodyHtml(card.model, room, {
      target: room.climate ? card.targets.get(room.climate) : null,
      at: (vacuum) => card.roomOf(vacuum)?.id,
      armed: card.confirm.armed,
    });
    const scroll = changed ? 0 : body.scrollTop;
    const expanded = changed ? [] : [...body.querySelectorAll('details')].map(({ open }) => open);
    if (this.put(body, html)) {
      body.querySelectorAll('details').forEach((details, i) => { details.open = !!expanded[i]; });
      body.scrollTop = scroll;
    }
    this.showRoom(room, sheet);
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

  /** Redraws `el` only when its HTML changed, so a button isn't replaced under a finger. Whether it was. */
  private put(el: HTMLElement, html: string) {
    if (this.last.get(el) === html) return false;
    this.last.set(el, html);
    el.innerHTML = html;
    return true;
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
        if (!vacuum || !zone || !room) return;
        void card.report(card.vacuumControl.run(vacuum, { do: 'rooms', zones: [zone] }), say('Vacuum heading to {room:lower}', { room: room.name }));
        return;
      case 'vacreturn':
        if (vacuum) void card.report(card.vacuumControl.run(vacuum, { do: 'home' }), say('Vacuum going home'));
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
        const entities = entity.split(',');
        if (domain && service) void card.call(domain, service, { entity_id: entities.length > 1 ? entities : entity });
        return;
      }
      case 'more':
        if (entity) openMoreInfo(card, entity);
        return;
      default:
    }
  }
}
