// The floor plan: building it (turned a quarter in portrait), and drawing it from HA state (light buttons and strings,
// rooms, radiators, the TV, the speakers and the weather on a balcony). Its badges are badges.ts.

import { stateObj, stateOf } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import { esc } from '../../core/text.ts';
import { filmOn, filmSetup } from '../../devices/player/film.ts';
import { RADIATOR_GLOW, furniture, precipitation, wallsSvg } from '../../features/floorplan/drawing.ts';
import { lightGrid } from '../../features/floorplan/light-grid.ts';
import { ShowerSteam, WINDOW, humidityCompared } from '../../features/floorplan/shower.ts';
import { devicesOf } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import { points } from '../../home/plan.ts';
import { badgesHtml, drawBadges } from './badges.ts';
import type { ActiveLamp } from './glow-part.ts';
import { roomLabel } from './layers.ts';
import type { MapLayer } from './layers.ts';
import type { MapHass, PlanModel } from './model.ts';

export class MapPart {
  layer: MapLayer = 'lighting';
  root: ShadowRoot;
  refresh: () => void;
  history: HistoryRequest;
  shower = new ShowerSteam();
  showerTimer: ReturnType<typeof setTimeout> | undefined;
  showerHistory = false;

  constructor(root: ShadowRoot, refresh: () => void) {
    this.root = root;
    this.refresh = refresh;
    this.history = new HistoryRequest();
  }

