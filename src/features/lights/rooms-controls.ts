// What the rooms' bars do (rooms.ts): a tap opens a room, a drag from anywhere on its bar dims it, the buttons switch the room or
// one lamp, and holding a lamp's button sets the lamp. Also the buttons for every light that is on.

import { dragBrightness } from '../../devices/light/brightness.ts';
import { roomLights } from '../../devices/light/lamps.ts';
import { brightnessTargets, hasColorTemp, lightMembers, switchLights } from '../../devices/light/lights.ts';
import type { ServiceData } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import type { HomeLamp } from '../../home/home.ts';
import { bindLevelKeys } from '../../ui/level-bar.ts';
import { bindHold } from '../../ui/hold.ts';
import { toggleLamp, toggleRoom } from './controls.ts';
import type { LightHost } from './controls.ts';
import { litLights } from './model.ts';
import type { LightRow } from './model.ts';

interface Uses {
  rows(): LightRow[];
  /** A room was tapped. */
  pick(row: LightRow): void;
  /** A lamp's button was held. */
  adjust(lamp: HomeLamp): void;
  /** The bars may be drawn again. */
  released(): void;
  /** A bar is held, or null once it isn't. */
  held?(bar: HTMLElement | null): void;
}

export class RoomControls {
  /** A bar is held, or was let go so shortly ago that Home Assistant hasn't said the new value yet. */
  dragging = false;
  private card: LightHost;
  private uses: Uses;
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor(card: LightHost, uses: Uses) {
    this.card = card;
    this.uses = uses;
  }

  bind() {
    const { card, uses } = this;
    const row = (el: HTMLElement) => uses.rows()[Number(el.dataset.i)];
    const lamp = (el: HTMLElement) => (el.dataset.rooms === 'lamp' ? row(el)?.lamps[Number(el.dataset.n)] : undefined);
    const act = (el: HTMLElement) => {
      const [room, one] = [row(el), lamp(el)];
      switch (el.dataset.rooms) {
        case 'alloff': return this.allOff();
        case 'dim':
        case 'warm':
        case 'bright': return void this.setAll(el.dataset.rooms);
        case 'switch': return room && toggleRoom(card, room);
        case 'lamp': return one && toggleLamp(card, one);
        default: return room && uses.pick(room);
      }
    };
    card.shadowRoot.addEventListener('keydown', (event) => {
      if (!(event instanceof KeyboardEvent) || !['Enter', ' '].includes(event.key) || !(event.target instanceof HTMLElement)) return;
      if (!event.target.matches('[role=slider]')) return;
      const bar = event.target.closest<HTMLElement>('[data-rooms=bar]');
      if (bar) {
        event.preventDefault();
        act(bar);
      }
    });
    bindLevelKeys(card.shadowRoot, '[data-rooms=bar]', (bar, ev) => this.drag(bar, row(bar), ev));
    bindHold(card.shadowRoot, '[data-rooms][data-i]', (el) => {
      const [room, one] = [row(el), lamp(el)];
      if (one) uses.adjust(one);
      else if (room) uses.pick(room);
    }, { drag: (el, ev) => this.drag(el.closest<HTMLElement>('.lvb')!, row(el), ev) });
    card.shadowRoot.addEventListener('click', (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest<HTMLElement>('[data-rooms]') : null;
      if (el) act(el);
    });
  }

  /** The card leaves the page, or its bars are gone. */
  reset() {
    clearTimeout(this.timer);
    this.dragging = false;
  }

  private drag(bar: HTMLElement, row: LightRow | undefined, ev: PointerEvent | KeyboardEvent) {
    const { card, uses } = this;
    const { ids } = roomLights(card.hass, row?.lamps);
    if (!brightnessTargets(card.hass, ids).length) return;
    clearTimeout(this.timer);
    this.dragging = true;
    uses.held?.(bar);
    dragBrightness(bar, ev, card, ids, {
      preview: (level) => card.previewLights?.(ids, level),
      finish: (level) => {
        card.previewLights?.(null);
        const release = () => {
          this.dragging = false;
          uses.held?.(null);
          uses.released();
        };
        if (level == null) release();
        // Keep what the bar shows until Home Assistant has had a chance to report the new value.
        else this.timer = setTimeout(release, 800);
      },
    });
  }

  private get lit() {
    const { card, uses } = this;
    return card.hass ? litLights(card.hass, uses.rows(), card.home.lit) : [];
  }

  private allOff() {
    const { card, card: { hass, home } } = this;
    // the rooms' groups, so they go dark together, and what is on beside them
    const groups = home.lit.flatMap((room) => [room.light, ...room.moreLights]);
    const covered = new Set(lightMembers(hass, groups));
    const alone = this.lit.filter((id) => !covered.has(id));
    void card.report(card.call(...switchLights('turn_off', [...groups, ...alone])), say('All lights off'));
    this.uses.released();
  }

  /** Every light that is on: dimmed, warm white, or bright and cool. */
  private async setAll(how: 'dim' | 'warm' | 'bright') {
    const { card, card: { hass }, lit } = this;
    const set = (ids: string[], data: ServiceData) => card.call('light', 'turn_on', { entity_id: ids, ...data });
    const dimmable = brightnessTargets(hass, lit);
    const white = lit.filter((id) => hasColorTemp(hass, id));
    if (how === 'warm') {
      if (white.length) await card.report(set(white, { color_temp_kelvin: 2700, transition: 2 }), say('Warm white'));
    } else if (dimmable.length && how === 'dim') await card.report(set(dimmable, { brightness_pct: 30, transition: 2 }), say('Dimmed to 30%'));
    else if (dimmable.length && await set(dimmable, { brightness_pct: 100, transition: 1 })) {
      const cool = dimmable.filter((id) => white.includes(id));
      if (!cool.length || await set(cool, { color_temp_kelvin: 4e3 })) card.toast(say('Bright'));
    }
  }
}
