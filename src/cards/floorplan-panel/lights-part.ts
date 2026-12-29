// Lights: the plan shows only light, and the rooms' names say how bright they are. A tap on a room opens it in the side panel, a
// drag across it dims it. The panel's button for all rooms turns what is on the plan into a list over it (features/lights/rooms.ts).

import { clamp } from '../../core/num.ts';
import { say, sayCount } from '../../core/say.ts';
import { setBrightness } from '../../devices/light/brightness.ts';
import { lampsOn, roomLights } from '../../devices/light/lamps.ts';
import { brightnessTargets, lightTree } from '../../devices/light/lights.ts';
import { unavailableLights, lampsOf, lightRows } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { SceneList } from '../../devices/light/scenes.ts';
import { lampsShown, together } from '../../features/lights/model.ts';
import { eachLampHtml, roomHeadHtml, roomMainHtml } from '../../features/lights/room.ts';
import { everyLightHtml, roomBarHtml } from '../../features/lights/rooms.ts';
import { RoomControls } from '../../features/lights/rooms-controls.ts';
import type { MapRoom } from '../../home/home.ts';
import { html, keyed } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';
import { backToMap } from './overlay-part.ts';
import type { Overlay } from './overlay-part.ts';
import { RoomTiles } from './room-tiles.ts';

/** Dragging this far across a room is from dark to full, in pixels, or this share of a narrow card. */
const FULL_DRAG = 260, OF_CARD = 0.6;
const every = () =>
  everyLightHtml({ dim: say('Dim'), warm: say('Warm [light]'), bright: say('Bright'), alloff: say('All off [button]') }, ['dim', 'warm', 'bright']);

/** The states with some lights at another level. */
export function atLevel(hass: MapHass, ids: readonly string[], level: number): MapHass {
  const states = { ...hass.states };
  for (const id of lightTree(hass, ids).ids) {
    const s = states[id];
    if (!s || s.state === 'unavailable') continue;
    states[id] = { ...s, state: level ? 'on' : 'off', attributes: { ...s.attributes, brightness: level ? Math.round(level * 2.55) : null } };
  }
  return { ...hass, states };
}

export class LightsPart {
  card: HomeMap;
  private scenes = new SceneList();
  private tiles: RoomTiles;
  controls: RoomControls;

  constructor(card: HomeMap) {
    this.card = card;
    this.tiles = new RoomTiles(card, { name: '.lvb-n', value: '.lvb-v', rest: '.lvb-i,.lvb-b' });
    this.controls = new RoomControls(card, {
      rows: () => this.rows, pick: (row) => this.pick(row.id), adjust: (lamp) => card.sheet.lights.adjust(() => lamp), released: () => card.redraw(),
      held: (bar) => {
        card.overlay.peek(!!bar);
        card.shadowRoot.querySelectorAll('.rooms .lvb').forEach((el) => el.classList.toggle('held', el === bar));
      },
    });
  }

  get open() { return this.card.tabs.tab === 'lights'; }

  get rows(): LightRow[] { return lightRows(this.card.hass, this.card.home); }

  /** The room in the side panel: the one picked last on any tab, else the home's main one, if they are on this floor. */
  get row(): LightRow | undefined {
    const { card, card: { floor, home, picked } } = this;
    const here = this.rows.filter(({ id }) => card.isHere(id));
    const by = (id: string | undefined) => here.find((row) => row.id === id);
    return by(picked) ?? by(home.main?.id) ?? here.find(({ id }) => floor.rooms.some((room) => room.id === id)) ?? here[0];
  }

  /** The same room on the plan. */
  get room(): MapRoom | undefined {
    return this.open ? this.card.floor.rooms.find(({ id }) => id === this.row?.id) : undefined;
  }

  /** The room for the controls that it shares with a room's sheet. */
  get opened(): LightRow | undefined {
    return this.open && this.card.hass ? this.row : undefined;
  }

  reset() {
    this.scenes.forget();
    this.controls.reset();
  }

  /** `dragging` across it: the page stays where it is under the finger. */
  pick(id: string, { dragging = false } = {}) {
    const { card } = this;
    if (!this.rows.some((row) => row.id === id)) return card.toast(say('No lamps in there'));
    if (id !== this.row?.id) this.scenes.forget();
    card.pick(id, dragging ? undefined : '#lights-room .lvb');
  }

  hint() {
    const { card } = this;
    if (this.rows.some((row) => card.floor.rooms.some(({ id }) => id === row.id) &&
      brightnessTargets(card.hass, roomLights(card.hass, row).ids).length)) card.header.hint(say('Drag a room to dim its lights'));
  }

