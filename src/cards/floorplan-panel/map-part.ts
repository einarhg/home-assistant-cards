import { profile } from '../../home/profile.ts';
import { activePlex } from '../../features/films/plex.ts';
// The floor plan: building it (turned a quarter in portrait), its lights, curtains, badges, rooms,
// the washer), and drawing it from HA state (light buttons and strings, rooms, radiators, door, curtains,
// badges, the TV, the speaker and the balcony weather).

import { drumContents } from '../../features/laundry/view.ts';
import { HistoryRequest } from '../../core/history.ts';
import { attrOf, isMissing, numberOf, stateObj, stateOf, stateText } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { OPEN_PLAN } from './config.ts';
import type { MapRoom } from './config.ts';
import { VIEW, points } from '../../features/floorplan/geometry.ts';
import { CELL, GRID } from './glow-part.ts';
import type { ActiveLamp } from './glow-part.ts';
import { roomLabel } from './layers.ts';
import type { MapLayer } from './layers.ts';
import type { MapHass, PlanModel } from './model.ts';
import { DEFS, DOORS, FURNITURE, HOT_TUB, PRECIPITATION, RADIATOR_GLOW, SHOWER_STEAM, TV_LIGHT, WALLS } from '../../features/floorplan/plan.ts';
import { ShowerSteam, WINDOW } from '../../features/floorplan/shower.ts';
import { bathroomHumidity } from './summary.ts';
import { vacuumJob } from './vacuum.ts';

