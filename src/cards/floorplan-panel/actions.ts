// The map has a single tap router. A hold/drag consumes its own click first.
// The closest control wins (e.g. a lamp inside a room row).

import { openMoreInfo } from '../../core/ha.ts';
import { isWaiting } from '../../devices/appliance/index.ts';
import { coverPosition } from '../../devices/cover.ts';
import { runAction } from '../../features/actions/actions.ts';
import { controlFilm } from '../../features/films/player.ts';
import { devicesOf } from '../../home/home.ts';
import { bindHold } from '../../ui/hold.ts';
import type { HomeMap } from './card.ts';
import { LAYERS } from './layers.ts';
import type { Tab } from './tabs-part.ts';

type Control = HTMLElement | SVGElement;

export function wireActions(card: HomeMap) {
  const root = card.shadowRoot;
  const appliance = (id?: string) => devicesOf(card.home, 'appliance').find((a) => a.id === id);
  const vacuum = (id?: string) => devicesOf(card.home, 'vacuum').find((v) => v.id === id);
  card.music.wire();
  root.addEventListener('keydown', ev => {
    if (ev instanceof KeyboardEvent && ev.key === 'Escape' && card.popup.panel) {
      ev.stopPropagation();
      card.popup.close();
    }
  });
  bindHold(root, '[data-wash]', (el) => {
    const machine = appliance(el.dataset.wash);
    if (machine && isWaiting(card.hass, machine)) {
      void card.report(card.call('input_boolean', 'turn_off', { entity_id: machine.waiting }), 'Marked as emptied');
    } else card.toast('Nothing waiting inside');
  });
  bindHold(root, '[data-fx]', (el) => {
    const item = card.model.lampByKey(el.dataset.fx);
    const id = item && card.model.lampTarget(item.lamp)[0];
    if (id) openMoreInfo(card, id);
  });
  root.addEventListener('pointerdown', (ev) => {
    if (!(ev instanceof PointerEvent) || !(ev.target instanceof Element)) return;
    const bar = ev.target.closest('[data-bar]');
    if (bar instanceof HTMLElement && !ev.target.closest('[data-k]')) card.sheet.dragBar(ev, bar);
  });

  const actions: Record<string, (el: Control, value: string) => unknown> = {
    tab: (_el, tab) => card.tabs.open(tab as Tab),
    cl: (el, value) => card.clean.action(el, value),
    shortcut(el, key) {
      // the Movie night room's name on the map; in Chores it picks the room like the others
      if (card.clean.open && el.id.startsWith('rc')) return card.clean.toggle(Number(el.id.slice(2)));
      if (key === 'movie' || key === 'climate') card.popup.open(key);
    },
    view(_el, id) {
      root.getElementById('layers')?.hidePopover();
      const layer = LAYERS.find((item) => item.id === id);
      if (!layer || layer.id === card.map.layer) return;
      card.map.layer = layer.id;
      card.refresh();
    },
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
    warningroom: (_el, id) => card.showRoom(id),
    dock(_el, id) {
      if (!card.clean.open) return card.tabs.open('chores');
      const robot = vacuum(id);
      if (robot) openMoreInfo(card, robot.entity);
    },
    more: (_el, id) => openMoreInfo(card, id),
    floor: (_el, id) => card.showFloor(id),
    action(_el, run) {
      const action = card.home.actions.find((a) => a.run === run);
      if (action) runAction(card, action, card.confirm);
      card.refresh();
    },
    vac(el, value) {
      const robot = vacuum(el.dataset.robot);
      const home = value === 'home';
      if (robot) void card.report(card.vacuumControl.run(robot, { do: home ? 'home' : 'start' }), home ? 'Vacuum going home' : 'Vacuum cleaning everywhere');
    },
    fx(_el, key) {
      const item = card.model.lampByKey(key);
      if (item) card.toggleLamp(item.lamp);
    },
    cover(_el, id) {
      const cover = devicesOf(card.home, 'cover').find((c) => c.id === id);
      if (!cover) return;
      const open = coverPosition(card.hass, cover.entity) > 50;
      void card.report(card.call('cover', open ? 'close_cover' : 'open_cover', { entity_id: cover.entity }), open ? 'Closing curtain' : 'Opening curtain');
    },
    room(_el, index) {
      const room = card.floor.rooms[Number(index)];
      if (!room) return;
      if (card.model.isLaundry(room)) card.popup.open(card.model.appliances(room));
      else if (card.clean.open) card.clean.toggle(Number(index));
      else card.showRoom(card.room === room ? undefined : room.id);
    },
    wash(_el, id) {
      const machine = appliance(id);
      if (machine) card.popup.open([machine]);
    },
    film(_el, action) {
      const id = card.side.film;
      if (id) void controlFilm(card, id, action, () => card.side.tick());
    },
    mu: (el) => card.music.action(el),
    roff: (_el, ri) => card.side.roomOff(Number(ri)),
  };
  const keys = Object.keys(actions);
  const selector = keys.map((key) => `[data-${key}]`).join(',');
  root.addEventListener('click', (ev) => {
    if (!(ev.target instanceof Element)) return;
    if (ev.target.id === 'mpop') return card.music.open(false);
    if (ev.target.id === 'wpop') return card.popup.close();
    const el = ev.target.closest(selector);
    if (!el && card.room && ev.target.closest('#stage') && !ev.target.closest('.layer-toggle,.layers')) {
      card.showRoom(undefined);
      return;
    }
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
    ev.stopPropagation();
    const key = keys.find((k) => el.hasAttribute('data-' + k));
    if (key) actions[key]?.(el, el.dataset[key] ?? '');
  });
}
