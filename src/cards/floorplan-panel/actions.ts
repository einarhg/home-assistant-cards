// The map has a single tap router. A hold/drag consumes its own click first.
// The closest control wins (e.g. a lamp inside a room row).

import { navigate, openMoreInfo } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { isWaiting, markEmptied } from '../../devices/appliance/index.ts';
import { coverName, coverPosition } from '../../devices/cover.ts';
import { runAction } from '../../features/actions/actions.ts';
import { controlFilm } from '../../features/films/player.ts';
import { toggleLamp } from '../../features/lights/controls.ts';
import { actionsOn, devicesOf } from '../../home/home.ts';
import type { Tab } from '../../home/settings.ts';
import { SETTINGS_PAGE } from '../../home/store.ts';
import { bindHold } from '../../ui/hold.ts';
import { openMenu } from '../../ui/menu.ts';
import type { HomeMap } from './card.ts';
import { nameEdge, slidePanel } from './page.ts';

type Control = HTMLElement | SVGElement;

export function wireActions(card: HomeMap) {
  const root = card.shadowRoot;
  const appliance = (id?: string) => devicesOf(card.home, 'appliance').find((a) => a.id === id);
  const vacuum = (id?: string) => devicesOf(card.home, 'vacuum').find((v) => v.id === id);
  card.music.wire();
  card.sheet.lights.bind();
  card.lights.controls.bind();
  root.addEventListener('keydown', ev => {
    if (ev instanceof KeyboardEvent && ev.key === 'Escape' && card.popup.panel) {
      ev.stopPropagation();
      card.popup.close();
    }
  });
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
    else if (card.model.isLaundry(room)) card.clean.showAppliance(card.model.appliances(room)[0]!);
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
  };
  const actions: Record<string, (el: Control, value: string) => unknown> = {
    overlay: (_el, name) => overlays[name]?.(),
    tab: (_el, tab) => card.tabs.open(tab as Tab),
    cl: (el, value) => card.clean.action(el, value),
    media: (_el, what) => (what === 'film' ? card.media.toggleFilm() : card.media.close()),
    recent: (el, index) => { if (el instanceof HTMLElement) card.media.play(Number(index), el); },
    preset: (_el, preset) => card.media.preset(preset),
    shortcut: (_el, tab) => card.tabs.open(tab as Tab),
    climate: (el, what) => card.climate.action(what, el.dataset.v),
    act(el) {
      switch (el.dataset.act) {
        case 'spk':
          return card.call('media_player', 'media_play_pause', { entity_id: el.dataset.e });
        case 'wclose':
          return card.popup.close();
        case 'close':
          return card.showRoom(undefined);
        default:
          return card.sheet.action(el);
      }
    },
    alert: () => card.header.openWarnings(),
    menu: () => openMenu(card),
    warningroom: (_el, id) => card.showRoom(id),
    settings: () => navigate(`/${SETTINGS_PAGE}`),
    dock(_el, id) {
      if (!card.clean.open && card.tabs.has('chores')) return card.tabs.open('chores');
      const robot = vacuum(id);
      if (robot) openMoreInfo(card, robot.entity);
    },
    more: (_el, id) => openMoreInfo(card, id),
    floor: (_el, id) => card.showFloor(id),
    action(_el, key) {
      const action = actionsOn(card.home, 'map').find((a) => a.key === key);
      if (action) runAction(card, action, card.confirm);
      card.redraw();
    },
    vac(el, value) {
      const robot = vacuum(el.dataset.robot);
      if (!robot) return;
      // What it does then it says itself: Home Assistant only passes the command on.
      if (value === 'home') void card.report(card.vacuumControl.run(robot, { do: 'home' }), say('The vacuum was asked to go home'));
      else void card.report(card.vacuumControl.everywhere(robot, card.confirm), say('The vacuum was asked to clean everywhere'));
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
      void card.report(card.call('cover', open ? 'close_cover' : 'open_cover', { entity_id: cover.entity }), says);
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
  root.addEventListener('scroll', () => nameEdge(root), { capture: true, passive: true });
  root.addEventListener('click', (ev) => {
    if (!(ev.target instanceof Element)) return;
    if (ev.target.id === 'wpop') return card.popup.close();
    if (ev.target.matches('.overlay,.tiles')) return card.overlay.close();
    // Its edge, where the panel slides over the plan
    if (ev.target.closest('.grip') || (ev.target.id === 'rail' && card.matches('.isport,.stacked'))) return slidePanel(root);
    const summary = ev.target.closest('#sheet summary');
    if (summary) return card.sheet.unfold(summary);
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
