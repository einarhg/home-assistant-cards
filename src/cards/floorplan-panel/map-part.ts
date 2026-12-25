// The floor plan as it changes with Home Assistant's states: lamps and their buttons, rooms, radiators, TVs and the
// weather on a balcony. plan-view.ts builds it, badges.ts draws its badges.

import { stateObj, stateOf } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import { bulbRgb } from '../../devices/light/lamps.ts';
import { filmOn, filmSetup, filmTv } from '../../devices/player/film.ts';
import { lampShapes } from '../../features/floorplan/lamp-shape.ts';
import type { LampShape } from '../../features/floorplan/lightmap.ts';
import { ShowerSteam, WINDOW, humidityCompared } from '../../features/floorplan/shower.ts';
import { isDrawn } from '../../features/floorplan/tv.ts';
import { drawBadges } from './badges.ts';
import type { Device, MapRoom } from '../../home/home.ts';
import type { ActiveLamp } from './glow-part.ts';
import { brightness, roomLabel } from './labels.ts';
import type { PlanView } from './labels.ts';
import type { MapHass, PlanModel } from './model.ts';
import { planHtml } from './plan-view.ts';
import { draw } from '../../ui/html.ts';

export class MapPart {
  root: ShadowRoot;
  refresh: () => void;
  history: HistoryRequest;
  /** Where the light of each lamp on the plan comes from. */
  shapes = new Map<string, LampShape[]>();
  shower = new ShowerSteam();
  showerTimer: ReturnType<typeof setTimeout> | undefined;
  showerHistory = false;

  constructor(root: ShadowRoot, refresh: () => void) {
    this.root = root;
    this.refresh = refresh;
    this.history = new HistoryRequest();
  }

  /** Builds the plan for the current orientation. */
  build(model: PlanModel) {
    const plan = this.root.getElementById('plan');
    if (plan) draw(planHtml(model), plan, { anew: true });
    this.shapes = new Map(model.lamps().map(({ key, lamp }) => [key, lampShapes(lamp, this.root.querySelector<SVGPathElement>(`#st${key}`))]));
  }

  reset() {
    clearTimeout(this.showerTimer);
    this.history.cancel();
    this.shower = new ShowerSteam();
    this.showerHistory = false;
  }

  loadShowerHistory(hass: MapHass | undefined, id?: string) {
    if (this.showerHistory || !id || !hass?.callWS) return;
    this.showerHistory = true;
    this.history.load(hass, [id], WINDOW, ({ r, err }) => {
      if (err) this.showerHistory = false;
      const samples = r[id] ?? [];
      for (const { at, state } of samples) this.shower.add(at, parseFloat(state));
      if (samples.length) this.refresh();
    });
  }

  /** `selected`: the room that the side panel or the sheet shows. */
  draw(model: PlanModel, view: PlanView, selected: MapRoom | undefined) {
    const sr = this.root;
    const { floor } = model;

    // Lights: buttons, glow on the floor, and what is drawn of the lamps themselves
    const lamps: ActiveLamp[] = [];
    model.lamps().forEach(({ key, lamp }) => {
      const q = model.lampState(lamp);
      const rgb = q.rgb.join(',');
      const hidden = lamp.hideOffline && q.na ? 'none' : '';
      const btn = sr.getElementById(`fx${key}`);
      if (btn) {
        btn.classList.toggle('on', q.on);
        btn.classList.toggle('na', !!q.na);
        btn.style.display = hidden;
        btn.style.setProperty('--lc', rgb);
        btn.title = `${lamp.name}${q.on ? ` · ${q.pct}%` : ''}`;
      }
      if (q.on) this.shapes.get(key)?.forEach((f, n) => lamps.push({ key: `${key}-${n}`, f, pct: q.pct, rgb: bulbRgb(lamp, n, q.rgb) }));
      // One stroke for the whole lamp, or one for each bulb when they differ.
      const light = (el: HTMLElement, strength: number) => {
        const parts = lamp.colours && lamp.spots ? [...el.children] as SVGElement[] : [el];
        parts.forEach((part, n) => { part.style.stroke = q.on ? `rgba(${bulbRgb(lamp, n, q.rgb).join(',')},${strength.toFixed(2)})` : ''; });
      };
      const bulbs = sr.getElementById(`st${key}`);
      if (bulbs) {
        bulbs.style.display = hidden;
        bulbs.classList.toggle('on', q.on);
        light(bulbs, 0.55 + (0.45 * q.pct) / 100);
      }
      const halo = sr.getElementById(`sh${key}`);
      if (halo) {
        halo.style.display = hidden;
        light(halo, 0.1 + (0.15 * q.pct) / 100);
      }
    });

    const sensors = view === 'temperature' || view === 'humidity';
    const lights = view === 'brightness';
    sr.getElementById('plan')?.classList.toggle('sensors', sensors);
    floor.rooms.forEach((r, ri) => {
      const { text, color } = roomLabel(model, r, view);
      const occ = view === 'light' && model.isOccupied(r);
      const level = lights ? brightness(model, r) : undefined;
      const { heating } = model.thermostat(r);
      const floor = sr.getElementById(`fl-${ri}`);
      if (floor) {
        floor.style.setProperty('--reading', sensors ? color : '');
        floor.classList.toggle('occ', occ);
        floor.classList.toggle('sel', selected === r);
        floor.classList.toggle('dark', level === 0);
      }
      const chip = sr.getElementById(`rc${ri}`);
      if (chip) {
        chip.classList.toggle('sm', !text);
        chip.classList.toggle('occ', occ);
        chip.classList.toggle('sel', selected === r);
        chip.classList.toggle('quiet', lights && level == null);
      }
      const rad = sr.getElementById(`rd${ri}`);
      if (rad) rad.classList.toggle('heat', heating);
      const val = sr.getElementById(`rv${ri}`);
      if (val) {
        if (val.textContent !== text) val.textContent = text;
        val.style.color = color;
      }
    });

    this.drawShower(model);
    drawBadges(sr, model);
    return lamps;
  }

