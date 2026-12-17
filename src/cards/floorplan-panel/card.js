// floorplan-panel-card: the Home Map. The floor plan drawn from HA state (lights, radiators, doors,
// curtains, the hot tub, the vacuum and its track, sunlight and moonlight, motion), the room sheet, the
// laundry popup; the summary header and alert chip; the side panel (music, weather, vacuum button,
// lights); and the music popup. The index.js lists the other files.

import { tempColor } from '../../shared/dial.js';
import { attrOf, isMissing, numberOf, openMoreInfo, stateObj, stateOf, stateText } from '../../shared/ha.js';
import { findLightGroup } from '../../shared/lights.js';
import { ICON_PATHS, musicAssistantPlayers, openLibrary, readPlayer, setVolume, trackTime } from '../../shared/music.js';
import { clamp, oneDecimal } from '../../shared/num.js';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { u } from '../../shared/styles.js';
import { cap, esc, humanize } from '../../shared/text.js';
import { MOP_PHASE, jobName } from '../../shared/vacuum.js';
import { WASHER, readWasher, secondsLeft, timeLeft } from '../../shared/washer.js';
import { subscribeForecast, weatherIcon, weatherName } from '../../shared/weather.js';
import { DEFAULTS, DOWNSTAIRS, HOT_TUB_POWER, OPEN_PLAN, VACUUM_ROOM } from './config.js';
import { closestWith } from './dom.js';
import { VIEW, inPolygon, points } from './geometry.js';
import { fixtureState } from './light.js';
import { moonPosition } from './moon.js';
import { pageHtml } from './page.js';
import {
  DEFS,
  DOORS,
  FURNITURE,
  HOT_TUB,
  PRECIPITATION,
  RADIATOR_GLOW,
  TV_LIGHT,
  WALLS,
  glowGradient,
  ripplesSvg,
  spillMasks,
  sunlightSvg,
  sunOpenings,
} from './plan.js';
import { CSS, laundryOnlyCss } from './styles.js';
import { atDock, toPlan, vacuumBusy } from './vacuum.js';

/** A player button icon (shared music icons); `attrs` go on the svg, e.g. ' id="mu-pp"'. */
const icon = (name, attrs = '') => `<svg${attrs} viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name]}</svg>`;


const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];