// A simplified machine for the small map badge. Only the clothes move.
const washerIcon = '<ha-icon icon="mdi:washing-machine"></ha-icon>';
const runningWasher = `<svg class="washer" viewBox="0 0 100 120" aria-hidden="true">
  <rect x="7" y="5" width="86" height="110" rx="14" fill="none" stroke="currentColor" stroke-width="7"/>
  <path d="M23 22h12m23 0h17" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
  <circle cx="50" cy="72" r="32" fill="#0c2037" stroke="currentColor" stroke-width="6"/>
  <g class="drum on">${drumContents}</g>
</svg>`;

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
    const c = model.config;
    const port = model.portrait;
    const badges = profile.plan.badges;
    const viewBox = port ? `0 0 ${VIEW.h} ${VIEW.w}` : `0 0 ${VIEW.w} ${VIEW.h}`;
    const turn = port ? `translate(0 ${VIEW.w}) rotate(-90) translate(${-VIEW.x} ${-VIEW.y})` : `translate(${-VIEW.x} ${-VIEW.y})`;
    const isOpen = (r: MapRoom) => OPEN_PLAN.indexOf(r.id) > -1;
    const fixtures = model.fixtures();
    let defs = `${DEFS}<clipPath id="cl-open">${c.rooms
      .filter(isOpen)
      .map((r) => `<polygon points="${points(r.poly)}"/>`)
      .join('')}</clipPath>`;
    c.rooms.forEach((r) => {
      if (!isOpen(r)) defs += `<clipPath id="cl-${r.id}"><polygon points="${points(r.poly)}"/></clipPath>`;
    });
    defs += `<clipPath id="cl-floor">${c.rooms.map((r) => `<polygon points="${points(r.poly)}"/>`).join('')}</clipPath>`;
    const floors = c.rooms.map((r, ri) => `<polygon class="floor" id="fl-${ri}" data-room="${ri}" points="${points(r.poly)}"/>`).join('');
    // light on the floor: two light map pictures, the new one fades in over the old one
    const lightImage = (n: number) => `<image class="lm" id="lm${n}" x="${GRID.x}" y="${GRID.y}" width="${GRID.w * CELL}" height="${GRID.h * CELL}" preserveAspectRatio="none" opacity="0"/>`;
    const glows = `<g class="glow" clip-path="url(#cl-floor)">${lightImage(0)}${lightImage(1)}</g>`;
    const strings = fixtures
      .filter((x) => x.f.string)
      .map((x) => `<path class="bulbh" id="sh${x.key}" d="${x.f.string}"/><path class="bulbs" id="st${x.key}" d="${x.f.string}"/>`)
      .join('');
    const radiators =
      RADIATOR_GLOW +
      c.rooms
        .map((r, ri) => {
          if (!r.radiator) return '';
          const p = r.radiator;
          return `<g id="rd${ri}"><ellipse clip-path="url(#${isOpen(r) ? 'cl-open' : `cl-${r.id}`})" class="radglow" cx="${(p[0] + p[2]) / 2}" cy="${(p[1] + p[3]) / 2}" rx="${Math.abs(p[2] - p[0]) / 2 + 28}" ry="${Math.abs(p[3] - p[1]) / 2 + 28}" fill="url(#rgl)"/><path class="rad" d="M${p[0]} ${p[1]}L${p[2]} ${p[3]}"/></g>`;
        })
        .join('');
    const doors = DOORS.map((d) => `<g id="dr-${d.id}"><path class="swing" d="${d.arc}"/><path class="leaf" d="${d.leaf}"/></g>`).join('');
    const curtains = (c.curtains || []).map((id, ci) => `<path class="curt" id="ct${ci}" data-cover="${ci}" d=""/>`).join('');
    const svg =
      `<svg class="map" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs><g transform="${turn}">` +
      `${floors}${glows}${TV_LIGHT}` +
      `<g pointer-events="none">${FURNITURE}${HOT_TUB}${SHOWER_STEAM}${radiators}${strings}<path class="vtrail" id="vtrail" d=""/></g>` +
      `${WALLS}<g pointer-events="none">${doors}</g>${curtains}</g></svg>`;

    // On top of the plan: room chips, light buttons and badges.
    const at = (x: number, y: number) => model.planStyle(x, y);
    let over = '';
    c.rooms.forEach((r, ri) => {
      const p = port && r.chipP ? r.chipP : r.chip;
      const movie = c.movie && r.id === c.movie_room;
      const tag = movie ? 'button' : 'div';
      const action = movie ? 'data-shortcut="movie" title="Movie night"' : `data-room="${ri}"`;
      over += `<${tag} class="rchip" id="rc${ri}" ${action} style="${at(p[0], p[1])}"><div class="n"><ha-icon class="ck" icon="mdi:check"></ha-icon><span class="dot"></span>${esc(r.name)}</div><div class="v" id="rv${ri}"></div></${tag}>`;
    });
    const tv = c.movie && c.movie_pos;
    if (tv) over += `<button class="cinema" data-shortcut="movie" title="Movie night" aria-label="Movie night" style="${at(...tv)}"><ha-icon icon="mdi:movie-open-outline"></ha-icon></button>`;
    fixtures.forEach((x) => {
      const offset = tv && x.f.x === tv[0] && x.f.y === tv[1] ? ' data-backlight' : '';
      over += `<div class="fx" id="fx${x.key}" data-fx="${x.key}"${offset} style="${at(x.f.x, x.f.y)}" title="${esc(x.f.name)}"><ha-icon icon="${esc(x.f.icon || 'mdi:lightbulb')}"></ha-icon></div>`;
    });
    if (c.lock && badges.lock) over += `<div class="bd" id="b-lock" data-more="${esc(c.lock)}" style="${at(...badges.lock)}"><ha-icon icon="mdi:lock"></ha-icon></div>`;
    if (c.washer && badges.washer) over += `<div class="bd" id="b-wash" data-wash="1" style="${at(...badges.washer)}">${washerIcon}</div>`;
    if (c.vacuum && c.vac_dock) over += `<div class="bd" id="b-vac" data-more="${esc(c.vacuum)}" style="${at(...c.vac_dock)}"><ha-icon icon="mdi:robot-vacuum"></ha-icon><span class="lbl" id="b-vac-l"></span></div>`;
    if (c.vacuum && c.vac_dock) over += `<div class="vdot" id="vdot" style="${at(...c.vac_dock)}"><i class="nose"></i><ha-icon icon="mdi:robot-vacuum"></ha-icon></div>`;
    if (c.hot_tub && badges.tub) over += `<div class="bd" id="b-tub" data-more="${esc(c.hot_tub)}" style="${at(...badges.tub)}"><ha-icon icon="mdi:hot-tub"></ha-icon></div>`;
    if (c.smoke && badges.smoke) over += `<div class="bd" id="b-smoke" data-more="${esc(c.smoke)}" style="${at(...((port && badges.smokePortrait) || badges.smoke))}"><ha-icon icon="mdi:smoke-detector-variant"></ha-icon></div>`;
    planEl.innerHTML = `${svg}<div class="over" id="over">${over}</div>`;
    this.addExtras(model);
  }

  /** Adds snow and rain on the balcony, and the speaker. */
  addExtras(model: PlanModel) {
    const sr = this.root;
    const g = sr.querySelector('svg.map > g');
    const over = sr.getElementById('over');
    if (!g || !over) return;
    if (profile.plan.roles.precipitation && PRECIPITATION) g.insertAdjacentHTML('beforeend', `<g id="wxp" class="wxp" clip-path="url(#cl-${profile.plan.roles.precipitation})" pointer-events="none">${PRECIPITATION}</g>`);
    const at = model.config.speaker_pos;
    if (!at || !model.config.player) return;
    const p = model.planPercent(at[0], at[1]);
    over.insertAdjacentHTML(
      'beforeend',
      `<div class="spk" id="spk" data-act="spk" title="Speaker" style="left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%"><ha-icon icon="mdi:speaker"></ha-icon><i class="ring"></i><i class="ring r2"></i><span class="st" id="spk-t"></span></div>`,
    );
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
    const h = model.hass;
    const c = model.config;

    // Lights: buttons, glow on the floor, light strings
    const lamps: ActiveLamp[] = [];
    model.fixtures().forEach((x) => {
      const q = model.fixtureState(x.f);
      const rgb = q.rgb.join(',');
      const btn = sr.getElementById(`fx${x.key}`);
      if (btn) {
        btn.classList.toggle('on', q.on);
        btn.classList.toggle('na', !!q.na);
        btn.style.display = x.f.hide_na && q.na ? 'none' : '';
        btn.style.setProperty('--lc', rgb);
        btn.title = `${x.f.name}${q.on ? ` · ${q.pct}%` : ''}`;
      }
      if (q.on && x.f.r) lamps.push({ key: x.key, f: { x: x.f.x, y: x.f.y, r: x.f.r }, pct: q.pct, rgb: q.rgb });
      const bulbs = sr.getElementById(`st${x.key}`);
      if (bulbs) {
        bulbs.style.display = x.f.hide_na && q.na ? 'none' : '';
        bulbs.classList.toggle('on', q.on);
        bulbs.style.stroke = q.on ? `rgba(${rgb},${(0.55 + (0.45 * q.pct) / 100).toFixed(2)})` : '';
      }
      const halo = sr.getElementById(`sh${x.key}`);
      if (halo) {
        halo.style.display = bulbs ? bulbs.style.display : '';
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
    c.rooms.forEach((r, ri) => {
      const { text, color } = roomLabel(model, r, this.layer);
      const occ = !sensors && model.occupancy(r) === 'occupied';
      const heat = model.heating(r);
      const floor = sr.getElementById(`fl-${ri}`);
      if (floor) {
        floor.style.setProperty('--reading', sensors ? color : '');
        floor.classList.toggle('occ', occ);
        floor.classList.toggle('sel', model.room === ri);
      }
      const chip = sr.getElementById(`rc${ri}`);
      if (chip) {
        chip.classList.toggle('sm', !text);
        chip.classList.toggle('occ', occ);
        chip.classList.toggle('sel', model.room === ri);
      }
      const rad = sr.getElementById(`rd${ri}`);
      if (rad) rad.classList.toggle('heat', heat);
      const val = sr.getElementById(`rv${ri}`);
      if (val) {
        if (val.textContent !== text) val.textContent = text;
        val.style.color = color;
      }
    });

    // Door, lock, curtains, hot tub, smoke, washer, vacuum
    const doorOpen = stateOf(h, c.door) === 'on';
    const door = sr.getElementById('dr-' + profile.plan.frontDoor);
    if (door) door.classList.toggle('door-open', doorOpen);
    const lock = stateOf(h, c.lock);
    const lockBadge = sr.getElementById('b-lock');
    if (lockBadge) {
      lockBadge.className = 'bd ' + (lock === 'locked' ? 'good' : lock === 'jammed' ? 'bad' : isMissing(lock) ? '' : 'warn');
      lockBadge.querySelector('ha-icon')?.setAttribute('icon', lock === 'locked' ? 'mdi:lock' : lock === 'jammed' ? 'mdi:lock-alert' : 'mdi:lock-open-variant');
    }
    (c.curtains || []).forEach((id, ci) => {
      const el = sr.getElementById(`ct${ci}`);
      if (!el) return;
      let pos = parseFloat(String(attrOf(h, id, 'current_position')));
      if (!Number.isFinite(pos)) pos = stateOf(h, id) === 'closed' ? 0 : 100;
      const shut = 0.12 + 0.88 * (1 - pos / 100);
      const line = profile.plan.curtains[ci];
      if (!line) return;
      const [x, y, dx, dy = 0] = line;
      const end = (x + dx * shut).toFixed(1);
      el.setAttribute('d', `M${x} ${y}` + (dy ? `L${end} ${(y + dy * shut).toFixed(1)}` : `H${end}`));
    });
    const tubOn = stateOf(h, c.hot_tub) === 'on';
    const tubBadge = sr.getElementById('b-tub');
    if (tubBadge) tubBadge.className = 'bd ' + (tubOn ? 'hot' : '');
    const tub = sr.getElementById('tub');
    if (tub) tub.classList.toggle('on', tubOn);
    const steam = sr.getElementById('steam');
    if (steam) steam.classList.toggle('on', tubOn);
    const shower = sr.getElementById('shsteam');
    if (shower) {
      const b = bathroomHumidity(h, c.rooms);
      this.loadShowerHistory(h, b.id);
      const k = this.shower.update(b.here, b.rest, b.at, Date.now());
      clearTimeout(this.showerTimer);
      if (this.shower.deadline != null) {
        this.showerTimer = setTimeout(() => {
          if (this.root.host.isConnected) this.refresh();
        }, Math.max(0, this.shower.deadline - Date.now()));
      }
      shower.style.opacity = k ? (0.35 + 0.65 * k).toFixed(2) : '0';
      shower.querySelector('.steam')?.classList.toggle('on', k > 0);
    }
    const smoke = sr.getElementById('b-smoke');
    if (smoke) smoke.className = 'bd ' + (stateOf(h, c.smoke) === 'on' ? 'bad' : stateOf(h, c.smoke) === 'off' ? 'good' : 'warn');
    const { running, w } = model.washerState();
    const wash = sr.getElementById('b-wash');
    if (wash) {
      wash.className = 'bd ' + (running ? 'act' : stateOf(h, c.laundry) === 'on' ? 'wait' : stateOf(h, c.washer) === 'finished' ? 'warn' : '');
      if (w.run !== !!wash.querySelector('.washer')) wash.innerHTML = w.run ? runningWasher : washerIcon;
      wash.title = model.washerText();
    }
    const vac = stateOf(h, c.vacuum);
    const vstatus = stateOf(h, c.vacuum_status);
    const vacBadge = sr.getElementById('b-vac');
    if (vacBadge) {
      const out = vac === 'cleaning' || vac === 'returning' || (/sweep|mop|clean|return/i.test(vstatus) && !/wash|dry/i.test(vstatus));
      vacBadge.className = 'bd ' + (out ? 'act' : vac === 'error' ? 'bad' : '');
    }
    const battery = numberOf(h, c.vacuum_battery);
    const label = sr.getElementById('b-vac-l');
    const text =
      vac === 'cleaning'
        ? vacuumJob(h, c, vstatus) || 'Cleaning'
        : vac === 'error'
          ? 'Error'
          : vac === 'returning'
            ? 'Returning'
            : `${vacuumJob(h, c, vstatus) || stateText(vstatus)}${battery != null ? ` · ${Math.round(battery)}%` : ''}`;
    if (label && label.textContent !== text) label.textContent = text;
    return lamps;
  }

  /** The TV and its light on the floor. */
  drawTv(model: PlanModel) {
    const sr = this.root;
    const tv = sr.querySelector('path.tv');
    const tvOn = (model.config.tv || []).some((id) => ['on', 'playing', 'paused', 'idle'].indexOf(stateOf(model.hass, id)) > -1);
    if (tv) tv.classList.toggle('on', tvOn);
    const movie = model.config.movie;
    if (movie?.plex) {
      const id = activePlex(model.hass, movie.plex, movie.tv ?? model.config.tv?.[0]);
      const playback = id && stateObj(model.hass, movie.snapshot) && stateOf(model.hass, id);
      const glow = playback === 'playing' ? '#69baff' : playback === 'paused' ? '#ffc064' : '';
      const screen = sr.querySelector<SVGPathElement>('path.tv');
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
    const tvLight = sr.getElementById('tvl');
    if (tvLight) tvLight.classList.toggle('on', tvOn);
  }

  /** The speaker on the map (rings while it plays, what plays beside it) and snow or rain on the balcony. */
  drawSpeakerAndWeather(model: PlanModel) {
    const sr = this.root;
    const h = model.hass;
    const c = model.config;
    const spk = sr.getElementById('spk');
    if (spk) {
      const ps = stateOf(h, c.player);
      const a = stateObj(h, c.player)?.attributes || {};
      const playing = ps === 'playing';
      spk.classList.toggle('on', playing);
      spk.classList.toggle('paused', ps === 'paused');
      const label = sr.getElementById('spk-t');
      const text = playing || ps === 'paused' ? [a.media_title, a.media_artist].filter(Boolean).join(' · ') : '';
      if (label) {
        if (label.textContent !== text) label.textContent = text;
        label.style.display = text ? '' : 'none';
      }
      spk.querySelector('ha-icon')?.setAttribute('icon', playing ? 'mdi:speaker-play' : 'mdi:speaker');
    }
    const wxp = sr.getElementById('wxp');
    if (wxp) {
      const w = stateOf(h, c.weather);
      wxp.classList.toggle('snow', /snow/.test(w));
      wxp.classList.toggle('rain', /rain|pour|hail/.test(w));
    }
  }
}
