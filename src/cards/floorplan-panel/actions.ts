// The map has a single tap router. A hold/drag consumes its own click first.
// The closest control wins (e.g. a lamp inside a room row).

import { openMoreInfo } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { isWaiting, markEmptied } from '../../devices/appliance/index.ts';
import { coverCall, coverName, coverPosition } from '../../devices/cover.ts';
import { runAction } from '../../features/actions/actions.ts';
import { cameraView } from '../../features/camera/view.ts';
import { controlFilm } from '../../features/films/player.ts';
import { toggleLamp } from '../../features/lights/controls.ts';
import { actionsOn, devicesOf } from '../../home/home.ts';
import type { Tab } from '../../home/settings.ts';
import { bindHold } from '../../ui/hold.ts';
import { openMenu } from '../../ui/menu.ts';
import { deviceAsks, lessMotion } from '../../ui/still.ts';
import type { HomeMap } from './card.ts';
import { backToMap } from './overlay-part.ts';
import { nameEdge, slidePanel } from './page.ts';

type Control = HTMLElement | SVGElement;

export function wireActions(card: HomeMap) {
  const root = card.shadowRoot;
  const appliance = (id?: string) => devicesOf(card.home, 'appliance').find((a) => a.id === id);
  const vacuum = (id?: string) => devicesOf(card.home, 'vacuum').find((v) => v.id === id);
  card.music.wire();
  card.sheet.lights.bind();
  card.sheet.devices.bind(root);
  card.lights.controls.bind();
  bindHold(root, '[data-wash]', (el) => {
    const machine = appliance(el.dataset.wash);
    if (machine && isWaiting(card.hass, machine)) {
      void card.report(card.call(...markEmptied(machine)), say('Marked as emptied'));
    } else card.toast(say('Nothing waiting inside'));
  });
  bindHold(root, '[data-fx]', (el) => {
    const item = card.model.lampByKey(el.dataset.fx);
    if (item) card.sheet.lights.adjust(() => item.lamp);
  });

  const tapRoom = (index: number) => {
    const room = card.floor.rooms[index];
    if (!room) return;
    if (card.lights.open) card.lights.pick(room.id);
    else if (card.climate.open) card.climate.pick(index);
    else if (card.tabs.has('chores') && card.model.isLaundry(room)) card.clean.showAppliance(card.model.appliances(room)[0]!);
    else if (card.clean.open) card.clean.toggle(index);
    else card.showRoom(card.room === room ? undefined : room.id);
  };
  bindHold(root, '[data-room]', (el) => tapRoom(Number(el.dataset.room)), {
    drag: (el, ev, x) => { if (card.lights.open) card.lights.drag(Number(el.dataset.room), ev, x); },
  });

  const overlays: Record<string, () => unknown> = {
    close: () => card.overlay.close(),
    lights: () => card.overlay.toggle(card.lights.overlay),
    climate: () => card.overlay.toggle(card.climate.overlay),
    devices: () => card.overlay.toggle(card.deviceTab.overlay),
  };
  const actions: Record<string, (el: Control, value: string) => unknown> = {
    overlay: (_el, name) => overlays[name]?.(),
    tab: (_el, tab) => card.tabs.open(tab as Tab),
    moretabs: (el) => card.tabs.openMore(el),
    cl: (el, value) => card.clean.action(el, value),
    media: (_el, what) => (what === 'film' ? card.media.toggleFilm() : card.media.close()),
    recent: (el, index) => { if (el instanceof HTMLElement) card.media.play(Number(index), el); },
    preset: (_el, preset) => card.media.preset(preset),
    shortcut: (_el, tab) => card.tabs.open(tab as Tab),
    climate: (el, what) => card.climate.action(what, el.dataset.v),
    act(el) {
      switch (el.dataset.act) {
        case 'wclose':
          return card.popup.close();
        case 'close':
          return card.showRoom(undefined);
        default:
          return card.sheet.action(el);
      }
    },
    alert: () => card.status.open(),
    status: (_el, what) => {
      if (what === 'settings') return card.status.openSettings();
      if (what === 'photos') {
        card.rest.toggle();
        return card.status.draw();
      }
      if (what === 'motion') {
        if (!deviceAsks()) lessMotion.toggle();
        return card.redraw();
      }
      card.status.close();
      if (what === 'devices') card.overlay.open(card.deviceTab.overlay);
    },
    menu: () => openMenu(card),
    warningroom: (_el, id) => {
      card.showRoom(id);
      const heater = devicesOf(card.home, 'heater').find((h) => h.room?.id === id && h.manual_reset);
      if (heater) card.sheet.meters.open(heater);
    },
    camera: (_el, id) => {
      const camera = devicesOf(card.home, 'camera').find(device => device.id === id);
      if (!camera) return;
      root.getElementById('root')?.scrollTo({ top: 0 });
      const view = cameraView(camera, () => card.hass, () => card.overlay.draw());
      card.overlay.open({
        name: 'over-camera', title: () => camera.name, html: () => view.html(backToMap()), closed: view.close,
      });
    },
    heater: (_el, id) => {
      const heater = devicesOf(card.home, 'heater').find((h) => h.id === id && h.manual_reset);
      if (heater?.room) {
        card.showRoom(heater.room.id);
        card.sheet.meters.open(heater);
      } else if (heater?.power) openMoreInfo(card, heater.power);
    },
    periodheat: (el, value) => card.sheet.meters.period(el.dataset.id!, Number(value)),
    dock(_el, id) {
      if (!card.clean.open && card.tabs.has('chores')) return card.clean.openRobot(id);
      const robot = vacuum(id);
      if (robot) openMoreInfo(card, robot.entity);
    },
    more: (_el, id) => openMoreInfo(card, id),
    request: (_el, tab) => card.deviceTab.copyRequest(tab),
    floor: (_el, id) => card.showFloor(id),
    collection(_el, id) {
      const action = card.home.actions.find(a => a.id === id);
      if (action) runAction(card, action, card.confirm);
      card.redraw();
    },
    action(_el, key) {
      const action = actionsOn(card.home, 'map').find((a) => a.key === key);
      if (action) runAction(card, action, card.confirm);
      card.redraw();
    },
    fx(_el, key) {
      const item = card.model.lampByKey(key);
      if (item) toggleLamp(card, item.lamp);
    },
    cover(_el, id) {
      const cover = devicesOf(card.home, 'cover').find((c) => c.id === id);
      if (!cover) return;
      const position = coverPosition(card.hass, cover.entity);
      if (position === null) return card.toast(say('Offline'));
      const open = position > 50;
      const says = say(open ? '{name} closes' : '{name} opens', { name: coverName(card.hass, cover) });
      void card.report(card.call(...coverCall(open ? 'close' : 'open', cover.entity)), says);
    },
    room: (_el, index) => tapRoom(Number(index)),
    wash(_el, id) {
      const machine = appliance(id);
      if (machine) card.clean.showAppliance(machine);
    },
    film(_el, action) {
      const id = card.side.film;
      if (id) void controlFilm(card, id, action, () => card.side.tick());
    },
    mu: (el) => card.music.moveTo(el.dataset.ent),
  };
  const keys = Object.keys(actions);
  const selector = keys.map((key) => `[data-${key}]`).join(',');
  root.addEventListener('focusin', ({ target }) => {
    if (!(target instanceof Element) || !target.closest('#plan') || !card.matches('.isport,.stacked')) return;
    const rail = root.getElementById('rail')!;
    if (target.matches(':focus-visible') || target.getBoundingClientRect().bottom > rail.getBoundingClientRect().top)
      root.getElementById('root')!.scrollTo({ top: 0, behavior: 'instant' });
  });
  root.addEventListener('scroll', () => nameEdge(root), { capture: true, passive: true });
  root.addEventListener('click', (ev) => {
    if (!(ev.target instanceof Element)) return;
    if (ev.target.id === 'wpop') return card.popup.close();
    if (ev.target.matches('.overlay,.tiles')) return card.overlay.close();
    // Its edge, where the panel slides over the plan
    if (ev.target.closest('.grip') || (ev.target.id === 'rail' && card.matches('.isport,.stacked'))) return slidePanel(root);
    const summary = ev.target.closest('#sheet summary');
    if (summary) {
      card.sheet.meters.toggle(summary);
      return card.sheet.unfold(summary);
    }
    const el = ev.target.closest(selector);
    if (!el && card.room && ev.target.closest('#stage')) {
      card.showRoom(undefined);
      return;
    }
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
    ev.stopPropagation();
    const key = keys.find((k) => el.hasAttribute('data-' + k));
    if (key) actions[key]?.(el, el.dataset[key] ?? '');
  });
}