  /** Steam over the shower, on a drawing that has it. */
  private drawShower({ hass: h, home, floor }: PlanModel) {
    const shower = this.root.getElementById('shsteam');
    const room = floor.rooms.find((r) => r.shower && r.humidity);
    if (!shower || !room) return;
    const { here, rest, at } = humidityCompared(h, room, home.rooms);
    this.loadShowerHistory(h, room.humidity);
    const k = this.shower.update(here, rest, at, Date.now());
    clearTimeout(this.showerTimer);
    if (this.shower.deadline != null) {
      this.showerTimer = setTimeout(() => {
        if (this.root.host.isConnected) this.refresh();
      }, Math.max(0, this.shower.deadline - Date.now()));
    }
    shower.style.opacity = k ? (0.35 + 0.65 * k).toFixed(2) : '0';
    shower.querySelector('.steam')?.classList.toggle('on', k > 0);
  }

  /** Each TV and its light on the floor. */
  drawTvs(model: PlanModel) {
    const sr = this.root;
    const { hass, home } = model;
    const { films } = home;
    // While the lights are set for a film, the screen it is on and the menu's button say whether it plays or waits.
    const film = films && filmOn(hass, filmSetup(home));
    const playback = film && stateObj(hass, films.saved) && stateOf(hass, film);
    const glow = playback === 'playing' ? '#69baff' : playback === 'paused' ? '#ffc064' : '';
    const isOn = (id: string) => ['on', 'playing', 'paused', 'idle'].includes(stateOf(hass, id));
    const draw = (tvs: Device<'tv'>[], screen: SVGPathElement | null, light: Element | null) => {
      const on = tvs.some(({ entity, also = [] }) => [entity, ...also].some(isOn));
      screen?.classList.toggle('on', on);
      light?.classList.toggle('on', on);
      const shown = tvs.includes(filmTv(home)!) ? glow : '';
      if (!screen) return;
      screen.style.stroke = shown;
      screen.style.filter = shown ? `drop-shadow(0 0 12px ${shown})` : '';
    };
    const tvs = model.placed('tv');
    for (const tv of tvs.filter(isDrawn)) draw([tv], sr.querySelector(`#tv-${tv.id}`), sr.getElementById(`tvl-${tv.id}`));
    // The home's own drawing has one screen for all the others.
    draw(tvs.filter((tv) => !isDrawn(tv)), sr.querySelector('path.tv:not([id^="tv-"])'), sr.getElementById('tvl'));
    const icon = sr.querySelector<HTMLElement>('.cinema ha-icon');
    if (icon) {
      icon.style.color = glow;
      icon.style.boxShadow = glow ? `0 0 12px ${glow}99` : '';
    }
  }

  /** Snow or rain on a balcony. */
  drawWeather({ hass, home }: PlanModel) {
    const w = stateOf(hass, home.weather);
    this.root.querySelectorAll('.wxp').forEach((el) => {
      el.classList.toggle('snow', /snow/.test(w));
      el.classList.toggle('rain', /rain|pour|hail/.test(w));
    });
  }
}
