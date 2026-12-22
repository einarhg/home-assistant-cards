import { controlPlex } from '../../shared/plex.ts';
// The map has a single tap router. A hold/drag consumes its own click first.
// The closest control wins (e.g. a fixture inside a room row).
import { bindHold } from '../../shared/hold.ts';
import { attrOf, openMoreInfo, stateOf } from '../../shared/ha.ts';
import { LAYERS } from './layers.ts';

import type { HomeMap } from './card.ts';
import type { Tab } from './tabs-part.ts';

type Control = HTMLElement | SVGElement;

export function wireActions(card: HomeMap) {
  const root = card.shadowRoot;
  card.music.wire();
  root.addEventListener('keydown', ev => {
    if (ev instanceof KeyboardEvent && ev.key === 'Escape' && card.popup.panel) {
      ev.stopPropagation();
      card.popup.close();
    }
  });
  bindHold(root, '[data-wash]', () => {
    const id = card.config.laundry;
    if (stateOf(card.hass, id) === 'on') {
      card.report(card.call('input_boolean', 'turn_off', { entity_id: id }), 'Marked as emptied');
    } else card.toast('No laundry waiting');
  });
  bindHold(root, '[data-fx]', (el) => {
    const fixture = card.model.fixtureByKey(el.dataset.fx);
    const id = fixture && card.model.lightTarget(fixture.f)[0];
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
    source: (_el, source) => card.media.pick(source),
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
          return card.call('media_player', 'media_play_pause', { entity_id: card.config.player });
        case 'wclose':
          return card.popup.close();
        default:
          return card.sheet.action(el);
      }
    },
    alert: () => card.header.openWarnings(),
    warningroom: (_el, index) => card.showRoom(Number(index)),
    warningwash: () => card.popup.open('washer'),
    more(el, id) {
      if (el.id === 'b-vac' && !card.clean.open) card.tabs.open('chores');
      else openMoreInfo(card, id);
    },
    script(_el, id) {
      const { downstairs, labels } = card.config;
      card.report(card.call('script', 'turn_on', { entity_id: id }), id === downstairs ? labels.doorMessage : labels.night);
    },
    vac(_el, value) {
      const home = value === 'home';
      card.report(card.vacuumControl.run(home ? 'home' : 'go'), home ? 'Vacuum going home' : 'Vacuum cleaning everywhere');
    },
    fx(_el, key) {
      const item = card.model.fixtureByKey(key);
      if (item) card.toggleFixture(item.f);
    },
    cover(_el, index) {
      const id = card.config.curtains[+index];
      if (!id) return;
      const pos = attrOf(card.hass, id, 'current_position');
      const open = pos != null ? Number(pos) > 50 : stateOf(card.hass, id) === 'open';
      card.report(card.call('cover', open ? 'close_cover' : 'open_cover', { entity_id: id }), open ? 'Closing curtain' : 'Opening curtain');
    },
    toggle(_el, id) {
      const name = attrOf(card.hass, id, 'friendly_name') || id;
      card.report(card.call('switch', 'toggle', { entity_id: id }), `${name} ${stateOf(card.hass, id) === 'on' ? 'off' : 'on'}`);
    },
    room(_el, index) {
      const room = card.config.rooms[Number(index)];
      if (!room) return;
      if (room.laundry) card.popup.open('washer');
      else if (card.clean.open) card.clean.toggle(+index);
      else card.showRoom(card.room === +index ? null : +index);
    },
    wash: () => card.popup.open('washer'),
    plex(_el, action) {
      const id = card.side.plex;
      if (id) void controlPlex(card, id, action, () => card.side.tick());
    },
    mu: (el) => card.music.action(el),
    aoff: () => card.side.allOff(),
    roff: (_el, ri) => card.side.roomOff(+ri),
  };
  const keys = Object.keys(actions);
  const selector = keys.map((key) => `[data-${key}]`).join(',');
  root.addEventListener('click', (ev) => {
    if (!(ev.target instanceof Element)) return;
    if (ev.target.id === 'mpop') return card.music.open(false);
    if (ev.target.id === 'wpop') return card.popup.close();
    const el = ev.target.closest(selector);
    if (!el && card.room != null && ev.target.closest('#stage') && !ev.target.closest('.layer-toggle,.layers')) {
      card.showRoom(null);
      return;
    }
    if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
    ev.stopPropagation();
    const key = keys.find((k) => el.hasAttribute('data-' + k));
    if (key) actions[key]?.(el, el.dataset[key] ?? '');
  });
}