export class HomeMap extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._drawn = null; // signature of what was last drawn
    this._openRoom = null; // index of the room whose sheet is open
    this._dragging = false; // a brightness bar is being dragged: don't redraw
    this._portrait = null; // portrait: the plan is turned a quarter
    this._built = false;
    this._pendingTargets = {}; // thermostat targets set here that HA hasn't reported back yet
    this._groups = {}; // light group of each multi-light fixture (null: none)
  }

  setConfig(config) {
    this.config = Object.assign({}, DEFAULTS, config || {});
    this._built = false;
    this._drawn = null;
    if (this._hass) this.hass = this._hass;
  }

  getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: 'full', rows: 12 };
  }

  connectedCallback() {
    if (!this._resizer) this._resizer = new ResizeObserver(() => this._fitPlan());
    this._resizer.observe(this);
    this._clockTimer = setInterval(() => this._drawClock(), 1e4);
  }

  disconnectedCallback() {
    if (this._resizer) this._resizer.disconnect();
    clearInterval(this._clockTimer);
    if (this._forecastStop) this._forecastStop();
    this._forecastStop = null;
    if (this._library) this._library.close();
  }

  set hass(hass) {
    this._hass = hass;
    if (this._laundryCard) this._laundryCard.hass = hass;
    if (this._library) this._library.setHass(hass);
    if (!this.config) return;
    if (!this._built) this._build();
    if (this._dragging) return;
    let sig;
    try {
      sig = this._signature(hass);
    } catch (e) {
      sig = String(Math.random());
    }
    if (sig !== this._drawn) {
      this._drawn = sig;
      try {
        this._draw();
      } catch (e) {
        console.error('floorplan-panel', e);
      }
    }
  }

  get hass() {
    return this._hass;
  }

  _call(domain, service, data) {
    return this._hass ? Promise.resolve(this._hass.callService(domain, service, data || {})).catch((e) => this._toast(e && e.message ? e.message : 'Failed')) : Promise.resolve();
  }

  _moreInfo(entityId) {
    openMoreInfo(this, entityId);
  }

  _toast(text) {
    const el = this.shadowRoot.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('show'), 1800);
  }

  /** Every light fixture: room r (index ri), fixture f (index fi), key "ri-fi". */
  _fixtures() {
    const all = [];
    this.config.rooms.forEach((r, ri) => (r.fixtures || []).forEach((f, fi) => all.push({ r, ri, f, fi, key: `${ri}-${fi}` })));
    return all;
  }

  /** The entities the card shows. */
  _entities() {
    const c = this.config;
    const ids = [
      c.sun,
      c.weather,
      c.outside_temp,
      c.lock,
      c.door,
      c.smoke,
      c.vacuum,
      c.vacuum_status,
      c.vacuum_battery,
      c.washer,
      c.washer_left,
      c.laundry,
      c.player,
      c.hot_tub,
      c.scooter,
      c.vacuum_pos,
      MOP_PHASE,
      c.downstairs || DOWNSTAIRS,
    ].concat(c.curtains || [], c.tv || [], this._speakers());
    c.rooms.forEach((r) => {
      ids.push(r.temp, r.hum, r.climate);
      (r.presence || []).forEach((id) => ids.push(id));
      (r.fixtures || []).forEach((f) => f.ids.forEach((id) => ids.push(id)));
    });
    return ids.filter(Boolean);
  }

  /** What the card shows, as one string: it redraws only when this changes. */
  _signature(hass) {
    const parts = this._entities().map((id) => {
      const st = stateObj(hass, id);
      if (!st) return 'x';
      const a = st.attributes || {};
      return `${st.state}~${a.brightness}~${a.rgb_color}~${a.current_temperature}~${a.temperature}~${a.hvac_action}~${a.current_position}~${a.elevation}~${a.media_title}~${a.shuffle}`;
    });
    parts.push(this._openRoom, this._portrait);
    return parts.join('|');
  }

  /** What to switch for a fixture: its light, or the light group with exactly its lights, else all its lights. */
  _lightTarget(fixture) {
    if (fixture.ids.length === 1) return fixture.ids;
    const key = fixture.ids.slice().sort().join(',');
    if (this._groups[key] === undefined) this._groups[key] = findLightGroup(this._hass, fixture.ids);
    return this._groups[key] ? [this._groups[key]] : fixture.ids;
  }

  _fixtureState(fixture) {
    return fixtureState(this._hass, fixture);
  }

  /** A room's temperature t and humidity hu: from its sensors, else from its thermostat (null when none). */
  _roomTemp(room) {
    const h = this._hass;
    let t = room.temp ? numberOf(h, room.temp) : null;
    let hu = room.hum ? numberOf(h, room.hum) : null;
    if (t == null && room.climate) {
      const v = parseFloat(attrOf(h, room.climate, 'current_temperature'));
      if (Number.isFinite(v)) t = v;
    }
    if (hu == null && room.climate) {
      const v = parseFloat(attrOf(h, room.climate, 'current_humidity'));
      if (Number.isFinite(v)) hu = v;
    }
    return { t, hu };
  }

  _heating(room) {
    return !!room.climate && attrOf(this._hass, room.climate, 'hvac_action') === 'heating';
  }

  _occupied(room) {
    return (room.presence || []).some((id) => stateOf(this._hass, id) === 'on');
  }

  /** Plan x, y as [left, top] in % of the plan box (turned in portrait). */
  _planPercent(x, y) {
    const fx = (x - VIEW.x) / VIEW.w;
    const fy = (y - VIEW.y) / VIEW.h;
    return this._portrait ? [100 * fy, 100 * (1 - fx)] : [100 * fx, 100 * fy];
  }

  _planStyle(x, y) {
    const p = this._planPercent(x, y);
    return `left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%`;
  }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `<style>${CSS}</style>${pageHtml(this.config)}`;
    this._wireMap();
    this._wireMusic();
    this._wireRail();
    this.classList.add('v2'); // the CSS lays the page out under .v2
    this._fitPlan(true);
  }

  /** Sizes the plan to the stage; rebuilds it when the screen turns between landscape and portrait. */
  _fitPlan(force) {
    const sr = this.shadowRoot;
    const stage = sr.getElementById('stage');
    const plan = sr.getElementById('plan');
    if (!stage || !plan) return;
    let box = this.getBoundingClientRect();
    const port = Math.min(box.height, window.innerHeight) > 1.05 * box.width;
    if (port) {
      // phone: the map fills the screen below the header, the side panel comes below it
      const hh = parseFloat(getComputedStyle(this).getPropertyValue('--header-height')) || 0;
      const stH = `${Math.max(240, Math.round(window.innerHeight - hh - (stage.getBoundingClientRect().top - box.top) - 12))}px`;
      if (this.style.getPropertyValue('--stH') !== stH) {
        this.style.setProperty('--stH', stH);
        box = this.getBoundingClientRect();
      }
    }
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    if (!w || !h) return;
    const pw = port ? VIEW.h : VIEW.w;
    const ph = port ? VIEW.w : VIEW.h;
    const k = Math.min(w / pw, h / ph);
    plan.style.width = pw * k + 'px';
    plan.style.height = ph * k + 'px';
    this.style.setProperty('--k', k.toFixed(4));
    if (port !== this._portrait || force) {
      this._portrait = port;
      this._buildPlan();
      this._drawn = null;
      if (this._hass) this.hass = this._hass;
      requestAnimationFrame(() => this._fitPlan());
    }
  }

  _buildPlan() {
    const sr = this.shadowRoot;
    const planEl = sr.getElementById('plan');
    const c = this.config;
    const viewBox = this._portrait ? `0 0 ${VIEW.h} ${VIEW.w}` : `0 0 ${VIEW.w} ${VIEW.h}`;
    const turn = this._portrait ? `translate(0 ${VIEW.w}) rotate(-90) translate(${-VIEW.x} ${-VIEW.y})` : `translate(${-VIEW.x} ${-VIEW.y})`;
    const isOpen = (r) => OPEN_PLAN.indexOf(r.id) > -1;
    sr.host.classList.toggle('isport', !!this._portrait);
    const fixtures = this._fixtures();
    let defs = `${DEFS}<clipPath id="cl-open">${c.rooms
      .filter(isOpen)
      .map((r) => `<polygon points="${points(r.poly)}"/>`)
      .join('')}</clipPath>`;
    c.rooms.forEach((r) => {
      if (!isOpen(r)) defs += `<clipPath id="cl-${r.id}"><polygon points="${points(r.poly)}"/></clipPath>`;
    });
    defs += spillMasks(c.rooms);
    fixtures.forEach((x) => {
      defs += glowGradient(x.key);
    });
    const floors = c.rooms.map((r, ri) => `<polygon class="floor" id="fl-${ri}" data-room="${ri}" points="${points(r.poly)}"/>`).join('');
    const glows = c.rooms
      .map(
        (r, ri) =>
          `<g class="glow" mask="url(#mk-${isOpen(r) ? 'open' : r.id})">${(r.fixtures || [])
            .map((f, fi) => (f.r ? `<circle id="gl${ri}-${fi}" cx="${f.x}" cy="${f.y}" r="${f.r}" fill="url(#g${ri}-${fi})" opacity="0"/>` : ''))
            .join('')}</g>`,
      )
      .join('');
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
    this._openings = sunOpenings(c.rooms);
    const svg =
      `<svg class="map" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs><g transform="${turn}">` +
      `${floors}${glows}${sunlightSvg(this._openings)}${ripplesSvg(c.rooms)}${TV_LIGHT}` +
      `<g pointer-events="none">${FURNITURE}${HOT_TUB}${radiators}${strings}<path class="vtrail" id="vtrail" d=""/></g>` +
      `${WALLS}<g pointer-events="none">${doors}</g>${curtains}</g></svg>`;

    // On top of the plan: room chips, light buttons and badges.
    let over = '';
    c.rooms.forEach((r, ri) => {
      const small = !r.temp && !r.climate && r.id !== 'laundry';
      const at = this._portrait && r.chipP ? r.chipP : r.chip;
      over += `<div class="rchip${small ? ' sm' : ''}" id="rc${ri}" data-room="${ri}" style="${this._planStyle(at[0], at[1])}"><div class="n"><span class="dot"></span>${esc(r.name)}</div>${small ? '' : `<div class="v" id="rv${ri}"></div>`}</div>`;
    });
    fixtures.forEach((x) => {
      over += `<div class="fx" id="fx${x.key}" data-fx="${x.key}" style="${this._planStyle(x.f.x, x.f.y)}" title="${esc(x.f.name)}"><ha-icon icon="${esc(x.f.icon || 'mdi:lightbulb')}"></ha-icon></div>`;
    });
    over += `<div class="bd" id="b-lock" data-more="${esc(c.lock)}" style="${this._planStyle(500, 125)}"><ha-icon icon="mdi:lock"></ha-icon></div>`;
    over += `<div class="bd" id="b-wash" data-wash="1" style="${this._planStyle(158, 202)}"><ha-icon icon="mdi:washing-machine"></ha-icon></div>`;
    over += `<div class="bd" id="b-vac" data-more="${esc(c.vacuum)}" style="${this._planStyle(356, 238)}"><ha-icon icon="mdi:robot-vacuum"></ha-icon><span class="lbl" id="b-vac-l"></span></div>`;
    over += `<div class="vdot" id="vdot" style="${this._planStyle(356, 238)}"><i class="nose"></i><ha-icon icon="mdi:robot-vacuum"></ha-icon></div>`;
    over += `<div class="bd" id="b-tub" data-more="${esc(c.hot_tub)}" style="${this._planStyle(1140, 833)}"><ha-icon icon="mdi:hot-tub"></ha-icon></div>`;
    over += `<div class="bd" id="b-smoke" data-more="${esc(c.smoke)}" style="${this._planStyle(this._portrait ? 700 : 655, this._portrait ? 352 : 306)}"><ha-icon icon="mdi:smoke-detector-variant"></ha-icon></div>`;
    planEl.innerHTML = `${svg}<div class="over" id="over">${over}</div>`;
    this._addExtras();
  }

  /** Taps on the map: hold the washer = laundry emptied, hold a light = its details, drag a brightness bar. */
  _wireMap() {
    const sr = this.shadowRoot;
    const up = (el, attr) => closestWith(sr, el, attr);
    sr.addEventListener('pointerdown', (ev) => {
      if (up(ev.target, 'data-wash')) {
        this._heldDown = false;
        clearTimeout(this._holdTimer);
        this._holdTimer = setTimeout(() => {
          this._heldDown = true;
          const laundry = this._hass && this._hass.states[this.config.laundry];
          if (laundry && laundry.state === 'on') {
            this._call('input_boolean', 'turn_off', { entity_id: this.config.laundry });
            this._toast('Marked as emptied');
          } else this._toast('No laundry waiting');
        }, 600);
        return;
      }
      const fx = up(ev.target, 'data-fx');
      const bar = up(ev.target, 'data-bar');
      if (bar) this._dragBar(ev, bar);
      else if (fx) {
        this._heldDown = false;
        clearTimeout(this._holdTimer);
        this._holdTimer = setTimeout(() => {
          this._heldDown = true;
          const x = this._fixtureByKey(fx.getAttribute('data-fx'));
          if (x) this._moreInfo(this._lightTarget(x.f)[0]);
        }, 550);
      }
    });
    const stop = () => clearTimeout(this._holdTimer);
    sr.addEventListener('pointerup', stop);
    sr.addEventListener('pointercancel', stop);
    sr.addEventListener('pointerleave', stop);
    sr.addEventListener('click', (ev) => {
      const t = ev.target;
      const act = up(t, 'data-act');
      if (act) {
        this._action(act);
        return;
      }
      const fx = up(t, 'data-fx');
      if (fx) {
        if (this._heldDown) {
          this._heldDown = false;
          return;
        }
        const x = this._fixtureByKey(fx.getAttribute('data-fx'));
        if (x) this._toggleFixture(x.f);
        return;
      }
      const cover = up(t, 'data-cover');
      if (cover) {
        this._toggleCover(this.config.curtains[+cover.getAttribute('data-cover')]);
        return;
      }
      const toggle = up(t, 'data-toggle');
      if (toggle) {
        const id = toggle.getAttribute('data-toggle');
        this._call('switch', 'toggle', { entity_id: id });
        this._toast(`${attrOf(this._hass, id, 'friendly_name') || id} ${stateOf(this._hass, id) === 'on' ? 'off' : 'on'}`);
        return;
      }
      if (t.id === 'wpop') {
        this._laundryPopup(false);
        return;
      }
      if (up(t, 'data-wash')) {
        if (this._heldDown) {
          this._heldDown = false;
          return;
        }
        this._laundryPopup(true);
        return;
      }
      const more = up(t, 'data-more');
      if (more) {
        this._moreInfo(more.getAttribute('data-more'));
        return;
      }
      const room = up(t, 'data-room');
      if (room) {
        const ri = +room.getAttribute('data-room');
        if (this.config.rooms[ri].id === 'laundry') {
          this._laundryPopup(true);
          return;
        }
        this._openRoom = this._openRoom === ri ? null : ri;
        this._drawn = null;
        this.hass = this._hass;
        return;
      }
    });
  }

  /** Opens (or closes) the laundry popup: the overview card showing only its laundry section. */
  _laundryPopup(open) {
    const sr = this.shadowRoot;
    const pop = sr.getElementById('wpop');
    const box = sr.getElementById('wbox');
    if (this._laundryCard) {
      if (this._laundryCard.parentNode) this._laundryCard.parentNode.removeChild(this._laundryCard);
      this._laundryCard = null;
    }
    if (!open) {
      pop.classList.remove('open');
      return;
    }
    if (!customElements.get('overview-panel-card')) {
      this._moreInfo(this.config.washer);
      return;
    }
    const card = document.createElement('overview-panel-card');
    card.setConfig({});
    box.appendChild(card);
    this._laundryCard = card;
    card.hass = this._hass;
    const restyle = () => {
      if (card.shadowRoot && !card.shadowRoot.getElementById('fpw')) {
        const style = document.createElement('style');
        style.id = 'fpw';
        style.textContent = laundryOnlyCss;
        card.shadowRoot.appendChild(style);
      }
    };
    restyle();
    setTimeout(restyle, 60);
    pop.classList.add('open');
    this._placePopup(pop);
  }

  /** Moves the vacuum dot to the robot's position (hidden at the dock) and marks the room it is in. */
  _moveVacuum() {
    const h = this._hass;
    const c = this.config;
    const sr = this.shadowRoot;
    const pos = stateObj(h, c.vacuum_pos);
    let pt = null;
    const charger = stateObj(h, c.charger_pos);
    const cx = charger ? parseFloat(charger.attributes.x) : NaN;
    const cy = charger ? parseFloat(charger.attributes.y) : NaN;
    if (pos && !atDock(parseFloat(pos.attributes.x), parseFloat(pos.attributes.y), cx, cy)) {
      const vx = parseFloat(pos.attributes.x);
      const vy = parseFloat(pos.attributes.y);
      if (Number.isFinite(vx) && Number.isFinite(vy) && c.vac_tf) pt = toPlan(c.vac_tf, vx, vy);
    }
    this._vacuumPoint = pt;
    const dot = sr.getElementById('vdot');
    const at = pt || c.vac_dock || [356, 238];
    const p = this._planPercent(at[0], at[1]);
    if (dot) {
      dot.classList.toggle('on', !!pt);
      dot.style.left = p[0].toFixed(3) + '%';
      dot.style.top = p[1].toFixed(3) + '%';
    }
    c.rooms.forEach((r, ri) => {
      const floor = sr.getElementById('fl-' + ri);
      if (floor) floor.classList.toggle('vac', !!pt && inPolygon(pt, r.poly));
    });
    this._loadVacuumTrack(pos, cx, cy, pt);
  }

  /** Sunlight (from sun.sun) or moonlight falling through the windows, dimmed by cloud. North is up. */
  _drawSunlight() {
    const h = this._hass;
    const c = this.config;
    const sr = this.shadowRoot;
    const openings = this._openings;
    if (!openings) return;
    const a = (h.states[c.sun] || {}).attributes || {};
    let az = +a.azimuth;
    let el = +a.elevation;
    const w = String((h.states[c.weather] || {}).state || '');
    const clear = /sunny|clear/.test(w) ? 1 : /partly/.test(w) ? 0.55 : /rain|snow|pour|hail|lightning/.test(w) ? 0.08 : /fog|cloudy/.test(w) ? 0.12 : 0.35;
    let k = 0;
    let col = '#ffc77d';
    if (el > 0) {
      k = Math.min(1, el / 6) * 0.5 * clear;
      col = el < 12 ? '#ffc77d' : '#fff1cf';
    } else if (!(el > -6) && h.config && h.config.latitude != null) {
      const m = moonPosition(Date.now(), h.config.latitude, h.config.longitude);
      if (m.alt > 0) {
        az = m.az;
        el = m.alt;
        k = Math.min(1, m.alt / 8) * m.frac * 0.26 * clear;
        col = '#b4cdff';
      }
    }
    const key = k > 0.004 ? `${Math.round(az)}|${Math.round(el * 2)}|${k.toFixed(3)}|${col}` : 'off';
    const g = sr.getElementById('sunp');
    if (!g || g._k === key) return;
    g._k = key;
    const sx = Math.sin((az * Math.PI) / 180); // toward the sun
    const sy = -Math.cos((az * Math.PI) / 180);
    const t = Math.tan((Math.max(el, 1) * Math.PI) / 180);
    const U = 85; // about 85 plan units per metre
    openings.forEach((o, i) => {
      const patch = sr.getElementById(`sp${i}`);
      const grad = sr.getElementById(`sg${i}`);
      if (!patch || !grad) return;
      const f = k > 0.004 ? sx * o.nx + sy * o.ny : 0;
      if (f <= 0.05 || !o.clip) {
        patch.setAttribute('points', '');
        return;
      }
      // window head ~2.1 m, sill ~0.5 m
      const L2 = Math.min(o.bal ? 700 : 560, (2.1 / t) * U);
      const L1 = o.bal ? 0 : Math.min(L2 * 0.15, (0.5 / t) * U);
      const dx = -sx;
      const dy = -sy;
      const mx = (o.x1 + o.x2) / 2;
      const my = (o.y1 + o.y2) / 2;
      patch.setAttribute(
        'points',
        [
          [o.x1 + dx * L1, o.y1 + dy * L1],
          [o.x2 + dx * L1, o.y2 + dy * L1],
          [o.x2 + dx * L2, o.y2 + dy * L2],
          [o.x1 + dx * L2, o.y1 + dy * L2],
        ]
          .map((q) => `${q[0].toFixed(1)},${q[1].toFixed(1)}`)
          .join(' '),
      );
      grad.setAttribute('x1', mx + dx * L1);
      grad.setAttribute('y1', my + dy * L1);
      grad.setAttribute('x2', mx + dx * L2);
      grad.setAttribute('y2', my + dy * L2);
      const op = Math.min(1, k * (0.4 + 0.6 * f) * (o.bal ? 0.6 : 1));
      const stops = grad.children;
      [op, op * 0.6, 0].forEach((v, j) => {
        stops[j].setAttribute('stop-color', col);
        stops[j].setAttribute('stop-opacity', v.toFixed(3));
      });
    });
  }

  /** One soft ripple when a room's motion or presence sensor turns on (timed from HA's last_changed). */
  _drawRipples() {
    const h = this._hass;
    const sr = this.shadowRoot;
    const now = Date.now();
    this.config.rooms.forEach((r, ri) => {
      const el = sr.getElementById(`rp${ri}`);
      if (!el) return;
      let T = 0;
      (r.presence || []).forEach((id) => {
        const s = h.states[id];
        if (s && s.state === 'on') {
          const t = Date.parse(s.last_changed);
          if (t > T) T = t;
        }
      });
      if (!T || el._t === T) return;
      el._t = T;
      if (Math.abs(now - T) > 1e4) return;
      el.classList.remove('go');
      el.getBoundingClientRect();
      el.classList.add('go');
    });
  }

  /** Fetches the vacuum's track of the last 3 hours from HA's history (once per position update), then draws it. */
  _loadVacuumTrack(pos, cx, cy, pt) {
    const c = this.config;
    const tf = c.vac_tf;
    const key = pos ? pos.last_updated : '';
    if (pos && tf && this._hass.callWS && this._vacuumTrackKey !== key) {
      this._vacuumTrackKey = key;
      this._hass
        .callWS({
          type: 'history/history_during_period',
          start_time: new Date(Date.now() - 108e5).toISOString(),
          entity_ids: [c.vacuum_pos],
          minimal_response: true,
          no_attributes: true,
          significant_changes_only: false,
        })
        .then((r) => {
          // [time, plan point or null while at the dock]
          this._vacuumTrack = ((r && r[c.vacuum_pos]) || [])
            .map((o) => {
              let j;
              try {
                j = JSON.parse(o.s);
              } catch (err) {
                return null;
              }
              const x = +j.x;
              const y = +j.y;
              if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
              return [1e3 * o.lu, atDock(x, y, cx, cy) ? null : toPlan(tf, x, y)];
            })
            .filter(Boolean);
          this._drawVacuumTrack(this._vacuumPoint);
        })
        .catch(() => {});
    }
    this._drawVacuumTrack(pt);
  }

  /**
   * Draws the track of the current clean and turns the dot toward where it is heading. A stay of more than
   * 15 min at the dock starts a new track; after a clean the track fades out over 90 s.
   */
  _drawVacuumTrack(pt) {
    const sr = this.shadowRoot;
    const path = sr.getElementById('vtrail');
    const dot = sr.getElementById('vdot');
    const now = Date.now();
    let run = [];
    let docked = 0; // when the current stay at the dock began (0: out)
    for (const [tm, p] of this._vacuumTrack || []) {
      if (p) {
        if (docked && tm - docked > 9e5) run = [];
        docked = 0;
        run.push(p);
      } else if (run.length && !docked) docked = tm;
    }
    if (pt) {
      if (docked && now - docked > 9e5) run = [];
      const q = run[run.length - 1];
      if (!q || Math.hypot(q[0] - pt[0], q[1] - pt[1]) > 5) run = run.concat([pt]);
    }
    const mid = /multitask/i.test(String(stateOf(this._hass, this.config.vacuum_status)));
    const on = !!pt || (mid && run.length > 0);
    const age = docked ? now - docked : Infinity;
    const op = on ? 1 : age < 9e4 ? 1 - age / 9e4 : 0;
    if (path) {
      path.setAttribute('d', op > 0 && run.length > 1 ? 'M' + run.map((q) => q[0].toFixed(0) + ' ' + q[1].toFixed(0)).join('L') : '');
      const k = on ? 'on' : op > 0 ? String(docked) : 'off';
      if (path._k !== k) {
        path._k = k;
        path.style.transition = 'none';
        path.style.opacity = op;
        path.getBoundingClientRect();
        if (!on && op > 0) {
          path.style.transition = 'opacity ' + ((9e4 - age) / 1e3).toFixed(1) + 's linear';
          path.style.opacity = 0;
        }
      }
    }
    if (dot) {
      const n = run.length;
      if (pt && n > 1) {
        const s0 = run[n - 2];
        const s1 = run[n - 1];
        let dx = s1[0] - s0[0];
        let dy = s1[1] - s0[1];
        if (Math.hypot(dx, dy) > 4) {
          if (this._portrait) {
            const t = dx;
            dx = dy;
            dy = -t;
          }
          dot.style.setProperty('--h', ((180 * Math.atan2(dy, dx)) / Math.PI + 90).toFixed(0) + 'deg');
          dot.classList.add('hd');
        }
      }
      if (!pt) dot.classList.remove('hd');
    }
  }

  /** Header and sheet buttons that act right away; true when `el` was one of them. */
  _quickAction(el) {
    const act = el.getAttribute('data-act');
    const c = this.config;
    if (act === 'night') {
      this._call('script', 'turn_on', { entity_id: c.goodnight });
      this._toast('Goodnight');
      return true;
    }
    if (act === 'spk') {
      this._call('media_player', 'media_play_pause', { entity_id: c.player });
      return true;
    }
    if (act === 'cleanroom') {
      const id = el.getAttribute('data-id');
      const name = el.getAttribute('data-n');
      this._call('xiaomi_miot', 'call_action', { entity_id: c.vacuum, siid: 2, aiid: 16, params: [String(id)] });
      this._toast(`Vacuum heading to ${name.toLowerCase()}`);
      this._drawn = null;
      this.hass = this._hass;
      return true;
    }
    if (act === 'vacreturn') {
      this._call('vacuum', 'return_to_base', { entity_id: c.vacuum });
      this._toast('Vacuum going home');
      this._drawn = null;
      this.hass = this._hass;
      return true;
    }
    return false;
  }

  /** The vacuum's status in words (jobName), or null for a status that needs no explaining. */
  _vacuumJob(status) {
    const vs = this._hass.states[this.config.vacuum];
    const type = vs ? Number(vs.attributes['vacuum.sweep_mop_type']) : 0;
    const mopPhase = (this._hass.states[MOP_PHASE] || {}).state === 'on';
    return jobName(status || '', type, mopPhase);
  }

  /** The room sheet's "Clean this room" section: send the vacuum there, or home when it is cleaning there. */
  _cleanSection(room) {
    const id = (this.config.vac_rooms || {})[room.id];
    if (id == null) return '';
    const h = this._hass;
    const c = this.config;
    const vs = h.states[c.vacuum];
    const ss = h.states[c.vacuum_status];
    const busy = vacuumBusy(vs ? vs.state : '', ss ? String(ss.state) : '');
    const pt = this._vacuumPoint;
    const here = busy && !!pt && inPolygon(pt, room.poly);
    return `<div class="sec"><div class="h">Clean this room</div><div class="kv"><div class="k"><ha-icon icon="mdi:robot-vacuum"></ha-icon>${here ? 'Cleaning here now' : 'Vacuum this room'}</div><div class="btns"><button class="btn ${here ? 'on' : ''}" data-act="${here ? 'vacreturn' : 'cleanroom'}" data-id="${id}" data-n="${room.name}">${here ? 'Return' : 'Clean'}</button></div></div></div>`;
  }

  /** Adds snow and rain on the balcony, and the speaker. */
  _addExtras() {
    const sr = this.shadowRoot;
    const g = sr.querySelector('svg.map > g');
    const over = sr.getElementById('over');
    if (!g || !over) return;
    g.insertAdjacentHTML('beforeend', `<g id="wxp" class="wxp" clip-path="url(#cl-balcony)" pointer-events="none">${PRECIPITATION}</g>`);
    const at = this.config.speaker_pos || [600, 468];
    const p = this._planPercent(at[0], at[1]);
    over.insertAdjacentHTML(
      'beforeend',
      `<div class="spk" id="spk" data-act="spk" title="Speaker" style="left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%"><ha-icon icon="mdi:speaker"></ha-icon><i class="ring"></i><i class="ring r2"></i><span class="st" id="spk-t"></span></div>`,
    );
  }

  /** TV light, sun and moon, ripples, the UI parts, the speaker and the balcony weather. */
  _drawExtras() {
    const sr = this.shadowRoot;
    const h = this._hass;
    const c = this.config;
    const tv = sr.querySelector('path.tv');
    const tvOn = (c.tv || []).some((id) => ['on', 'playing', 'paused', 'idle'].indexOf(stateOf(h, id)) > -1);
    if (tv) tv.classList.toggle('on', tvOn);
    const tvLight = sr.getElementById('tvl');
    if (tvLight) tvLight.classList.toggle('on', tvOn);
    this._drawSunlight();
    this._drawRipples();
    this._drawMusicPopup();
    this._drawHeader();
    this._drawRail();
    const spk = sr.getElementById('spk');
    if (spk) {
      const ps = stateOf(h, c.player);
      const a = (h.states[c.player] || {}).attributes || {};
      const playing = ps === 'playing';
      spk.classList.toggle('on', playing);
      spk.classList.toggle('paused', ps === 'paused');
      const label = sr.getElementById('spk-t');
      const text = playing || ps === 'paused' ? [a.media_title, a.media_artist].filter(Boolean).join(' · ') : '';
      if (label) {
        if (label.textContent !== text) label.textContent = text;
        label.style.display = text ? '' : 'none';
      }
      spk.querySelector('ha-icon').setAttribute('icon', playing ? 'mdi:speaker-play' : 'mdi:speaker');
    }
    const wxp = sr.getElementById('wxp');
    if (wxp) {
      const w = stateOf(h, c.weather);
      wxp.classList.toggle('snow', /snow/.test(w));
      wxp.classList.toggle('rain', /rain|pour|hail/.test(w));
    }
  }

  _fixtureByKey(key) {
    return this._fixtures().find((x) => x.key === key);
  }

  _toggleFixture(fixture) {
    const q = this._fixtureState(fixture);
    if (q.na) this._toast(`${fixture.name} is offline`);
    else this._call('light', q.on ? 'turn_off' : 'turn_on', { entity_id: this._lightTarget(fixture) });
  }

  _toggleCover(id) {
    const pos = attrOf(this._hass, id, 'current_position');
    const open = pos != null ? pos > 50 : stateOf(this._hass, id) === 'open';
    this._call('cover', open ? 'close_cover' : 'open_cover', { entity_id: id });
    this._toast(open ? 'Closing curtain' : 'Opening curtain');
  }

  /** Every light on the map off. */
  _allOff() {
    const ids = [];
    this._fixtures().forEach((x) =>
      x.f.ids.forEach((id) => {
        if (stateOf(this._hass, id) === 'on') ids.push(id);
      }),
    );
    if (ids.length) this._call('light', 'turn_off', { entity_id: ids });
    this._toast(ids.length ? 'All lights off' : 'Already dark');
  }

  /** A data-act button: header buttons, and in the room sheet thermostat, lights, scenes and buttons. */
  _action(el) {
    if (this._quickAction(el)) return;
    const act = el.getAttribute('data-act');
    const h = this._hass;
    const room = this._openRoom != null ? this.config.rooms[this._openRoom] : null;
    if (act === 'wclose') {
      this._laundryPopup(false);
      return;
    }
    if (act === 'close') {
      this._openRoom = null;
      this._drawn = null;
      this.hass = h;
      return;
    }
    if (act === 'tg') {
      const x = this._fixtureByKey(el.getAttribute('data-k'));
      if (x) this._toggleFixture(x.f);
      return;
    }
    if (act === 'scene') {
      this._call('scene', 'turn_on', { entity_id: el.getAttribute('data-e') });
      this._toast(el.textContent.trim());
      return;
    }
    if (act === 'temp' && room && room.climate) {
      // one step up or down; sent to HA once the taps stop
      const step = parseFloat(attrOf(h, room.climate, 'target_temp_step')) || 0.5;
      const current = this._pendingTargets[room.climate] != null ? this._pendingTargets[room.climate] : parseFloat(attrOf(h, room.climate, 'temperature'));
      if (!Number.isFinite(current)) return;
      const min = parseFloat(attrOf(h, room.climate, 'min_temp')) || 5;
      const max = parseFloat(attrOf(h, room.climate, 'max_temp')) || 30;
      const target = clamp(Math.round((current + step * +el.getAttribute('data-d')) / step) * step, min, max);
      this._pendingTargets[room.climate] = target;
      const val = this.shadowRoot.getElementById('tgt-v');
      if (val) val.textContent = `${oneDecimal(target)}°`;
      clearTimeout(this._targetTimer);
      const id = room.climate;
      this._targetTimer = setTimeout(() => {
        this._call('climate', 'set_temperature', { entity_id: id, temperature: target }).then(() =>
          setTimeout(() => {
            delete this._pendingTargets[id];
          }, 4e3),
        );
      }, 900);
      return;
    }
    if (act === 'mode' && room && room.climate) this._call('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: el.getAttribute('data-m') });
    else if (act === 'svc') {
      const [domain, service] = el.getAttribute('data-s').split('.');
      this._call(domain, service, { entity_id: el.getAttribute('data-e') });
    } else if (act === 'more') this._moreInfo(el.getAttribute('data-e'));
  }

  /** Drag on a brightness bar in the room sheet; sets the light when let go (under 2 % = off). */
  _dragBar(ev, bar) {
    const x = this._fixtureByKey(bar.getAttribute('data-bar'));
    if (!x) return;
    ev.preventDefault();
    this._dragging = true;
    bar.classList.add('drag');
    bar.classList.remove('off');
    try {
      bar.setPointerCapture(ev.pointerId);
    } catch (e) {
      /* the pointer is gone already */
    }
    const box = bar.getBoundingClientRect();
    let pct = 0;
    const label = this.shadowRoot.getElementById(`pc${x.key}`);
    const show = (e) => {
      pct = Math.round(100 * clamp((e.clientX - box.left) / box.width, 0, 1));
      bar.style.setProperty('--p', `${pct}%`);
      if (label) label.textContent = pct ? `${pct}%` : 'Off';
    };
    show(ev);
    const move = (e) => show(e);
    const end = () => {
      bar.removeEventListener('pointermove', move);
      bar.removeEventListener('pointerup', end);
      bar.removeEventListener('pointercancel', end);
      bar.classList.remove('drag');
      const target = this._lightTarget(x.f);
      const done = pct < 2 ? this._call('light', 'turn_off', { entity_id: target }) : this._call('light', 'turn_on', { entity_id: target, brightness_pct: pct });
      Promise.resolve(done).then(() =>
        setTimeout(() => {
          this._dragging = false;
          this._drawn = null;
          this.hass = this._hass;
        }, 700),
      );
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }

  _drawClock() {
    const sr = this.shadowRoot;
    const el = sr.getElementById('time');
    if (!el) return;
    const tz = this.config.time_zone;
    const now = new Date();
    try {
      el.textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
      sr.getElementById('date').textContent = now.toLocaleDateString('en-GB', { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz });
    } catch (e) {
      el.textContent = now.toTimeString().slice(0, 5);
    }
  }

  _background() {
    return skyGradient(skyPhase(attrOf(this._hass, this.config.sun, 'elevation')));
  }

  _setText(id, text) {
    const el = this.shadowRoot.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  }

  /** Draws everything from the current HA state. */
  _draw() {
    const sr = this.shadowRoot;
    const h = this._hass;
    const c = this.config;
    if (!sr.getElementById('over')) return;
    sr.getElementById('bg').style.background = this._background();
    this._drawClock();
    sr.host.classList.toggle('alarmon', stateOf(h, c.smoke) === 'on');

    // Lights: buttons, glow on the floor, light strings
    this._fixtures().forEach((x) => {
      const q = this._fixtureState(x.f);
      const rgb = q.rgb.join(',');
      const btn = sr.getElementById(`fx${x.key}`);
      if (btn) {
        btn.classList.toggle('on', q.on);
        btn.classList.toggle('na', !!q.na);
        btn.style.display = x.f.hide_na && q.na ? 'none' : '';
        btn.style.setProperty('--lc', rgb);
        btn.title = `${x.f.name}${q.on ? ` · ${q.pct}%` : ''}`;
      }
      const grad = sr.getElementById(`g${x.key}`);
      if (grad) grad.querySelectorAll('stop').forEach((s) => s.setAttribute('stop-color', `rgb(${rgb})`));
      const glow = sr.getElementById(`gl${x.key}`);
      if (glow) {
        glow.setAttribute('opacity', q.on ? (0.35 + (q.pct / 100) * 0.65).toFixed(2) : '0');
        glow.setAttribute('r', String(Math.round(x.f.r * (q.on ? 0.7 + (q.pct / 100) * 0.3 : 0.5))));
      }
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

    // Rooms: presence, open sheet, radiators, temperature chips
    c.rooms.forEach((r, ri) => {
      const occ = this._occupied(r);
      const heat = this._heating(r);
      const floor = sr.getElementById(`fl-${ri}`);
      if (floor) {
        floor.classList.toggle('occ', occ);
        floor.classList.toggle('sel', this._openRoom === ri);
      }
      const chip = sr.getElementById(`rc${ri}`);
      if (chip) {
        chip.classList.toggle('occ', occ);
        chip.classList.toggle('sel', this._openRoom === ri);
      }
      const rad = sr.getElementById(`rd${ri}`);
      if (rad) rad.classList.toggle('heat', heat);
      const val = sr.getElementById(`rv${ri}`);
      if (val) {
        let text = '';
        if (r.id === 'laundry') text = this._washerText();
        else {
          const rt = this._roomTemp(r);
          text = `${oneDecimal(rt.t)}°${rt.hu != null ? ` · ${Math.round(rt.hu)}%` : ''}`;
        }
        if (val.textContent !== text) val.textContent = text;
        if (r.id !== 'laundry') {
          const rt = this._roomTemp(r);
          val.style.color = rt.t != null ? tempColor(rt.t) : '';
        }
      }
    });

    // Door, lock, curtains, scooter, hot tub, smoke, washer, vacuum
    const doorOpen = stateOf(h, c.door) === 'on';
    const door = sr.getElementById('dr-front');
    if (door) door.classList.toggle('door-open', doorOpen);
    const lock = stateOf(h, c.lock);
    const lockBadge = sr.getElementById('b-lock');
    if (lockBadge) {
      lockBadge.className = 'bd ' + (lock === 'locked' ? 'good' : lock === 'jammed' ? 'bad' : isMissing(lock) ? '' : 'warn');
      lockBadge.querySelector('ha-icon').setAttribute('icon', lock === 'locked' ? 'mdi:lock' : lock === 'jammed' ? 'mdi:lock-alert' : 'mdi:lock-open-variant');
    }
    (c.curtains || []).forEach((id, ci) => {
      const el = sr.getElementById(`ct${ci}`);
      if (!el) return;
      let pos = parseFloat(attrOf(h, id, 'current_position'));
      if (!Number.isFinite(pos)) pos = stateOf(h, id) === 'closed' ? 0 : 100;
      const shut = 0.12 + 0.88 * (1 - pos / 100);
      el.setAttribute('d', ci === 0 ? `M962 716H${(962 + 130 * shut).toFixed(1)}` : `M1218 716H${(1218 - 130 * shut).toFixed(1)}`);
    });
    const scooter = sr.getElementById('b-scoot');
    if (scooter) scooter.className = 'bd ' + (stateOf(h, c.scooter) === 'on' ? 'act' : '');
    const tubOn = stateOf(h, c.hot_tub) === 'on';
    const tubBadge = sr.getElementById('b-tub');
    if (tubBadge) tubBadge.className = 'bd ' + (tubOn ? 'hot' : '');
    const tub = sr.getElementById('tub');
    if (tub) tub.classList.toggle('on', tubOn);
    const steam = sr.getElementById('steam');
    if (steam) steam.classList.toggle('on', tubOn);
    const smoke = sr.getElementById('b-smoke');
    if (smoke) smoke.className = 'bd ' + (stateOf(h, c.smoke) === 'on' ? 'bad' : 'good');
    const running = this._washerState().running;
    const wash = sr.getElementById('b-wash');
    if (wash) wash.className = 'bd ' + (running ? 'act spin' : stateOf(h, c.laundry) === 'on' ? 'wait' : stateOf(h, c.washer) === 'finished' ? 'warn' : '');
    const vac = stateOf(h, c.vacuum);
    const vstatus = stateOf(h, c.vacuum_status);
    const vacBadge = sr.getElementById('b-vac');
    if (vacBadge) {
      const out = vac === 'cleaning' || vac === 'returning' || (/sweep|mop|clean|return/i.test(vstatus) && !/wash|dry/i.test(vstatus));
      vacBadge.className = 'bd ' + (out ? 'act' : vac === 'error' ? 'bad' : '');
    }
    this._moveVacuum();
    const battery = numberOf(h, c.vacuum_battery);
    this._setText(
      'b-vac-l',
      vac === 'cleaning'
        ? this._vacuumJob(vstatus) || 'Cleaning'
        : vac === 'error'
          ? 'Error'
          : vac === 'returning'
            ? 'Returning'
            : `${this._vacuumJob(vstatus) || stateText(vstatus)}${battery != null ? ` · ${Math.round(battery)}%` : ''}`,
    );

    // Lock chip in the header
    const lockIcon = sr.getElementById('c-lk-i');
    lockIcon.setAttribute('icon', lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant');
    lockIcon.style.setProperty('--cc', lock === 'locked' ? '#7dffb0' : '#ffb347');
    this._setText('c-lk-a', lock === 'locked' ? 'Locked' : isMissing(lock) ? 'Lock offline' : stateText(lock));
    this._drawExtras();
    this._drawSheet();
  }

  /** The washer: { w (readWasher), running (a program on: running, paused or waiting) }. */
  _washerState() {
    const w = readWasher(this._hass, { ...WASHER, op: this.config.washer });
    return { w, running: w.run || w.pause || w.waiting };
  }

  /** The washer in a few words, for the laundry room chip and sheet. */
  _washerText() {
    const h = this._hass;
    const { w, running } = this._washerState();
    if (!running && stateOf(h, this.config.laundry) === 'on') return 'Empty washer';
    if (running) {
      const left = timeLeft(secondsLeft(h, this.config.washer_left));
      return left ? `${left} left` : 'Running';
    }
    if (isMissing(stateOf(h, this.config.washer))) return 'Washer offline';
    if (w.finished) return 'Done';
    return `Washer ${w.status.toLowerCase()}`;
  }

  /** The room sheet: slides in from the right (landscape) or up from the bottom (portrait). */
  _drawSheet() {
    const sr = this.shadowRoot;
    const sheet = sr.getElementById('sheet');
    const h = this._hass;
    const c = this.config;
    const side = !this._portrait;
    sheet.classList.toggle('open', this._openRoom != null);
    if (side) {
      Object.assign(sheet.style, { top: u(14.8), bottom: u(2.2), right: u(2.2), left: 'auto', width: u(50), height: 'auto', transform: this._openRoom != null ? 'none' : 'translateX(110%)' });
    } else {
      Object.assign(sheet.style, { left: u(2.2), right: u(2.2), bottom: u(2.2), top: 'auto', width: 'auto', height: '58%', transform: this._openRoom != null ? 'none' : 'translateY(110%)' });
    }
    if (!side && this._openRoom != null) {
      // phone: the lower part of what is on screen
      if (!sheet._vb) sheet._vb = this._visibleBox();
      Object.assign(sheet.style, { top: Math.round(sheet._vb.top + 0.4 * sheet._vb.h) + 'px', bottom: 'auto', height: Math.round(0.6 * sheet._vb.h - 10) + 'px' });
    } else sheet._vb = null;
    if (this._openRoom == null) return;
    const ri = this._openRoom;
    const room = c.rooms[ri];
    if (!room) return;
    const rt = this._roomTemp(room);
    const nFx = (room.fixtures || []).length;
    const sub =
      rt.t != null ? `${oneDecimal(rt.t)}°${rt.hu != null ? ` · ${Math.round(rt.hu)}%` : ''}` : room.id === 'laundry' ? esc(this._washerText()) : `${nFx} light${nFx === 1 ? '' : 's'}`;
    sr.getElementById('sh-head').innerHTML = `<ha-icon icon="${esc(room.icon)}"></ha-icon><div class="ttl">${esc(room.name)}<div class="sub">${sub}${this._occupied(room) ? ' · someone here' : ''}</div></div><button class="x" data-act="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button>`;

    let body = '';
    if (room.climate && stateObj(h, room.climate)) {
      const heat = this._heating(room);
      const target = this._pendingTargets[room.climate] != null ? this._pendingTargets[room.climate] : parseFloat(attrOf(h, room.climate, 'temperature'));
      const mode = stateOf(h, room.climate);
      const modes = (attrOf(h, room.climate, 'hvac_modes') || []).filter((m) => ['off', 'heat', 'auto'].indexOf(m) > -1);
      const modeButtons = modes.map((m) => `<button class="btn ${m === mode ? (m === 'heat' ? 'hot' : 'on') : ''}" data-act="mode" data-m="${esc(m)}">${esc(cap(m))}</button>`).join('');
      body += `<div class="sec"><div class="h">Climate</div><div class="clim ${heat ? 'heat' : ''}"><div><div class="big">${oneDecimal(parseFloat(attrOf(h, room.climate, 'current_temperature')))}<small>°C</small></div><div class="st"><ha-icon icon="mdi:radiator"></ha-icon>${heat ? 'Heating' : mode === 'off' ? 'Off' : 'Idle'}</div></div><div></div><div class="tgt"><button class="rb" data-act="temp" data-d="-1" aria-label="Lower"><ha-icon icon="mdi:minus"></ha-icon></button><div class="val" id="tgt-v">${Number.isFinite(target) ? `${oneDecimal(target)}°` : '–'}</div><button class="rb" data-act="temp" data-d="1" aria-label="Higher"><ha-icon icon="mdi:plus"></ha-icon></button></div></div>${modes.length > 1 ? `<div class="btns" style="margin-top:${u(1.2)}">${modeButtons}</div>` : ''}</div>`;
    }
    if ((room.fixtures || []).length) {
      const rows = room.fixtures
        .map((f, fi) => {
          const key = `${ri}-${fi}`;
          const q = this._fixtureState(f);
          const rgb = q.rgb.join(',');
          const note = q.na ? 'Offline' : q.on ? (f.ids.length > 1 && q.n < q.of ? `${q.n} of ${q.of} on` : '') : 'Off';
          if (f.hide_na && q.na) return '';
          return `<div class="row" style="--lc:${rgb}"><button class="tg ${q.on ? 'on' : ''}" data-act="tg" data-k="${key}" aria-label="Toggle ${esc(f.name)}"><ha-icon icon="${esc(f.icon || 'mdi:lightbulb')}"></ha-icon></button><div class="nm">${esc(f.name)}<small id="pc${key}">${q.on ? `${q.pct}%` : esc(note)}${q.on && note ? ` · ${esc(note)}` : ''}</small></div><div class="bar ${q.on ? '' : 'off'}" data-bar="${key}" style="--p:${q.on ? q.pct : 0}%"><i></i></div></div>`;
        })
        .join('');
      body += `<div class="sec"><div class="h">Lights<button class="h-off${room.fixtures.some((f) => this._fixtureState(f).on) ? '' : ' none'}" data-roff="${ri}">All off</button></div>${rows}</div>`;
    }
    body += this._cleanSection(room);
    if (room.scenes) {
      const prefix = `scene.${room.scenes}_`;
      const scenes = Object.keys(h.states)
        .filter((id) => id.indexOf(prefix) === 0 && !/_off$/.test(id))
        .sort();
      if (scenes.length) {
        const name = (id) => cap(id.slice(prefix.length).replace(/_[0-9]+$/, '').replace(/_/g, ' '));
        body += `<div class="sec"><div class="h">Scenes</div><div class="scn">${scenes.map((id) => `<button data-act="scene" data-e="${esc(id)}">${esc(name(id))}</button>`).join('')}</div></div>`;
      }
    }
    const kv = (icon, label, right) => `<div class="kv"><div class="k"><ha-icon icon="${icon}"></ha-icon>${label}</div>${right}</div>`;
    if (room.id === 'entry') {
      const lock = stateOf(h, c.lock);
      const open = stateOf(h, c.door) === 'on';
      body += `<div class="sec"><div class="h">Door</div>${kv(
        lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant',
        `Front door · ${esc(stateText(lock))}`,
        `<div class="btns"><button class="btn ${lock === 'locked' ? 'on' : ''}" data-act="svc" data-s="lock.lock" data-e="${esc(c.lock)}">Lock</button><button class="btn" data-act="more" data-e="${esc(c.lock)}">More</button></div>`,
      )}${kv(open ? 'mdi:door-open' : 'mdi:door-closed', open ? 'Door is open' : 'Door is closed', '')}</div>`;
    }
    if (room.id === 'bedroom' && (c.curtains || []).length) {
      const curtains = c.curtains
        .map((id, i) => {
          let pos = parseFloat(attrOf(h, id, 'current_position'));
          if (!Number.isFinite(pos)) pos = stateOf(h, id) === 'closed' ? 0 : 100;
          return kv(
            'mdi:curtains',
            `${i ? 'Right' : 'Left'} <span class="mini" style="--p:${pos}%"><i></i></span>`,
            `<div class="btns"><button class="btn" data-act="svc" data-s="cover.open_cover" data-e="${esc(id)}"><ha-icon icon="mdi:arrow-expand-horizontal"></ha-icon></button><button class="btn" data-act="svc" data-s="cover.stop_cover" data-e="${esc(id)}"><ha-icon icon="mdi:pause"></ha-icon></button><button class="btn" data-act="svc" data-s="cover.close_cover" data-e="${esc(id)}"><ha-icon icon="mdi:arrow-collapse-horizontal"></ha-icon></button></div>`,
          );
        })
        .join('');
      body += `<div class="sec"><div class="h">Curtains</div>${curtains}</div>`;
    }
    if (room.id === 'balcony') {
      const tubOn = stateOf(h, c.hot_tub) === 'on';
      body += `<div class="sec"><div class="h">Outside</div>${kv('mdi:hot-tub', 'Hot tub', `<div class="btns"><button class="btn ${tubOn ? 'hot' : ''}" data-act="more" data-e="${esc(c.hot_tub)}">${tubOn ? 'On' : 'Off'}</button></div>`)}</div>`;
    }
    if (room.id === 'laundry') {
      body += `<div class="sec"><div class="h">Washer</div>${kv('mdi:washing-machine', esc(this._washerText()), `<div class="btns"><button class="btn" data-act="more" data-e="${esc(c.washer)}">Details</button></div>`)}</div>`;
    }
    const bodyEl = sr.getElementById('sh-body');
    const scroll = bodyEl.scrollTop;
    bodyEl.innerHTML = body;
    bodyEl.scrollTop = scroll;
  }

  // ===== header, side panel and music popup =====


  // ----- music popup: hold the speaker on the map, or the list button in the side panel -----

  _wireMusic() {
    const sr = this.shadowRoot;
    const up = (el, attr) => closestWith(sr, el, attr);
    const isSpk = (t) => {
      const s = up(t, 'data-act');
      return !!s && s.getAttribute('data-act') === 'spk';
    };
    const stop = () => clearTimeout(this._speakerTimer);
    sr.addEventListener(
      'pointerdown',
      (ev) => {
        if (isSpk(ev.target)) {
          this._speakerHeld = false;
          stop();
          this._speakerTimer = setTimeout(() => {
            this._speakerHeld = true;
            this._musicPopup(true);
          }, 550);
        }
      },
      true,
    );
    sr.addEventListener('pointerup', stop, true);
    sr.addEventListener('pointercancel', stop, true);
    sr.addEventListener(
      'contextmenu',
      (ev) => {
        if (isSpk(ev.target)) ev.preventDefault();
      },
      true,
    );
    sr.addEventListener(
      'click',
      (ev) => {
        const t = ev.target;
        if (isSpk(t) && this._speakerHeld) {
          this._speakerHeld = false;
          ev.stopPropagation();
          return;
        }
        if (t.id === 'mpop') {
          ev.stopPropagation();
          this._musicPopup(false);
          return;
        }
        const m = up(t, 'data-mu');
        if (m) {
          ev.stopPropagation();
          this._musicAction(m);
        }
      },
      true,
    );
    sr.addEventListener(
      'change',
      (ev) => {
        const t = ev.target;
        if (t && t.hasAttribute && t.hasAttribute('data-mvol')) setVolume((d, s, data) => this._hass.callService(d, s, data), this._player(), t.value);
      },
      true,
    );
  }

  _speakers() {
    return musicAssistantPlayers(this._hass);
  }

  /** The player the popup controls: this speaker if it is playing, else whatever plays, else the one picked. */
  _player() {
    const h = this._hass;
    const c = this.config;
    const players = this._speakers();
    const is = (id, s) => h.states[id] && h.states[id].state === s;
    if (is(c.player, 'playing')) return c.player;
    return players.find((id) => is(id, 'playing')) || (is(c.player, 'paused') ? c.player : players.find((id) => is(id, 'paused'))) || this._pickedSpeaker || c.player;
  }

  /** Phone layout: the card is taller than the screen, so popups go where the user is looking. */
  _visibleBox() {
    const r = this.getBoundingClientRect();
    const hh = parseFloat(getComputedStyle(this).getPropertyValue('--header-height')) || 0;
    const t = Math.max(r.top, hh);
    const b = Math.min(r.bottom, window.innerHeight);
    return { top: Math.max(0, Math.round(t - r.top)), h: Math.max(220, Math.round(b - t)) };
  }

  _placePopup(pop) {
    if (this._portrait) {
      const v = this._visibleBox();
      Object.assign(pop.style, { top: `${v.top}px`, bottom: 'auto', height: `${v.h}px` });
    } else Object.assign(pop.style, { top: '', bottom: '', height: '' });
  }

  _musicPopup(open) {
    const sr = this.shadowRoot;
    let pop = sr.getElementById('mpop');
    if (!pop) {
      const w = sr.getElementById('wpop');
      if (!w) return;
      w.insertAdjacentHTML(
        'afterend',
        '<div class="wpop" id="mpop"><div class="wcol"><button class="x" data-mu="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button><div class="wbox"><div class="mu" id="mu"></div></div></div></div>',
      );
      pop = sr.getElementById('mpop');
    }
    if (!open) {
      pop.classList.remove('open');
      this._musicOpen = false;
      this._pickedSpeaker = null;
      return;
    }
    this._musicOpen = true;
    sr.getElementById('mu').innerHTML = [
      '<div class="mu-top"><div class="mu-art" id="mu-art"><ha-icon icon="mdi:music"></ha-icon></div><div class="mu-tt"><div class="a" id="mu-a"></div><div class="b" id="mu-b"></div></div></div>',
      `<div class="mu-ctl"><button data-mu="shuf" id="mu-sh" class="sh" title="Shuffle">${icon('shuffle')}</button><button data-mu="prev" aria-label="Previous">${icon('prev')}</button><button class="big" data-mu="pp" aria-label="Play or pause">${icon('play', ' id="mu-pp"')}</button><button data-mu="next" aria-label="Next">${icon('next')}</button><span class="mu-sp"></span></div>`,
      `<div class="mu-vol">${icon('sound', ' class="mvi"')}<input type="range" min="0" max="100" step="1" data-mvol id="mu-v"></div>`,
      '<div class="mu-row" id="mu-spk"></div>',
      '<div class="mu-row"><button data-mu="lib"><ha-icon icon="mdi:playlist-music"></ha-icon>Music library</button></div>',
    ].join('\n        ');
    pop.classList.add('open');
    this._placePopup(pop);
    this._drawMusicPopup();
  }

  _drawMusicPopup() {
    if (!this._musicOpen) return;
    const h = this._hass;
    const sr = this.shadowRoot;
    const P = this._player();
    const s = h.states[P];
    if (!s) return;
    const a = s.attributes || {};
    const player = readPlayer(h, P);
    const play = player.playing;
    const has = !player.idle;
    const set = (id, v) => {
      const el = sr.getElementById(id);
      if (el && el.textContent !== v) el.textContent = v;
    };
    set('mu-a', player.title);
    set('mu-b', [has ? a.media_artist : '', a.friendly_name].filter(Boolean).join(' · '));
    const art = sr.getElementById('mu-art');
    const pic = has && a.entity_picture ? a.entity_picture : '';
    if (art && art._p !== pic) {
      art._p = pic;
      art.style.backgroundImage = pic ? `url("${pic}")` : '';
      art.classList.toggle('pic', !!pic);
    }
    const pp = sr.getElementById('mu-pp');
    if (pp && pp._p !== play) {
      pp._p = play;
      pp.innerHTML = play ? ICON_PATHS.pause : ICON_PATHS.play;
    }
    const sh = sr.getElementById('mu-sh');
    if (sh) sh.classList.toggle('on', !!a.shuffle);
    const v = sr.getElementById('mu-v');
    if (v && sr.activeElement !== v) v.value = Math.round((a.volume_level || 0) * 100);
    const sp = sr.getElementById('mu-spk');
    if (sp) {
      const html = this._speakers()
        .map((id) => {
          const st = h.states[id];
          return `<button data-mu="spk" data-ent="${id}" class="${id === P ? 'on' : ''}${st.state === 'playing' ? ' live' : ''}"><ha-icon icon="${/tv|webos/i.test(id) ? 'mdi:television' : 'mdi:speaker'}"></ha-icon>${esc(st.attributes.friendly_name || id)}</button>`;
        })
        .join('');
      if (sp._h !== html) {
        sp._h = html;
        sp.innerHTML = html;
      }
    }
  }

  _musicAction(m) {
    const k = m.getAttribute('data-mu');
    const h = this._hass;
    const P = this._player();
    const svc = (d, s, data) => h.callService(d, s, data);
    if (k === 'close') {
      this._musicPopup(false);
      return;
    }
    if (k === 'open' || k === 'lib') {
      this._openLibrary();
      return;
    }
    if (k === 'pp') {
      svc('media_player', 'media_play_pause', { entity_id: P });
      return;
    }
    if (k === 'prev') {
      svc('media_player', 'media_previous_track', { entity_id: P });
      return;
    }
    if (k === 'shuf') {
      svc('media_player', 'shuffle_set', { entity_id: P, shuffle: !((h.states[P] || {}).attributes || {}).shuffle });
      return;
    }
    if (k === 'next') {
      svc('media_player', 'media_next_track', { entity_id: P });
      return;
    }
    if (k === 'spk') {
      const e = m.getAttribute('data-ent');
      if (e === P) return;
      const st = (h.states[P] || {}).state;
      if (st === 'playing' || st === 'paused') {
        svc('music_assistant', 'transfer_queue', { entity_id: e, source_player: P, auto_play: st === 'playing' });
        this._toast(`Moving the music to ${(h.states[e].attributes || {}).friendly_name || e}`);
      }
      m.classList.add('pend');
      setTimeout(() => m.classList.remove('pend'), 15000);
      this._pickedSpeaker = e;
      this._drawMusicPopup();
      return;
    }
  }


  // ----- summary header, alert chip and side panel -----

  _stateOf(id) {
    const s = this._hass.states[id];
    return s ? s.state : undefined;
  }

  /** Things that need a look, worst first; all read from HA. */
  _alerts() {
    const h = this._hass;
    const c = this.config;
    const out = [];
    const now = Date.now();
    if (c.smoke && this._stateOf(c.smoke) === 'on') out.push({ sev: 3, t: 'Smoke detected', more: c.smoke });
    if (c.door && this._stateOf(c.door) === 'on') out.push({ sev: 2, t: 'Front door open', more: c.door });
    c.rooms.forEach((r, ri) => {
      const s = r.climate && h.states[r.climate];
      if (!s) return;
      const a = s.attributes || {};
      const ss = a.specific_states || {};
      const lt = Date.parse(ss.last_temperature_datetime || '');
      // say which device is quiet: rooms without their own sensor read the temperature from the radiator valve
      if ((ss.unavailable_underlying_entities || []).length) out.push({ sev: 2, t: `${r.name} radiator offline`, room: ri });
      else if (s.state === 'unavailable') out.push({ sev: 2, t: `${r.name} thermostat offline`, room: ri });
      else if (Number.isFinite(lt) && now - lt > 6 * 3600e3)
        out.push({ sev: 2, t: `${r.name} ${r.temp ? 'temperature sensor' : 'radiator'} not responding for ${Math.floor((now - lt) / 3600e3)} h`, room: ri });
      else if ((a.safety_manager || {}).safety_state === 'on') out.push({ sev: 2, t: `${r.name} heating in safety mode`, room: ri });
    });
    if (c.vacuum && this._stateOf(c.vacuum) === 'error') out.push({ sev: 2, t: 'Vacuum needs help', more: c.vacuum });
    if (c.laundry && this._stateOf(c.laundry) === 'on') out.push({ sev: 1, t: 'Laundry waiting', wash: true });
    return out.sort((x, y) => y.sev - x.sev);
  }

  _areaName(id) {
    const h = this._hass;
    const ent = (h.entities || {})[id] || {};
    const area = ent.area_id || ((h.devices || {})[ent.device_id] || {}).area_id;
    return area && h.areas && h.areas[area] ? h.areas[area].name : '';
  }

  /** The hourly forecast (the daily one is in _fcD). Subscribes the first time; HA pushes new ones. */
  _forecast() {
    const c = this.config;
    if (!this._forecastStop && c.weather && this._hass.states[c.weather]) {
      const redraw = () => {
        this._drawHeader();
        this._drawRail();
      };
      const hourly = subscribeForecast(this._hass, c.weather, 'hourly', (f) => {
        this._hourly = f;
        redraw();
      });
      const daily = subscribeForecast(this._hass, c.weather, 'daily', (f) => {
        this._daily = f;
        redraw();
      });
      this._forecastStop = () => {
        hourly();
        daily();
      };
    }
    return this._hourly || [];
  }


  /** Opens the music library window for the player the popup controls. */
  _openLibrary() {
    if (!this._library) this._library = openLibrary(this, this._hass, this._player(), () => (this._library = null));
  }


  /** The room the vacuum is in: from its position on the plan, else from its own room sensor. */
  _vacuumRoom() {
    const pt = this._vacuumPoint;
    if (pt) for (const r of this.config.rooms) if (inPolygon(pt, r.poly || [])) return r.name;
    const n = this._stateOf(VACUUM_ROOM);
    return n && !/unknown|unavailable/.test(n) ? n : '';
  }

  /** The header line: the one most useful thing right now. `out` is the outside temperature. */
  _summaryLine(hr, greet, al, lights) {
    const h = this._hass;
    const c = this.config;
    const now = Date.now();
    const st = (id) => (id && h.states[id] ? String(h.states[id].state) : '');
    const num = (id) => {
      const v = parseFloat(st(id));
      return Number.isFinite(v) ? v : null;
    };
    const wx = h.states[c.weather];
    const wa = (wx && wx.attributes) || {};
    let ot = num(c.outside_temp);
    if (ot == null && Number.isFinite(wa.temperature)) ot = wa.temperature;
    const o = ot != null ? `${Math.round(ot) === 0 ? 0 : Math.round(ot)}°` : '';
    const res = (t) => ({ t, out: o });
    const hm = (t) => {
      try {
        return new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: c.time_zone });
      } catch (e) {
        return '';
      }
    };
    const mins = (ms) => {
      const m = Math.max(1, Math.round(ms / 60000));
      return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
    };
    // 1. problems
    if (al.length) {
      let t = al[0].t;
      if (/door open/i.test(t) && o) t += `, ${o} outside`;
      return res(`${t}${al.length > 1 ? ` (+${al.length - 1} more)` : ''}.`);
    }
    // 2. things happening
    const vs = st(c.vacuum);
    const vst = st(c.vacuum_status);
    if (vacuumBusy(vs, vst)) {
      const rm = this._vacuumRoom();
      return res(`Vacuum is cleaning${rm ? ` the ${rm.toLowerCase()}` : ''}.`);
    }
    if (vs === 'returning') return res('Vacuum is heading home.');
    const washer = readWasher(h, { ...WASHER, op: c.washer });
    if (washer.run) {
      const left = timeLeft(secondsLeft(h, c.washer_left));
      return res(left ? `Washer running, ${left} left.` : 'Washer running.');
    }
    if (washer.finished) {
      const lc = Date.parse((h.states[c.washer] || {}).last_changed);
      return res(Number.isFinite(lc) ? `Washer done ${mins(now - lc)} ago.` : 'Washer done.');
    }
    const tp = num(c.hot_tub_power || HOT_TUB_POWER);
    if (st(c.hot_tub) === 'on' && tp != null && tp > 200) return res('Hot tub is heating.');
    // 3. heads-ups from the hourly forecast, next 12 h
    const fc = this._forecast().filter((f) => {
      const t = Date.parse(f.datetime);
      return t > now - 1800e3 && t < now + 12 * 3600e3;
    });
    const wetC = (cd) => /rain|pour|snow|hail/.test(cd || '');
    const wet = (f) => wetC(f.condition) || (f.precipitation || 0) >= 0.3;
    const kind = (cd) => (/snowy-rainy/.test(cd || '') ? 'Sleet' : /snow/.test(cd || '') ? 'Snow' : 'Rain');
    if (fc.length) {
      if (wetC(wx && wx.state)) {
        const f = fc.find((x) => Date.parse(x.datetime) > now && !wet(x));
        if (f) return res(`${kind(wx.state)} until ${hm(f.datetime)}.`);
      } else {
        const f = fc.find((x) => Date.parse(x.datetime) > now && wet(x));
        if (f) return res(`${greet}. ${kind(f.condition)} from ${hm(f.datetime)}.`);
      }
      const unit = wa.wind_speed_unit || 'm/s';
      const k = unit === 'km/h' ? 1 / 3.6 : unit === 'mph' ? 0.447 : unit === 'kn' ? 0.514 : 1;
      let wm = null;
      fc.forEach((x) => {
        if (Number.isFinite(x.wind_speed) && (!wm || x.wind_speed > wm.wind_speed)) wm = x;
      });
      if (wm && wm.wind_speed * k >= 15) return res(`Strong wind ahead, ${Math.round(wm.wind_speed * k)} m/s around ${hm(wm.datetime)}.`);
    }
    // 4. time of day
    const sa = (h.states[c.sun] || {}).attributes || {};
    const ns = Date.parse(sa.next_setting);
    const nr = Date.parse(sa.next_rising);
    if (Number.isFinite(ns) && ns > now && ns - now < 3600e3) return res(`Sunset in ${mins(ns - now)}.`);
    if (Number.isFinite(nr) && nr > now && nr - now < 3600e3) return res(`Sunrise in ${mins(nr - now)}.`);
    if ((hr >= 23 || hr < 5) && lights >= 3) return res(`Late. ${lights} lights still on.`);
    if (hr >= 5 && hr < 12 && wx) {
      const w = String(wx.state);
      const word = weatherName(w).toLowerCase();
      return res(`Good morning. ${o ? `${o} and ` : ''}${word}.`);
    }
    // 5. nothing going on
    return res(`${greet}. All quiet.`);
  }

  _drawHeader() {
    const h = this._hass;
    const c = this.config;
    const sr = this.shadowRoot;
    let hr = new Date().getHours();
    try {
      hr = +new Date().toLocaleString('en-GB', { hour: 'numeric', hour12: false, timeZone: c.time_zone });
    } catch (e) {
      /* keep the local hour */
    }
    const greet = hr < 5 ? 'Good night' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening';
    const al = this._alerts();
    let lights = 0;
    this._fixtures().forEach((x) => {
      if (this._fixtureState(x.f).on) lights++;
    });
    const bad = new Set(al.filter((x) => x.room != null).map((x) => x.room));
    const ts = [];
    c.rooms.forEach((r, ri) => {
      if (r.id === 'balcony' || bad.has(ri)) return;
      const t = this._roomTemp(r).t;
      if (t != null) ts.push(t);
    });
    const P = this._player();
    const ps = h.states[P];
    let music = '';
    if (ps && ps.state === 'playing') {
      const an = this._areaName(P);
      music = an ? `Music in the ${an.toLowerCase()}` : 'Music playing';
    }
    const sto = this._summaryLine(hr, greet, al, lights);
    const avg = ts.length ? `${(ts.reduce((p, q) => p + q, 0) / ts.length).toFixed(1)}° inside` : '';
    const facts = [[avg, sto.out ? `${sto.out} outside` : ''].filter(Boolean).join(' · '), lights ? `${lights} light${lights === 1 ? '' : 's'} on` : 'All lights off', music].filter(Boolean);
    this._setText('sum1', sto.t);
    // the second line rotates through the facts every 8 s
    const s2 = sr.getElementById('sum2');
    const f2 = facts.length ? facts[Math.floor(Date.now() / 8000) % facts.length] : '';
    if (s2 && s2.textContent !== f2) {
      s2.textContent = f2;
      s2.style.animation = 'none';
      void s2.offsetWidth;
      s2.style.animation = 'sfade .7s ease';
    }
    if (!this._headerTimer)
      this._headerTimer = setInterval(() => {
        if (!this.isConnected) {
          clearInterval(this._headerTimer);
          this._headerTimer = null;
          return;
        }
        this._drawHeader();
      }, 8000);
    const dnb = sr.getElementById('dnb');
    if (dnb) {
      const run = this._stateOf(c.downstairs || DOWNSTAIRS) === 'on';
      dnb.classList.toggle('run', run);
      this._setText('dn-t', run ? 'Opening…' : 'Open downstairs');
    }
    const chip = sr.getElementById('alc');
    if (chip) {
      chip.style.display = al.length ? '' : 'none';
      chip.classList.toggle('bad', !!al.length && al[0].sev >= 3);
      this._setText('al-a', al.length ? al[0].t + (al.length > 1 ? ` +${al.length - 1}` : '') : '');
    }
  }

  /** Side panel (landscape): music, weather, vacuum, lights. Each card redraws only when its HTML changes. */
  _drawRail() {
    const sr = this.shadowRoot;
    const rail = sr.getElementById('rail');
    if (!rail) return;
    const h = this._hass;
    const c = this.config;
    const put = (id, html, grow) => {
      let el = sr.getElementById(id);
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.className = grow ? 'rc grow' : 'rc';
        rail.appendChild(el);
      }
      if (el._h !== html) {
        el._h = html;
        el.innerHTML = html;
      }
    };

    // Music
    const P = this._player();
    const ms = h.states[P] || { attributes: {} };
    const a = ms.attributes || {};
    const play = ms.state === 'playing';
    const has = play || ms.state === 'paused' || (ms.state === 'idle' && !!a.media_title);
    const pic = has && a.entity_picture ? a.entity_picture : '';
    put(
      'rc-mu',
      `<div class="rc-row"><div class="rc-art${pic ? ' pic' : ''}"${pic ? ` style="background-image:url('${esc(pic)}')"` : ''}><ha-icon icon="mdi:music"></ha-icon></div><div class="rc-grow"><div class="rc-k">${play ? 'Now playing' : ms.state === 'paused' ? 'Paused' : has ? 'Last played' : 'Music'} · ${esc(this._areaName(P) || a.friendly_name || 'Speaker')}</div><div class="rc-tt">${esc(has ? a.media_title || 'Playing' : 'Nothing playing')}</div><div class="rc-s">${esc(has ? a.media_artist || '' : 'Tap the list button to pick music')}</div></div></div>` +
        `<div class="rc-ctl"><button data-mu="shuf" class="sh${a.shuffle ? ' on' : ''}" aria-label="Shuffle">${icon('shuffle')}</button>` +
        `<button data-mu="prev" aria-label="Previous">${icon('prev')}</button>` +
        `<button data-mu="pp" class="big" aria-label="Play or pause">${icon(play ? 'pause' : 'play')}</button>` +
        `<button data-mu="next" aria-label="Next">${icon('next')}</button>` +
        `<button data-mu="open" aria-label="Music library">${icon('library')}</button></div>`,
    );

    // Weather: now, the next 8 hours and the next days. Tap the top row for HA's weather details.
    const wxs = h.states[c.weather];
    const wa = (wxs && wxs.attributes) || {};
    const wc = wxs ? String(wxs.state) : '';
    const tf = (d, o) => {
      try {
        return new Date(d).toLocaleString('en-GB', Object.assign({ timeZone: c.time_zone }, o));
      } catch (e) {
        return '';
      }
    };
    const dg = (v) => (Number.isFinite(v) ? `${Math.round(v) === 0 ? 0 : Math.round(v)}°` : '–');
    const fcH = this._forecast()
      .filter((f) => Date.parse(f.datetime) > Date.now() - 1800e3)
      .slice(0, 8);
    const fcD = (this._daily || []).slice(0, 5);
    const wbr = Number.isFinite(wa.wind_bearing) ? WIND_DIRECTIONS[Math.round(wa.wind_bearing / 45) % 8] : '';
    const hrs = fcH
      .map(
        (f) =>
          `<div class="wx-h"><span>${esc(tf(f.datetime, { hour: '2-digit' }))}</span><ha-icon icon="${weatherIcon(f.condition)}"></ha-icon><b>${dg(f.temperature)}</b><i>${(f.precipitation || 0) >= 0.1 ? Math.round(f.precipitation * 10) / 10 : ''}</i></div>`,
      )
      .join('');
    let lo = Infinity;
    let hi = -Infinity;
    fcD.forEach((f) => {
      const l = Number.isFinite(f.templow) ? f.templow : f.temperature;
      lo = Math.min(lo, l);
      hi = Math.max(hi, f.temperature);
    });
    const sp = hi - lo || 1;
    const today = tf(Date.now(), { weekday: 'short', day: 'numeric' });
    const days = fcD
      .map((f) => {
        const l = Number.isFinite(f.templow) ? f.templow : f.temperature;
        const nm = tf(f.datetime, { weekday: 'short', day: 'numeric' }) === today ? 'Today' : tf(f.datetime, { weekday: 'short' });
        return `<div class="wx-d"><span>${esc(nm)}</span><ha-icon icon="${weatherIcon(f.condition)}"></ha-icon><span class="wx-lo">${dg(l)}</span><span class="wx-bar"><i style="left:${(((l - lo) / sp) * 100).toFixed(0)}%;right:${(((hi - f.temperature) / sp) * 100).toFixed(0)}%"></i></span><span class="wx-hi">${dg(f.temperature)}</span></div>`;
      })
      .join('');
    const word = weatherName(wc);
    const wind = Number.isFinite(wa.wind_speed) ? `Wind ${Math.round(wa.wind_speed)} ${wa.wind_speed_unit || 'm/s'}${wbr ? ` ${wbr}` : ''}` : '';
    put(
      'rc-wx',
      `<div class="wx-now" data-more="${esc(c.weather)}"><ha-icon icon="${weatherIcon(wc)}"></ha-icon><div class="wx-t">${dg(wa.temperature)}</div><div class="rc-grow"><div class="wx-c">${esc(word)}</div><div class="rc-s">${esc([wind, Number.isFinite(wa.humidity) ? `${Math.round(wa.humidity)}% humidity` : ''].filter(Boolean).join(' · '))}</div></div></div>${hrs ? `<div class="wx-hrs">${hrs}</div>` : ''}${days ? `<div class="wx-days">${days}</div>` : ''}`,
    );

    // Vacuum: clean everywhere, or send it home while it cleans
    const vst = this._stateOf(c.vacuum);
    const vs = String(this._stateOf(c.vacuum_status) || '');
    const vb = parseFloat(this._stateOf(c.vacuum_battery));
    const busy = vacuumBusy(vst, vs);
    put(
      'rc-vac',
      `<button class="rc-vb${busy ? ' go' : ''}" data-vac="${busy ? 'home' : 'all'}" aria-label="${busy ? 'Send the vacuum home' : 'Clean everywhere'}"><span class="rc-vi"><ha-icon icon="mdi:robot-vacuum"></ha-icon></span><span class="rc-grow"><span class="rc-vt">${busy ? 'Send vacuum home' : 'Vacuum everywhere'}</span><span class="rc-vs">${esc((this._vacuumJob(vs) || humanize(vs)) + (Number.isFinite(vb) ? ` · ${Math.round(vb)}%` : ''))}</span></span><ha-icon class="rc-vc" icon="${busy ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon></button>`,
    );

    this._drawRailLights(put);
  }

  /** Taps in the header and side panel (capture phase, before the map's own handler). */
  _wireRail() {
    const sr = this.shadowRoot;
    const up = (el, attr) => closestWith(sr, el, attr);
    sr.addEventListener(
      'click',
      (ev) => {
        if (this._railClick(ev)) return;
        const t = ev.target;
        const rl = up(t, 'data-rl');
        const al = up(t, 'data-alert');
        const ao = up(t, 'data-aoff');
        const dn = up(t, 'data-dn');
        if (dn) {
          // one tap opens
          ev.stopPropagation();
          this._hass.callService('script', 'turn_on', { entity_id: this.config.downstairs || DOWNSTAIRS });
          this._toast('Opening the downstairs door');
          this._drawHeader();
          return;
        }
        const vk = up(t, 'data-vac');
        if (vk) {
          ev.stopPropagation();
          const go = vk.getAttribute('data-vac') === 'home';
          this._hass.callService('vacuum', go ? 'return_to_base' : 'start', { entity_id: this.config.vacuum });
          this._toast(go ? 'Vacuum going home' : 'Vacuum cleaning everywhere');
          return;
        }
        if (ao) {
          ev.stopPropagation();
          this._allOff();
          return;
        }
        if (rl) {
          ev.stopPropagation();
          if (this._rowHeld) {
            this._rowHeld = false;
            return;
          }
          this._toggleRoomLights(+rl.getAttribute('data-rl'));
          return;
        }
        if (al) {
          ev.stopPropagation();
          const x = this._alerts()[0];
          if (!x) return;
          if (x.room != null) {
            this._openRoom = x.room;
            this._drawn = null;
            this.hass = this._hass;
          } else if (x.wash) this._laundryPopup(true);
          else if (x.more) this._moreInfo(x.more);
        }
      },
      true,
    );
  }

  /** Room switch in the Lights card: anything on turns the room off, else every fixture on. */
  _toggleRoomLights(ri) {
    const r = this.config.rooms[ri];
    if (!r) return;
    const fx = (r.fixtures || []).filter((f) => !this._fixtureState(f).na);
    const on = fx.filter((f) => this._fixtureState(f).on);
    const ids = [];
    (on.length ? on : fx).forEach((f) => this._lightTarget(f).forEach((i) => ids.push(i)));
    if (!ids.length) return;
    this._hass.callService('homeassistant', on.length ? 'turn_off' : 'turn_on', { entity_id: ids });
    this._toast(`${r.name} lights ${on.length ? 'off' : 'on'}`);
  }

  // ----- lights card, room "All off", lock pill, music progress -----

  /**
   * The Lights card: a row per room. Drag sideways = dim the room, tap = on/off, hold = open the room.
   * The small icons switch one fixture. Called from _railDraw with its `put`.
   */
  _drawRailLights(put) {
    const sr = this.shadowRoot;
    if (!sr) return;
    if (!this._railLightsWired) {
      this._railLightsWired = 1;
      this._wireRailLights(sr);
    }
    this._addProgressBar(sr);
    const c = this.config;
    let tot = 0;
    const hold = this._rowLevel;
    const rows = c.rooms
      .map((r, ri) => {
        const fx = (r.fixtures || []).filter((f) => !(f.hide_na && this._fixtureState(f).na));
        if (!fx.length) return '';
        let n = 0;
        let pct = 0;
        let rgb = null;
        const ic = fx
          .map((f) => {
            const q = this._fixtureState(f);
            if (q.on) {
              n++;
              pct += q.pct;
              if (!rgb) rgb = q.rgb;
            }
            const fc = q.on && q.rgb ? ` style="--fc:${q.rgb.join(',')}"` : '';
            return `<button class="rc-fx${q.on ? ' on' : ''}${q.na ? ' na' : ''}" data-fx="${ri}:${r.fixtures.indexOf(f)}"${fc} title="${esc(f.name)}" aria-label="${esc(f.name)} ${q.on ? 'off' : 'on'}"><ha-icon icon="${esc(f.icon || 'mdi:lightbulb')}"></ha-icon></button>`;
          })
          .join('');
        tot += n;
        let p = n ? Math.round(pct / n) : 0;
        if (hold && hold.ri === ri) p = hold.p;
        const col = rgb ? rgb.join(',') : '255,200,140';
        return `<div class="rc-lr${p ? ' on' : ''}" data-rl="${ri}" style="--lc:${col};--lp:${p}%" role="button" aria-label="${esc(r.name)} lights"><b></b><span class="rc-li"><ha-icon icon="${esc(r.icon || 'mdi:lightbulb')}"></ha-icon></span><span class="rc-lm"><span class="rc-ln">${esc(r.name)}</span><span class="rc-lf">${ic}</span></span><span class="rc-lp">${p ? `${p}%` : 'Off'}</span></div>`;
      })
      .join('');
    if (!this._rowDragging)
      put(
        'rc-li',
        `<div class="rc-hd"><div class="rc-h">Lights <span class="rc-s">· ${tot ? `${tot} on` : 'all off'}</span></div><button class="rc-btn sm" data-aoff>All off</button></div><div class="rc-lg">${rows}</div>`,
        true,
      );
  }

  /** Hold a room row to open the room, drag it sideways to dim it. The click handler skips the click after either. */
  _wireRailLights(sr) {
    const up = (el, attr) => closestWith(sr, el, attr);
    const stop = () => clearTimeout(this._rowTimer);
    sr.addEventListener(
      'pointerdown',
      (ev) => {
        const b = up(ev.target, 'data-rl');
        if (!b || up(ev.target, 'data-fx')) return;
        this._rowHeld = false;
        stop();
        this._rowPress = { b, x: ev.clientX, y: ev.clientY, id: ev.pointerId, d: false };
        this._rowTimer = setTimeout(() => {
          this._rowHeld = true;
          this._rowPress = null;
          this._openRoom = +b.getAttribute('data-rl');
          this._drawn = null;
          this.hass = this._hass;
        }, 550);
      },
      true,
    );
    sr.addEventListener(
      'pointermove',
      (ev) => {
        const g = this._rowPress;
        if (!g || g.id !== ev.pointerId) return;
        const dx = ev.clientX - g.x;
        const dy = ev.clientY - g.y;
        if (!g.d) {
          if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
            stop();
            this._rowPress = null;
            return;
          }
          if (Math.abs(dx) < 8) return;
          g.d = true;
          stop();
          this._rowDragging = true;
          g.b.classList.add('drag', 'on');
          try {
            g.b.setPointerCapture(ev.pointerId);
          } catch (err) {
            /* the pointer is gone already */
          }
        }
        const rc = g.b.getBoundingClientRect();
        g.p = Math.max(1, Math.min(100, Math.round(((ev.clientX - rc.left) / rc.width) * 100)));
        g.b.style.setProperty('--lp', `${g.p}%`);
        const tx = g.b.querySelector('.rc-lp');
        if (tx) tx.textContent = `${g.p}%`;
        ev.preventDefault();
      },
      true,
    );
    const end = () => {
      stop();
      const g = this._rowPress;
      this._rowPress = null;
      if (!g || !g.d) return;
      this._rowDragging = false;
      this._rowHeld = true;
      g.b.classList.remove('drag');
      if (g.p) this._dimRoom(+g.b.getAttribute('data-rl'), g.p);
    };
    sr.addEventListener('pointerup', end, true);
    sr.addEventListener('pointercancel', end, true);
  }

  /** Called first by the click handler: fixture icons, the lock pill, the music progress bar, a room's "All off". True = handled. */
  _railClick(ev) {
    const sr = this.shadowRoot;
    const up = (attr) => closestWith(sr, ev.target, attr);
    const fb = up('data-fx');
    if (fb) {
      ev.stopPropagation();
      const k = fb.getAttribute('data-fx').split(':');
      this._toggleRailFixture(+k[0], +k[1]);
      return true;
    }
    const lk = up('data-more');
    if (lk && lk.classList.contains('lk') && lk.getAttribute('data-more') === this.config.lock) {
      ev.stopPropagation();
      this._toggleLock();
      return true;
    }
    const sk = up('data-seek');
    if (sk) {
      ev.stopPropagation();
      const P0 = this._player();
      const a = (this._hass.states[P0] || {}).attributes || {};
      const d = +a.media_duration;
      if (d > 0) {
        const rc = sk.getBoundingClientRect();
        const f = Math.max(0, Math.min(1, (ev.clientX - rc.left) / rc.width));
        this._hass.callService('media_player', 'media_seek', { entity_id: P0, seek_position: Math.round(f * d) });
        this._seek = { p: f * d, t: Date.now() };
        this._tickProgress();
      }
      return true;
    }
    const ro = up('data-roff');
    if (ro) {
      ev.stopPropagation();
      this._roomOff(+ro.getAttribute('data-roff'));
      return true;
    }
    return false;
  }

  /** Lock pill: one tap locks or unlocks. */
  _toggleLock() {
    const id = this.config.lock;
    const locked = this._stateOf(id) === 'locked';
    this._hass.callService('lock', locked ? 'unlock' : 'lock', { entity_id: id });
    this._toast(locked ? 'Unlocking the front door' : 'Locking the front door');
  }

  /** Music card: progress bar and times, from the player's position in HA. Ticks once a second; tap the bar to jump. */
  _addProgressBar(sr) {
    const mu = sr.getElementById('rc-mu');
    if (!mu) return;
    const ctl = mu.querySelector('.rc-ctl');
    if (ctl && !mu.querySelector('.mp')) {
      const d = document.createElement('div');
      d.className = 'mp';
      d.innerHTML = '<div class="mp-bar" data-seek><i></i></div><div class="mp-t"><span class="mp-a"></span><span class="mp-b"></span></div>';
      mu.insertBefore(d, ctl);
    }
    this._tickProgress();
    if (!this._progressTimer)
      this._progressTimer = setInterval(() => {
        if (!this.isConnected) {
          clearInterval(this._progressTimer);
          this._progressTimer = null;
          return;
        }
        this._tickProgress();
      }, 1000);
  }

  _tickProgress() {
    const sr = this.shadowRoot;
    const el = sr && sr.querySelector('#rc-mu .mp');
    if (!el) return;
    const ms = this._hass.states[this._player()] || { attributes: {} };
    const a = ms.attributes || {};
    const d = +a.media_duration;
    const live = (ms.state === 'playing' || ms.state === 'paused') && d > 0;
    el.classList.toggle('off', !live);
    if (!live) return;
    let p = +a.media_position || 0;
    const updated = Date.parse(a.media_position_updated_at || '');
    if (ms.state === 'playing' && Number.isFinite(updated)) p += (Date.now() - updated) / 1000;
    const sk = this._seek;
    if (sk && Date.now() - sk.t < 3000) p = sk.p + (ms.state === 'playing' ? (Date.now() - sk.t) / 1000 : 0);
    p = Math.max(0, Math.min(d, p));
    el.querySelector('i').style.width = `${((p / d) * 100).toFixed(2)}%`;
    el.querySelector('.mp-a').textContent = trackTime(p);
    el.querySelector('.mp-b').textContent = `-${trackTime(d - p)}`;
  }

  /** Dims a room: the lights that are on, or all of them when none are. Shows the new level for a moment until HA catches up. */
  _dimRoom(ri, p) {
    const r = this.config.rooms[ri];
    if (!r) return;
    const fx = (r.fixtures || []).filter((f) => !this._fixtureState(f).na);
    const on = fx.filter((f) => this._fixtureState(f).on);
    const ids = [];
    (on.length ? on : fx).forEach((f) =>
      this._lightTarget(f).forEach((i) => {
        if (i.indexOf('light.') === 0) ids.push(i);
      }),
    );
    if (!ids.length) return;
    this._hass.callService('light', 'turn_on', { entity_id: ids, brightness_pct: p });
    this._rowLevel = { ri, p };
    clearTimeout(this._rowLevelTimer);
    this._rowLevelTimer = setTimeout(() => {
      this._rowLevel = null;
      this._drawn = null;
      this.hass = this._hass;
    }, 2500);
    this._drawn = null;
    this.hass = this._hass;
  }

  _toggleRailFixture(ri, fi) {
    const r = this.config.rooms[ri];
    const f = r && (r.fixtures || [])[fi];
    if (!f) return;
    const q = this._fixtureState(f);
    if (q.na) return;
    this._hass.callService('homeassistant', q.on ? 'turn_off' : 'turn_on', { entity_id: this._lightTarget(f) });
    this._toast(`${f.name} ${q.on ? 'off' : 'on'}`);
  }

  /** "All off" in a room's Lights section: every fixture in the room. */
  _roomOff(ri) {
    const r = this.config.rooms[ri];
    if (!r) return;
    const ids = [];
    (r.fixtures || []).forEach((f) => {
      if (!this._fixtureState(f).na) this._lightTarget(f).forEach((i) => ids.push(i));
    });
    if (!ids.length) return;
    this._hass.callService('homeassistant', 'turn_off', { entity_id: ids });
    this._toast(`${r.name} lights off`);
  }
}
