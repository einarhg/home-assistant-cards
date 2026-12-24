// Lights: the plan shows only light, and the rooms' names say how bright they are. A tap on a room opens it in the side panel, a
// drag across it dims it. The panel's button for all rooms turns what is on the plan into a list over it (features/lights/rooms.ts).

import { attrOf } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { say, sayCount } from '../../core/say.ts';
import { setBrightness } from '../../devices/light/brightness.ts';
import { lampState, roomLights } from '../../devices/light/lamps.ts';
import { brightnessTargets, lightMembers } from '../../devices/light/lights.ts';
import { SceneList, sceneIds } from '../../devices/light/scenes.ts';
import { lampsIn, lampsShown, lightRows, together } from '../../features/lights/model.ts';
import type { LightRow } from '../../features/lights/model.ts';
import { roomHeadHtml, roomLightsHtml } from '../../features/lights/room.ts';
import type { OpenRoom } from '../../features/lights/room.ts';
import { everyLightHtml, roomBarHtml } from '../../features/lights/rooms.ts';
import { RoomControls } from '../../features/lights/rooms-controls.ts';
import type { MapRoom } from '../../home/home.ts';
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
  for (const id of new Set([...ids, ...lightMembers(hass, ids)])) {
    const s = states[id];
    if (!s || s.state === 'unavailable') continue;
    states[id] = { ...s, state: level ? 'on' : 'off', attributes: { ...s.attributes, brightness: level ? Math.round(level * 2.55) : null } };
  }
  return { ...hass, states };
}

export class LightsPart {
  card: HomeMap;
  rows: LightRow[] = [];
  private scenes = new SceneList();
  private rendered = new WeakMap<Element, string>();
  private tiles: RoomTiles;
  controls: RoomControls;

  constructor(card: HomeMap) {
    this.card = card;
    this.tiles = new RoomTiles(card, { name: '.lvb-n', value: '.lvb-v', lamps: '.lamp', rest: '.lvb-i' });
    this.controls = new RoomControls(card, {
      rows: () => this.rows, pick: (row) => this.pick(row.id), adjust: (lamp) => card.sheet.lights.adjust(() => lamp), released: () => this.forget(),
      held: (bar) => {
        card.overlay.peek(!!bar);
        card.shadowRoot.querySelectorAll('.rooms .lvb').forEach((el) => el.classList.toggle('held', el === bar));
      },
    });
  }

  get open() { return this.card.tabs.tab === 'lights'; }

  /** The room in the side panel: the one picked last on any tab, else the home's main one. */
  get row(): LightRow | undefined {
    const { home, picked } = this.card;
    const by = (id: string | undefined) => this.rows.find((row) => row.id === id);
    return by(picked) ?? by(home.main?.id) ?? this.rows[0];
  }

  /** The same room on the plan. */
  get room(): MapRoom | undefined {
    return this.open ? this.card.floor.rooms.find(({ id }) => id === this.row?.id) : undefined;
  }

  /** The room with all its lamps, for the controls that it shares with a room's sheet. */
  get opened(): OpenRoom | undefined {
    const { row, card: { hass, home } } = this;
    return this.open && row && hass ? { row, lamps: lampsIn(hass, row, home) } : undefined;
  }

  reset() {
    this.rows = lightRows(this.card.home);
    this.scenes.forget();
    this.controls.reset();
  }

  /** A drag changed the page itself: everything is drawn again. */
  forget() {
    this.rendered = new WeakMap();
    this.card.redraw();
  }

  pick(id: string) {
    const { card } = this;
    if (!this.rows.some((row) => row.id === id)) return card.toast(say('No lamps in there'));
    if (id !== this.row?.id) this.scenes.forget();
    card.picked = id;
    card.redraw();
  }