  get showing() {
    const row = this.open && this.row;
    return row ? { rows: this.rows, row } : undefined;
  }

  /** A finger that went down at `x` moves sideways over a room of the plan: its light follows. */
  drag(index: number, ev: PointerEvent, x: number) {
    const { card } = this;
    const row = this.rows.find(({ id }) => id === card.floor.rooms[index]?.id);
    const { ids } = roomLights(card.hass, row);
    if (!row || !brightnessTargets(card.hass, ids).length) return;
    this.pick(row.id, { dragging: true });
    const chip = card.shadowRoot.getElementById(`rc${index}`);
    const from = this.level(row).level;
    const span = Math.min(FULL_DRAG, card.clientWidth * OF_CARD);
    let level = from;
    chip?.classList.add('held');
    const move = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      level = clamp(Math.round(from + ((e.clientX - x) / span) * 100), 0, 100);
      card.previewLights(ids, level);
    };
    const end = (e: PointerEvent) => {
      if (e.pointerId !== ev.pointerId) return;
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      chip?.classList.remove('held');
      if (e.type === 'pointerup' && level !== from) void setBrightness(card, brightnessTargets(card.hass, ids), level);
      card.previewLights(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    move(ev);
  }

  private level({ lamps }: LightRow) {
    const { hass } = this.card.model;
    return together(hass, lampsShown(hass, lamps));
  }

  draw() {
    const { card, card: { hass }, opened } = this;
    if (!this.open) return;
    this.drawButtons();
    if (card.sheet.lights.dragging) return;
    if (!opened) return card.fill('lights-room', html`${say('No lamps on this floor')}`);
    card.fill('lights-room', html`${keyed(opened.id, [
      roomHeadHtml(hass, opened), roomMainHtml(hass, opened, this.scenes.of(hass ?? {}, opened)), eachLampHtml(hass, opened),
    ])}`);
  }

  /** The button for all rooms is a small picture of them: a bar each, as high as its light. */
  drawButtons() {
    const { rows } = this;
    const levels = rows.map((row) => this.level(row));
    const lamps = lampsOf(this.card.hass, this.card.home);
    const missing = unavailableLights(this.card.hass, lamps);
    const lit = lampsOn(this.card.hass, lamps);
    const on = this.card.overlay.shown === this.overlay;
    const bars = levels.map(({ level, rgb = [255, 200, 140] }) => html`<i style="--h:${level}%;--c:${rgb.join(',')}"></i>`);
    this.card.fill('lights-all', html`<button class="btn wide${on ? ' on' : ''}" data-overlay="lights" aria-expanded=${on}><span class="mix"
        aria-hidden="true">${bars}</span>
        <span><b>${say(on ? 'Back to the map' : 'All rooms')}</b>
          <small>${this.summary(lit, missing)}</small></span>
        ${haIcon(`mdi:${on ? 'floor-plan' : 'view-grid-outline'}`)}</button>
      <button class="btn wide" data-rooms="alloff" aria-label=${say('Turn off every light in the home')}>${haIcon('mdi:power')}
        <span><b>${say('All off [button]')}</b><small>${say('Whole home')}</small></span></button>`);
  }

  private summary(on: number, missing: number) {
    return [on ? sayCount(on, '{n} lamp on|{n} lamps on') : missing ? '' : say('All dark'),
      missing ? sayCount(missing, '{n} light unavailable|{n} lights unavailable') : ''].filter(Boolean).join(' · ');
  }

  /** Every room as a bar, over the plan. */
  readonly overlay: Overlay = {
    name: 'over-lights',
    title: () => say('All rooms'),
    held: () => this.controls.dragging,
    html: () => {
      const { rows, card: { hass, home } } = this;
      const on = lampsOn(hass, lampsOf(hass, home));
      const shown = this.row?.id;
      const bars = this.tiles.arranged(rows).map((row) => roomBarHtml(hass, row, rows.indexOf(row), row.id === shown));
      return html`<div class="over-head"><b>${say('All rooms')}</b>
          <span id="lights-on">${this.summary(on, unavailableLights(hass, lampsOf(hass, home)))}</span>${every()}${backToMap()}</div>
        <div class="rooms tiles" id="lights-rooms">${bars}</div>`;
    },
    move: (box, out) => {
      const bars = [...box.querySelectorAll<HTMLElement>('.rooms>.lvb')];
      const { rows } = this;
      return this.tiles.move(box, new Map(bars.map((bar) => [rows[Number(bar.dataset.i)]!.id, bar])), out);
    },
    closed: () => this.controls.reset(),
  };
}