  /** Builds the plan for the current orientation: the drawing, and on top of it chips, buttons and badges. */
  build(model: PlanModel) {
    const sr = this.root;
    const planEl = sr.getElementById('plan');
    if (!planEl) return;
    const { home, floor, portrait: port } = model;
    const { view, rooms } = floor;
    const viewBox = port ? `0 0 ${view.h} ${view.w}` : `0 0 ${view.w} ${view.h}`;
    const turn = port ? `translate(0 ${view.w}) rotate(-90) translate(${-view.x} ${-view.y})` : `translate(${-view.x} ${-view.y})`;
    const lamps = model.lamps();
    const clip = (r: MapRoom) => (r.joined ? 'cl-open' : `cl-${r.id}`);
    const area = (list: MapRoom[]) => list.map((r) => `<polygon points="${points(r.outline)}"/>`).join('');
    const defs = `${floor.layers.defs ?? ''}<clipPath id="cl-open">${area(rooms.filter((r) => r.joined))}</clipPath>`
      + rooms.filter((r) => !r.joined).map((r) => `<clipPath id="cl-${r.id}">${area([r])}</clipPath>`).join('')
      + `<clipPath id="cl-floor">${area(rooms)}</clipPath>`;
    const floors = rooms.map((r, ri) => `<polygon class="floor" id="fl-${ri}" data-room="${ri}" points="${points(r.outline)}"/>`).join('');
    // light on the floor: two light map pictures, the new one fades in over the old one
    const grid = lightGrid(floor);
    const lightImage = (n: number) => `<image class="lm" id="lm${n}" x="${grid.x}" y="${grid.y}" width="${grid.w * grid.cell}" height="${grid.h * grid.cell}" preserveAspectRatio="none" opacity="0"/>`;
    const glows = `<g class="glow" clip-path="url(#cl-floor)">${lightImage(0)}${lightImage(1)}</g>`;
    const strings = lamps.filter(({ lamp }) => lamp.string)
      .map(({ key, lamp }) => `<path class="bulbh" id="sh${key}" d="${esc(lamp.string)}"/><path class="bulbs" id="st${key}" d="${esc(lamp.string)}"/>`)
      .join('');
    const radiators = RADIATOR_GLOW + rooms.map((r, ri) => {
      if (!r.radiator) return '';
      const p = r.radiator;
      return `<g id="rd${ri}"><ellipse clip-path="url(#${clip(r)})" class="radglow" cx="${(p[0] + p[2]) / 2}" cy="${(p[1] + p[3]) / 2}" rx="${Math.abs(p[2] - p[0]) / 2 + 28}" ry="${Math.abs(p[3] - p[1]) / 2 + 28}" fill="url(#rgl)"/><path class="rad" d="M${p[0]} ${p[1]}L${p[2]} ${p[3]}"/></g>`;
    }).join('');
    const sensed = new Set(devicesOf(home, 'door').map(({ opening }) => opening));
    const doors = floor.doors.map((d) => `<g id="dr-${d.id}"${sensed.has(d.id) ? ` class="sensed" style="--hinge:${d.hinge[0]}px ${d.hinge[1]}px;--turn:${d.turn}deg"` : ''}><path class="swing" d="${d.arc}"/><path class="leaf" d="${d.leaf}"/></g>`).join('');
    const covers = model.placed('cover').filter(({ line }) => line).map(({ id }) => `<path class="curt" id="ct-${id}" data-cover="${id}" d=""/>`).join('');
    const tracks = model.placed('vacuum').map(({ id }) => `<path class="vtrail" id="vtrail-${id}" d=""/>`).join('');
    const weather = rooms.map((r) => (r.weather ? `<g class="wxp" clip-path="url(#${clip(r)})" pointer-events="none">${precipitation(r.weather)}</g>` : '')).join('');
    const { layers } = floor;
    const svg =
      `<svg class="map" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs><g transform="${turn}">` +
      `${floors}${glows}${layers.tv ?? ''}` +
      `<g pointer-events="none">${furniture(floor)}${layers.tub ?? ''}${layers.shower ?? ''}${radiators}${strings}${tracks}</g>` +
      `${wallsSvg(floor)}<g pointer-events="none">${doors}</g>${covers}${weather}</g></svg>`;

    // On top of the plan: room labels, light buttons and badges.
    const at = (x: number, y: number) => model.planStyle(x, y);
    const { films } = home;
    const labels = rooms.map((r, ri) => {
      const p = port && r.labelPortrait ? r.labelPortrait : r.label;
      const film = films && r.id === films.room;
      const tag = film ? 'button' : 'div';
      const action = film ? `data-shortcut="movie" title="${esc(films.name ?? 'Movie night')}"` : `data-room="${ri}"`;
      return `<${tag} class="rchip" id="rc${ri}" ${action} style="${at(p[0], p[1])}"><div class="n"><ha-icon class="ck" icon="mdi:check"></ha-icon><span class="dot"></span>${esc(r.name)}</div><div class="v" id="rv${ri}"></div></${tag}>`;
    }).join('');
    const screen = films && model.placed('tv').find((tv) => tv.at && (!films.tv || tv.id === films.tv))?.at;
    const cinema = screen ? `<button class="cinema" data-shortcut="movie" title="${esc(films.name ?? 'Movie night')}" aria-label="${esc(films.name ?? 'Movie night')}" style="${at(...screen)}"><ha-icon icon="mdi:movie-open-outline"></ha-icon></button>` : '';
    const buttons = lamps.map(({ key, lamp }) => {
      const behind = screen && lamp.x === screen[0] && lamp.y === screen[1] ? ' data-backlight' : '';
      return `<div class="fx" id="fx${key}" data-fx="${key}"${behind} style="${at(lamp.x, lamp.y)}" title="${esc(lamp.name)}"><ha-icon icon="${esc(lamp.icon || 'mdi:lightbulb')}"></ha-icon></div>`;
    }).join('');
    planEl.innerHTML = `${svg}<div class="over" id="over">${labels}${cinema}${buttons}${badgesHtml(model)}</div>`;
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
      const rows = r[id] || [];
      for (const o of rows) this.shower.add(Math.floor(1000 * Number(o.lu ?? o.lc)), parseFloat(o.s ?? ''));
      if (rows.length) this.refresh();
    });
  }

  draw(model: PlanModel) {
    const sr = this.root;
    const { floor } = model;

    // Lights: buttons, glow on the floor, light strings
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
      if (q.on && lamp.glow) lamps.push({ key, f: { x: lamp.x, y: lamp.y, r: lamp.glow }, pct: q.pct, rgb: q.rgb });
      const bulbs = sr.getElementById(`st${key}`);
      if (bulbs) {
        bulbs.style.display = hidden;
        bulbs.classList.toggle('on', q.on);
        bulbs.style.stroke = q.on ? `rgba(${rgb},${(0.55 + (0.45 * q.pct) / 100).toFixed(2)})` : '';
      }
      const halo = sr.getElementById(`sh${key}`);
      if (halo) {
        halo.style.display = hidden;
        halo.style.stroke = q.on ? `rgba(${rgb},${(0.1 + (0.15 * q.pct) / 100).toFixed(2)})` : '';
      }
    });

    // Keep the plan and room tap targets in place when switching views.
    const sensors = this.layer !== 'lighting';
    sr.getElementById('plan')?.classList.toggle('sensors', sensors);
    for (const button of sr.querySelectorAll<HTMLButtonElement>('.layers button')) {
      const active = button.dataset.view === this.layer;
      button.classList.toggle('on', active);
      button.setAttribute('aria-pressed', String(active));
    }
    floor.rooms.forEach((r, ri) => {
      const { text, color } = roomLabel(model, r, this.layer);
      const occ = !sensors && model.occupancy(r) === 'occupied';
      const heat = model.heating(r);
      const floor = sr.getElementById(`fl-${ri}`);
      if (floor) {
        floor.style.setProperty('--reading', sensors ? color : '');
        floor.classList.toggle('occ', occ);
        floor.classList.toggle('sel', model.room === r);
      }
      const chip = sr.getElementById(`rc${ri}`);
      if (chip) {
        chip.classList.toggle('sm', !text);
        chip.classList.toggle('occ', occ);
        chip.classList.toggle('sel', model.room === r);
      }
      const rad = sr.getElementById(`rd${ri}`);
      if (rad) rad.classList.toggle('heat', heat);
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

  /** The TV and its light on the floor. */
  drawTv(model: PlanModel) {
    const sr = this.root;
    const { hass, home } = model;
    const screen = sr.querySelector<SVGPathElement>('path.tv');
    const on = model.placed('tv').some(({ entity, also = [] }) => [entity, ...also].some((id) => ['on', 'playing', 'paused', 'idle'].includes(stateOf(hass, id))));
    screen?.classList.toggle('on', on);
    sr.getElementById('tvl')?.classList.toggle('on', on);
    if (!home.films) return;
    // While the lights are set for a film, the screen and the menu's button say whether it plays or waits.
    const film = filmOn(hass, filmSetup(home));
    const playback = film && stateObj(hass, home.films.saved) && stateOf(hass, film);
    const glow = playback === 'playing' ? '#69baff' : playback === 'paused' ? '#ffc064' : '';
    if (screen) {
      screen.style.stroke = glow;
      screen.style.filter = glow ? `drop-shadow(0 0 12px ${glow})` : '';
    }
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