  /** What this part shows beyond the plan's own lamps. */
  signature() {
    const { card, card: { hass, home }, row } = this;
    if (!this.open || !row) return '';
    const room = home.lit.find(({ id }) => id === row.id);
    const group = room ? [room.light, ...room.moreLights] : [];
    const shown = [...lightMembers(hass, group), ...sceneIds(hass, row)];
    return JSON.stringify([row.id, card.sigOf(hass, shown), group.map((id) => attrOf(hass, id, 'entity_id'))]);
  }

  /** A finger that went down at `x` moves sideways over a room of the plan: its light follows. */
  drag(index: number, ev: PointerEvent, x: number) {
    const { card } = this;
    const row = this.rows.find(({ id }) => id === card.floor.rooms[index]?.id);
    const { ids } = roomLights(card.hass, row?.lamps);
    if (!row || !brightnessTargets(card.hass, ids).length) return;
    this.pick(row.id);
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
    return together(lampsShown(hass, lamps).map((lamp) => lampState(hass, lamp)));
  }

  draw() {
    const { card, opened } = this;
    const { hass, shadowRoot: root } = card;
    if (!opened) return;
    if (!root.getElementById('lights-room')) {
      root.getElementById('rail')?.insertAdjacentHTML('beforeend', '<div class="lt" id="lights-all"></div><div class="card lt" id="lights-room"></div>');
    }
    this.drawButtons();
    if (card.sheet.lights.dragging) return;
    this.put('lights-room', roomHeadHtml(hass, opened.row) + roomLightsHtml(hass, opened, this.scenes.of(hass ?? {}, opened.row)));
  }

  /** The button for all rooms is a small picture of them: a bar each, as high as its light. */
  drawButtons() {
    const levels = this.rows.map((row) => this.level(row));
    const lit = levels.filter(({ level }) => level).length;
    const on = this.card.overlay.shown === this.overlay;
    const bars = levels.map(({ level, rgb = [255, 200, 140] }) => `<i style="--h:${level}%;--c:${rgb.join(',')}"></i>`).join('');
    this.put('lights-all', [
      `<button class="over-btn" data-overlay="lights" aria-expanded="${on}"><span class="mix" aria-hidden="true">${bars}</span>`,
      `<span><b>${say(on ? 'Back to the map' : 'All rooms')}</b>`,
      `<small>${lit ? say('{n} of {all} lit', { n: lit, all: this.rows.length }) : say('All dark')}</small></span>`,
      `${haIcon(`mdi:${on ? 'floor-plan' : 'view-grid-outline'}`)}</button>`,
      `<button class="over-btn" data-rooms="alloff">${haIcon('mdi:power')}<b>${say('All off [button]')}</b></button>`,
    ].join(''));
  }

  private put(id: string, html: string) {
    const el = this.card.shadowRoot.getElementById(id);
    if (!el || this.rendered.get(el) === html) return;
    this.rendered.set(el, html);
    el.innerHTML = html;
  }

  /** Every room as a bar, over the plan. */
  readonly overlay: Overlay = {
    name: 'over-lights',
    html: () => [
      `<div class="over-head"><b>${say('All rooms')}</b><span id="lights-on"></span>${every()}${backToMap()}</div>`,
      '<div class="rooms tiles" id="lights-rooms"></div>',
    ].join(''),
    draw: () => {
      const { card, card: { hass } } = this;
      if (this.controls.dragging) return;
      const rows = this.tiles.arranged(this.rows);
      this.put('lights-rooms', rows.map((row) => roomBarHtml(hass, row, this.rows.indexOf(row), row === this.row)).join(''));
      const lamps = this.rows.flatMap((row) => row.lamps).filter((lamp) => lampState(hass, lamp).on).length;
      card.setText('lights-on', lamps ? sayCount(lamps, '{n} lamp on|{n} lamps on') : say('All dark'));
    },
    move: (box, out) => {
      const bars = [...box.querySelectorAll<HTMLElement>('.rooms>.lvb')];
      return this.tiles.fly(box, new Map(bars.map((bar) => [this.rows[Number(bar.dataset.i)]!.id, bar])), out);
    },
    closed: () => this.controls.reset(),
  };
}
