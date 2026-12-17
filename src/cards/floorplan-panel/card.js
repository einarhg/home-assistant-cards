// The map card: the floor plan with lights, heat, doors, curtains, the hot tub, the vacuum, sunlight
// and motion, the header chips and the room sheet. floorplan-panel-ui.js extends it with the summary
// header, the side panel and the music popup; these methods come from there:
//   _uiCss _muWire _railWire _muPlayers _v2 _visBox _popPos _muDraw _headDraw _railDraw

import { tempColor, tempRgb } from '../../shared/dial.js';
import { attrOf, isMissing, numberOf, openMoreInfo, stateObj, stateOf } from '../../shared/ha.js';
import { clamp, oneDecimal } from '../../shared/num.js';
import { skyGradient, skyPhase } from '../../shared/sky.js';
import { u } from '../../shared/styles.js';
import { cap, esc, humanize } from '../../shared/text.js';
import { MOP_PHASE, jobName } from '../../shared/vacuum.js';
import { weatherIcon } from '../../shared/weather.js';
import { DEFAULTS, OPEN_PLAN } from './config.js';
import { closestWith } from './dom.js';
import { DOWNSTAIRS } from './entities.js';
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
  sunOpenings,
  sunlightSvg,
} from './plan.js';
import { CSS, laundryOnlyCss } from './styles.js';
import { atDock, toPlan, vacuumBusy } from './vacuum.js';

/** A state as words, or "–" when there is no reading. */
const words = (v) => (isMissing(v) ? '–' : humanize(v));

/** Weather words for the header chip (layout classic). */
const WEATHER_WORDS = {
  'clear-night': 'Clear night',
  partlycloudy: 'Partly cloudy',
  'lightning-rainy': 'Thunder and rain',
  'snowy-rainy': 'Sleet',
  'windy-variant': 'Windy and cloudy',
  exceptional: 'Unusual weather',
};

/** Washer operation states (lower case, no spaces) that mean a program is on. */
const WASHER_RUNNING = ['run', 'running', 'delayedstart', 'delayed_start', 'pause', 'paused', 'actionrequired'];

export class FloorplanPanelBase extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._sig = null; // signature of what was last drawn
    this._open = null; // index of the room whose sheet is open
    this._drag = false; // a brightness bar is being dragged: don't redraw
    this._port = null; // portrait: the plan is turned a quarter
    this._built = false;
    this._pend = {}; // thermostat targets set here that HA hasn't reported back yet
    this._gc = {}; // light group of each multi-light fixture (null: none)
  }

  setConfig(config) {
    this._c = Object.assign({}, DEFAULTS, config || {});
    this._built = false;
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }

  getCardSize() {
    return 12;
  }

  getGridOptions() {
    return { columns: 'full', rows: 12 };
  }

  connectedCallback() {
    if (!this._ro) this._ro = new ResizeObserver(() => this._fit());
    this._ro.observe(this);
    this._tick = setInterval(() => this._clock(), 1e4);
  }

  disconnectedCallback() {
    if (this._ro) this._ro.disconnect();
    clearInterval(this._tick);
  }

  set hass(hass) {
    this._hass = hass;
    if (this._wc) this._wc.hass = hass;
    if (!this._c) return;
    if (!this._built) this._build();
    if (this._drag) return;
    let sig;
    try {
      sig = this._signature(hass);
    } catch (e) {
      sig = String(Math.random());
    }
    if (sig !== this._sig) {
      this._sig = sig;
      try {
        this._update();
      } catch (e) {
        console.error('floorplan-panel', e);
      }
    }
  }

  get hass() {
    return this._hass;
  }

  _svc(domain, service, data) {
    return this._hass ? Promise.resolve(this._hass.callService(domain, service, data || {})).catch((e) => this._toast(e && e.message ? e.message : 'Failed')) : Promise.resolve();
  }

  _more(entityId) {
    openMoreInfo(this, entityId);
  }

  _toast(text) {
    const el = this.shadowRoot.getElementById('toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    clearTimeout(this._tt);
    this._tt = setTimeout(() => el.classList.remove('show'), 1800);
  }

  /** Every light fixture: room r (index ri), fixture f (index fi), key "ri-fi". */
  _fxAll() {
    const all = [];
    this._c.rooms.forEach((r, ri) => (r.fixtures || []).forEach((f, fi) => all.push({ r, ri, f, fi, key: `${ri}-${fi}` })));
    return all;
  }

  /** The entities the card shows. */
  _ents() {
    const c = this._c;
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
    ].concat(c.curtains || [], c.tv || [], this._muPlayers());
    c.rooms.forEach((r) => {
      ids.push(r.temp, r.hum, r.climate);
      (r.presence || []).forEach((id) => ids.push(id));
      (r.fixtures || []).forEach((f) => f.ids.forEach((id) => ids.push(id)));
    });
    return ids.filter(Boolean);
  }

  /** What the card shows, as one string: it redraws only when this changes. */
  _signature(hass) {
    const parts = this._ents().map((id) => {
      const st = stateObj(hass, id);
      if (!st) return 'x';
      const a = st.attributes || {};
      return `${st.state}~${a.brightness}~${a.rgb_color}~${a.current_temperature}~${a.temperature}~${a.hvac_action}~${a.current_position}~${a.elevation}~${a.media_title}~${a.shuffle}`;
    });
    parts.push(this._open, this._port);
    return parts.join('|');
  }

  /** What to switch for a fixture: its light, or the light group with exactly its lights, else all its lights. */
  _target(fixture) {
    if (fixture.ids.length === 1) return fixture.ids;
    const key = fixture.ids.slice().sort().join(',');
    if (this._gc[key] === undefined) {
      this._gc[key] = null;
      const states = this._hass.states;
      for (const id in states) {
        if (id.indexOf('light.') !== 0) continue;
        const members = states[id].attributes && states[id].attributes.entity_id;
        if (Array.isArray(members) && members.slice().sort().join(',') === key) {
          this._gc[key] = id;
          break;
        }
      }
    }
    return this._gc[key] ? [this._gc[key]] : fixture.ids;
  }

  _fxState(fixture) {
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

  _occ(room) {
    return (room.presence || []).some((id) => stateOf(this._hass, id) === 'on');
  }

  /** Plan x, y as [left, top] in % of the plan box (turned in portrait). */
  _P(x, y) {
    const fx = (x - VIEW.x) / VIEW.w;
    const fy = (y - VIEW.y) / VIEW.h;
    return this._port ? [100 * fy, 100 * (1 - fx)] : [100 * fx, 100 * fy];
  }

  _pos(x, y) {
    const p = this._P(x, y);
    return `left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%`;
  }

  _build() {
    this._built = true;
    this.shadowRoot.innerHTML = `<style>${CSS}${this._uiCss ? this._uiCss() : ''}</style>${pageHtml(this._c)}`;
    this._wire();
    this._muWire();
    this._railWire();
    this.classList.toggle('v2', this._c.layout !== 'classic');
    this._fit(true);
  }

  /** Sizes the plan to the stage; rebuilds it when the screen turns between landscape and portrait. */
  _fit(force) {
    const sr = this.shadowRoot;
    const stage = sr.getElementById('stage');
    const plan = sr.getElementById('plan');
    if (!stage || !plan) return;
    let box = this.getBoundingClientRect();
    const port = Math.min(box.height, window.innerHeight) > 1.05 * box.width;
    if (port && this._v2()) {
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
    if (port !== this._port || force) {
      this._port = port;
      this._buildPlan();
      this._sig = null;
      if (this._hass) this.hass = this._hass;
      requestAnimationFrame(() => this._fit());
    }
  }

  _buildPlan() {
    const sr = this.shadowRoot;
    const planEl = sr.getElementById('plan');
    const c = this._c;
    const viewBox = this._port ? `0 0 ${VIEW.h} ${VIEW.w}` : `0 0 ${VIEW.w} ${VIEW.h}`;
    const turn = this._port ? `translate(0 ${VIEW.w}) rotate(-90) translate(${-VIEW.x} ${-VIEW.y})` : `translate(${-VIEW.x} ${-VIEW.y})`;
    const isOpen = (r) => OPEN_PLAN.indexOf(r.id) > -1;
    sr.host.classList.toggle('isport', !!this._port);
    const fixtures = this._fxAll();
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
    this._sunO = sunOpenings(c.rooms);
    const svg =
      `<svg class="map" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs><g transform="${turn}">` +
      `${floors}${glows}${sunlightSvg(this._sunO)}${ripplesSvg(c.rooms)}${TV_LIGHT}` +
      `<g pointer-events="none">${FURNITURE}${HOT_TUB}${radiators}${strings}<path class="vtrail" id="vtrail" d=""/></g>` +
      `${WALLS}<g pointer-events="none">${doors}</g>${curtains}</g></svg>`;

    // On top of the plan: room chips, light buttons and badges.
    let over = '';
    c.rooms.forEach((r, ri) => {
      const small = !r.temp && !r.climate && r.id !== 'laundry';
      const at = this._port && r.chipP ? r.chipP : r.chip;
      over += `<div class="rchip${small ? ' sm' : ''}" id="rc${ri}" data-room="${ri}" style="${this._pos(at[0], at[1])}"><div class="n"><span class="dot"></span>${esc(r.name)}</div>${small ? '' : `<div class="v" id="rv${ri}"></div>`}</div>`;
    });
    fixtures.forEach((x) => {
      over += `<div class="fx" id="fx${x.key}" data-fx="${x.key}" style="${this._pos(x.f.x, x.f.y)}" title="${esc(x.f.name)}"><ha-icon icon="${esc(x.f.icon || 'mdi:lightbulb')}"></ha-icon></div>`;
    });
    over += `<div class="bd" id="b-lock" data-more="${esc(c.lock)}" style="${this._pos(500, 125)}"><ha-icon icon="mdi:lock"></ha-icon></div>`;
    over += `<div class="bd" id="b-wash" data-wash="1" style="${this._pos(158, 202)}"><ha-icon icon="mdi:washing-machine"></ha-icon></div>`;
    over += `<div class="bd" id="b-vac" data-more="${esc(c.vacuum)}" style="${this._pos(356, 238)}"><ha-icon icon="mdi:robot-vacuum"></ha-icon><span class="lbl" id="b-vac-l"></span></div>`;
    over += `<div class="vdot" id="vdot" style="${this._pos(356, 238)}"><i class="nose"></i><ha-icon icon="mdi:robot-vacuum"></ha-icon></div>`;
    over += `<div class="bd" id="b-tub" data-more="${esc(c.hot_tub)}" style="${this._pos(1140, 833)}"><ha-icon icon="mdi:hot-tub"></ha-icon></div>`;
    over += `<div class="bd" id="b-smoke" data-more="${esc(c.smoke)}" style="${this._pos(this._port ? 700 : 655, this._port ? 352 : 306)}"><ha-icon icon="mdi:smoke-detector-variant"></ha-icon></div>`;
    planEl.innerHTML = `${svg}<div class="over" id="over">${over}</div>`;
    this._buildExtras();
  }

  /** Taps on the map: hold the washer = laundry emptied, hold a light = its details, drag a brightness bar. */
  _wire() {
    const sr = this.shadowRoot;
    const up = (el, attr) => closestWith(sr, el, attr);
    sr.addEventListener('pointerdown', (ev) => {
      if (up(ev.target, 'data-wash')) {
        this._held = false;
        clearTimeout(this._hold);
        this._hold = setTimeout(() => {
          this._held = true;
          const laundry = this._hass && this._hass.states[this._c.laundry];
          if (laundry && laundry.state === 'on') {
            this._svc('input_boolean', 'turn_off', { entity_id: this._c.laundry });
            this._toast('Marked as emptied');
          } else this._toast('No laundry waiting');
        }, 600);
        return;
      }
      const fx = up(ev.target, 'data-fx');
      const bar = up(ev.target, 'data-bar');
      if (bar) this._barStart(ev, bar);
      else if (fx) {
        this._held = false;
        clearTimeout(this._hold);
        this._hold = setTimeout(() => {
          this._held = true;
          const x = this._fxByKey(fx.getAttribute('data-fx'));
          if (x) this._more(this._target(x.f)[0]);
        }, 550);
      }
    });
    const stop = () => clearTimeout(this._hold);
    sr.addEventListener('pointerup', stop);
    sr.addEventListener('pointercancel', stop);
    sr.addEventListener('pointerleave', stop);
    sr.addEventListener('click', (ev) => {
      const t = ev.target;
      const act = up(t, 'data-act');
      if (act) {
        this._act(act);
        return;
      }
      const fx = up(t, 'data-fx');
      if (fx) {
        if (this._held) {
          this._held = false;
          return;
        }
        const x = this._fxByKey(fx.getAttribute('data-fx'));
        if (x) this._toggleFx(x.f);
        return;
      }
      const cover = up(t, 'data-cover');
      if (cover) {
        this._toggleCover(this._c.curtains[+cover.getAttribute('data-cover')]);
        return;
      }
      const toggle = up(t, 'data-toggle');
      if (toggle) {
        const id = toggle.getAttribute('data-toggle');
        this._svc('switch', 'toggle', { entity_id: id });
        this._toast(`${attrOf(this._hass, id, 'friendly_name') || id} ${stateOf(this._hass, id) === 'on' ? 'off' : 'on'}`);
        return;
      }
      if (t.id === 'wpop') {
        this._wash(false);
        return;
      }
      if (up(t, 'data-wash')) {
        if (this._held) {
          this._held = false;
          return;
        }
        this._wash(true);
        return;
      }
      const more = up(t, 'data-more');
      if (more) {
        this._more(more.getAttribute('data-more'));
        return;
      }
      const room = up(t, 'data-room');
      if (room) {
        const ri = +room.getAttribute('data-room');
        if (this._c.rooms[ri].id === 'laundry') {
          this._wash(true);
          return;
        }
        this._open = this._open === ri ? null : ri;
        this._sig = null;
        this.hass = this._hass;
        return;
      }
      if (t.id === 'alloff' || (up(t, 'id') && up(t, 'id').id === 'alloff')) this._allOff();
    });
  }

  /** Opens (or closes) the laundry popup: the overview card showing only its laundry section. */
  _wash(open) {
    const sr = this.shadowRoot;
    const pop = sr.getElementById('wpop');
    const box = sr.getElementById('wbox');
    if (this._wc) {
      if (this._wc.parentNode) this._wc.parentNode.removeChild(this._wc);
      this._wc = null;
    }
    if (!open) {
      pop.classList.remove('open');
      return;
    }
    if (!customElements.get('overview-panel-card')) {
      this._more(this._c.washer);
      return;
    }
    const card = document.createElement('overview-panel-card');
    card.setConfig({});
    box.appendChild(card);
    this._wc = card;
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
    this._popPos(pop);
  }

  /** Moves the vacuum dot to the robot's position (hidden at the dock) and marks the room it is in. */
  _vacMove() {
    const h = this._hass;
    const c = this._c;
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
    this._vacPt = pt;
    const dot = sr.getElementById('vdot');
    const at = pt || c.vac_dock || [356, 238];
    const p = this._P(at[0], at[1]);
    if (dot) {
      dot.classList.toggle('on', !!pt);
      dot.style.left = p[0].toFixed(3) + '%';
      dot.style.top = p[1].toFixed(3) + '%';
    }
    c.rooms.forEach((r, ri) => {
      const floor = sr.getElementById('fl-' + ri);
      if (floor) floor.classList.toggle('vac', !!pt && inPolygon(pt, r.poly));
    });
    this._vacHist(pos, cx, cy, pt);
  }

  /** Sunlight (from sun.sun) or moonlight falling through the windows, dimmed by cloud. North is up. */
  _sunDraw() {
    const h = this._hass;
    const c = this._c;
    const sr = this.shadowRoot;
    const openings = this._sunO;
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
  _ripples() {
    const h = this._hass;
    const sr = this.shadowRoot;
    const now = Date.now();
    this._c.rooms.forEach((r, ri) => {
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
  _vacHist(pos, cx, cy, pt) {
    const c = this._c;
    const tf = c.vac_tf;
    const key = pos ? pos.last_updated : '';
    if (pos && tf && this._hass.callWS && this._vhKey !== key) {
      this._vhKey = key;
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
          this._vh = ((r && r[c.vacuum_pos]) || [])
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
          this._vacDraw(this._vacPt);
        })
        .catch(() => {});
    }
    this._vacDraw(pt);
  }

  /**
   * Draws the track of the current clean and turns the dot toward where it is heading. A stay of more than
   * 15 min at the dock starts a new track; after a clean the track fades out over 90 s.
   */
  _vacDraw(pt) {
    const sr = this.shadowRoot;
    const path = sr.getElementById('vtrail');
    const dot = sr.getElementById('vdot');
    const now = Date.now();
    let run = [];
    let docked = 0; // when the current stay at the dock began (0: out)
    for (const [tm, p] of this._vh || []) {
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
    const mid = /multitask/i.test(String(stateOf(this._hass, this._c.vacuum_status)));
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
          if (this._port) {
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
  _actX(el) {
    const act = el.getAttribute('data-act');
    const c = this._c;
    if (act === 'heat') {
      this._heat = !this._heat;
      this._sig = null;
      this.hass = this._hass;
      return true;
    }
    if (act === 'night') {
      this._svc('script', 'turn_on', { entity_id: c.goodnight });
      this._toast('Goodnight');
      return true;
    }
    if (act === 'spk') {
      this._svc('media_player', 'media_play_pause', { entity_id: c.player });
      return true;
    }
    if (act === 'cleanroom') {
      const id = el.getAttribute('data-id');
      const name = el.getAttribute('data-n');
      this._svc('xiaomi_miot', 'call_action', { entity_id: c.vacuum, siid: 2, aiid: 16, params: [String(id)] });
      this._toast(`Vacuum heading to ${name.toLowerCase()}`);
      this._sig = null;
      this.hass = this._hass;
      return true;
    }
    if (act === 'vacreturn') {
      this._svc('vacuum', 'return_to_base', { entity_id: c.vacuum });
      this._toast('Vacuum going home');
      this._sig = null;
      this.hass = this._hass;
      return true;
    }
    return false;
  }

  /** The vacuum's status in words (jobName), or null for a status that needs no explaining. */
  _vacLbl(status) {
    const vs = this._hass.states[this._c.vacuum];
    const type = vs ? Number(vs.attributes['vacuum.sweep_mop_type']) : 0;
    const mopPhase = (this._hass.states[MOP_PHASE] || {}).state === 'on';
    return jobName(status || '', type, mopPhase);
  }

  /** The room sheet's "Clean this room" section: send the vacuum there, or home when it is cleaning there. */
  _cleanSec(room) {
    const id = (this._c.vac_rooms || {})[room.id];
    if (id == null) return '';
    const h = this._hass;
    const c = this._c;
    const vs = h.states[c.vacuum];
    const ss = h.states[c.vacuum_status];
    const busy = vacuumBusy(vs ? vs.state : '', ss ? String(ss.state) : '');
    const pt = this._vacPt;
    const here = busy && !!pt && inPolygon(pt, room.poly);
    return `<div class="sec"><div class="h">Clean this room</div><div class="kv"><div class="k"><ha-icon icon="mdi:robot-vacuum"></ha-icon>${here ? 'Cleaning here now' : 'Vacuum this room'}</div><div class="btns"><button class="btn ${here ? 'on' : ''}" data-act="${here ? 'vacreturn' : 'cleanroom'}" data-id="${id}" data-n="${room.name}">${here ? 'Return' : 'Clean'}</button></div></div></div>`;
  }

  /** Adds snow and rain on the balcony, and the speaker. */
  _buildExtras() {
    const sr = this.shadowRoot;
    const g = sr.querySelector('svg.map > g');
    const over = sr.getElementById('over');
    if (!g || !over) return;
    g.insertAdjacentHTML('beforeend', `<g id="wxp" class="wxp" clip-path="url(#cl-balcony)" pointer-events="none">${PRECIPITATION}</g>`);
    const at = this._c.speaker_pos || [600, 468];
    const p = this._P(at[0], at[1]);
    over.insertAdjacentHTML(
      'beforeend',
      `<div class="spk" id="spk" data-act="spk" title="Speaker" style="left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%"><ha-icon icon="mdi:speaker"></ha-icon><i class="ring"></i><i class="ring r2"></i><span class="st" id="spk-t"></span></div>`,
    );
  }

  /** Heat view, TV light, sun and moon, ripples, the UI parts, the speaker and the balcony weather. */
  _extras() {
    const sr = this.shadowRoot;
    const h = this._hass;
    const c = this._c;
    const heatb = sr.getElementById('heatb');
    if (heatb) heatb.classList.toggle('on', !!this._heat);
    c.rooms.forEach((r, ri) => {
      const floor = sr.getElementById(`fl-${ri}`);
      if (!floor) return;
      const t = this._heat ? this._roomTemp((r.heat_from && this._c.rooms.find((x) => x.id === r.heat_from)) || r).t : null;
      floor.style.fill = t != null ? `rgba(${tempRgb(t).join(',')},.32)` : '';
    });
    const tv = sr.querySelector('path.tv');
    const tvOn = (c.tv || []).some((id) => ['on', 'playing', 'paused', 'idle'].indexOf(stateOf(h, id)) > -1);
    if (tv) tv.classList.toggle('on', tvOn);
    const tvLight = sr.getElementById('tvl');
    if (tvLight) tvLight.classList.toggle('on', tvOn);
    this._sunDraw();
    this._ripples();
    this._muDraw();
    this._headDraw();
    this._railDraw();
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

  _fxByKey(key) {
    return this._fxAll().find((x) => x.key === key);
  }

  _toggleFx(fixture) {
    const q = this._fxState(fixture);
    if (q.na) this._toast(`${fixture.name} is offline`);
    else this._svc('light', q.on ? 'turn_off' : 'turn_on', { entity_id: this._target(fixture) });
  }

  _toggleCover(id) {
    const pos = attrOf(this._hass, id, 'current_position');
    const open = pos != null ? pos > 50 : stateOf(this._hass, id) === 'open';
    this._svc('cover', open ? 'close_cover' : 'open_cover', { entity_id: id });
    this._toast(open ? 'Closing curtain' : 'Opening curtain');
  }

  /** Every light on the map off. */
  _allOff() {
    const btn = this.shadowRoot.getElementById('alloff');
    this._arm = false;
    clearTimeout(this._armT);
    btn.classList.remove('arm');
    this.shadowRoot.getElementById('alloff-t').textContent = 'All off';
    const ids = [];
    this._fxAll().forEach((x) =>
      x.f.ids.forEach((id) => {
        if (stateOf(this._hass, id) === 'on') ids.push(id);
      }),
    );
    if (ids.length) this._svc('light', 'turn_off', { entity_id: ids });
    this._toast(ids.length ? 'All lights off' : 'Already dark');
  }

  /** A data-act button: header buttons, and in the room sheet thermostat, lights, scenes and buttons. */
  _act(el) {
    if (this._actX(el)) return;
    const act = el.getAttribute('data-act');
    const h = this._hass;
    const room = this._open != null ? this._c.rooms[this._open] : null;
    if (act === 'wclose') {
      this._wash(false);
      return;
    }
    if (act === 'close') {
      this._open = null;
      this._sig = null;
      this.hass = h;
      return;
    }
    if (act === 'tg') {
      const x = this._fxByKey(el.getAttribute('data-k'));
      if (x) this._toggleFx(x.f);
      return;
    }
    if (act === 'scene') {
      this._svc('scene', 'turn_on', { entity_id: el.getAttribute('data-e') });
      this._toast(el.textContent.trim());
      return;
    }
    if (act === 'temp' && room && room.climate) {
      // one step up or down; sent to HA once the taps stop
      const step = parseFloat(attrOf(h, room.climate, 'target_temp_step')) || 0.5;
      const current = this._pend[room.climate] != null ? this._pend[room.climate] : parseFloat(attrOf(h, room.climate, 'temperature'));
      if (!Number.isFinite(current)) return;
      const min = parseFloat(attrOf(h, room.climate, 'min_temp')) || 5;
      const max = parseFloat(attrOf(h, room.climate, 'max_temp')) || 30;
      const target = clamp(Math.round((current + step * +el.getAttribute('data-d')) / step) * step, min, max);
      this._pend[room.climate] = target;
      const val = this.shadowRoot.getElementById('tgt-v');
      if (val) val.textContent = `${oneDecimal(target)}°`;
      clearTimeout(this._tmpT);
      const id = room.climate;
      this._tmpT = setTimeout(() => {
        this._svc('climate', 'set_temperature', { entity_id: id, temperature: target }).then(() =>
          setTimeout(() => {
            delete this._pend[id];
          }, 4e3),
        );
      }, 900);
      return;
    }
    if (act === 'mode' && room && room.climate) this._svc('climate', 'set_hvac_mode', { entity_id: room.climate, hvac_mode: el.getAttribute('data-m') });
    else if (act === 'svc') {
      const [domain, service] = el.getAttribute('data-s').split('.');
      this._svc(domain, service, { entity_id: el.getAttribute('data-e') });
    } else if (act === 'more') this._more(el.getAttribute('data-e'));
  }

  /** Drag on a brightness bar in the room sheet; sets the light when let go (under 2 % = off). */
  _barStart(ev, bar) {
    const x = this._fxByKey(bar.getAttribute('data-bar'));
    if (!x) return;
    ev.preventDefault();
    this._drag = true;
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
      const target = this._target(x.f);
      const done = pct < 2 ? this._svc('light', 'turn_off', { entity_id: target }) : this._svc('light', 'turn_on', { entity_id: target, brightness_pct: pct });
      Promise.resolve(done).then(() =>
        setTimeout(() => {
          this._drag = false;
          this._sig = null;
          this.hass = this._hass;
        }, 700),
      );
    };
    bar.addEventListener('pointermove', move);
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', end);
  }

  _clock() {
    const sr = this.shadowRoot;
    const el = sr.getElementById('time');
    if (!el) return;
    const tz = this._c.time_zone;
    const now = new Date();
    try {
      el.textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
      sr.getElementById('date').textContent = now.toLocaleDateString(
        'en-GB',
        Object.assign(this._v2() ? { weekday: 'long', month: 'long' } : { weekday: 'short', month: 'short' }, { day: 'numeric', timeZone: tz }),
      );
    } catch (e) {
      el.textContent = now.toTimeString().slice(0, 5);
    }
  }

  _bg() {
    return skyGradient(skyPhase(attrOf(this._hass, this._c.sun, 'elevation')));
  }

  _set(id, text) {
    const el = this.shadowRoot.getElementById(id);
    if (el && el.textContent !== text) el.textContent = text;
  }

  /** Draws everything from the current HA state. */
  _update() {
    const sr = this.shadowRoot;
    const h = this._hass;
    const c = this._c;
    if (!sr.getElementById('over')) return;
    sr.getElementById('bg').style.background = this._bg();
    this._clock();
    sr.host.classList.toggle('alarmon', stateOf(h, c.smoke) === 'on');

    // Lights: buttons, glow on the floor, light strings
    let lit = 0;
    let ready = 0;
    const litRooms = new Set();
    this._fxAll().forEach((x) => {
      const q = this._fxState(x.f);
      const rgb = q.rgb.join(',');
      if (!q.na) ready++;
      if (q.on) {
        lit++;
        litRooms.add(x.r.name);
      }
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
    const heating = [];
    c.rooms.forEach((r, ri) => {
      const occ = this._occ(r);
      const heat = this._heating(r);
      if (heat) heating.push(r.name);
      const floor = sr.getElementById(`fl-${ri}`);
      if (floor) {
        floor.classList.toggle('occ', occ);
        floor.classList.toggle('sel', this._open === ri);
      }
      const chip = sr.getElementById(`rc${ri}`);
      if (chip) {
        chip.classList.toggle('occ', occ);
        chip.classList.toggle('sel', this._open === ri);
      }
      const rad = sr.getElementById(`rd${ri}`);
      if (rad) rad.classList.toggle('heat', heat);
      const val = sr.getElementById(`rv${ri}`);
      if (val) {
        let text = '';
        if (r.id === 'laundry') text = this._washerText(true);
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
    const running = this._washerRunning();
    const wash = sr.getElementById('b-wash');
    if (wash) wash.className = 'bd ' + (running ? 'act spin' : stateOf(h, c.laundry) === 'on' ? 'wait' : stateOf(h, c.washer) === 'finished' ? 'warn' : '');
    const vac = stateOf(h, c.vacuum);
    const vstatus = stateOf(h, c.vacuum_status);
    const vacBadge = sr.getElementById('b-vac');
    if (vacBadge) {
      const out = vac === 'cleaning' || vac === 'returning' || (/sweep|mop|clean|return/i.test(vstatus) && !/wash|dry/i.test(vstatus));
      vacBadge.className = 'bd ' + (out ? 'act' : vac === 'error' ? 'bad' : '');
    }
    this._vacMove();
    const battery = numberOf(h, c.vacuum_battery);
    this._set(
      'b-vac-l',
      vac === 'cleaning'
        ? this._vacLbl(vstatus) || 'Cleaning'
        : vac === 'error'
          ? 'Error'
          : vac === 'returning'
            ? 'Returning'
            : `${this._vacLbl(vstatus) || words(vstatus)}${battery != null ? ` · ${Math.round(battery)}%` : ''}`,
    );

    // Header chips (layout classic shows them all)
    const weather = stateOf(h, c.weather);
    const outside = numberOf(h, c.outside_temp);
    const forecastTemp = parseFloat(attrOf(h, c.weather, 'temperature'));
    sr.getElementById('c-wx-i').setAttribute('icon', weatherIcon(weather));
    this._set(
      'c-wx-a',
      this._v2()
        ? Number.isFinite(forecastTemp)
          ? `${Math.round(forecastTemp)}°`
          : `${oneDecimal(outside)}°`
        : `${oneDecimal(outside != null ? outside : forecastTemp)}° outside`,
    );
    this._set('c-wx-b', WEATHER_WORDS[weather] || words(weather));
    sr.getElementById('c-li-i').style.setProperty('--cc', lit ? '#ffd27a' : 'rgba(255,255,255,.6)');
    this._set('c-li-a', lit ? `${lit} light${lit === 1 ? '' : 's'} on` : 'All dark');
    this._set('c-li-b', lit ? `${litRooms.size} room${litRooms.size === 1 ? '' : 's'} lit` : `${ready} lights ready`);
    const lockIcon = sr.getElementById('c-lk-i');
    lockIcon.setAttribute('icon', lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant');
    lockIcon.style.setProperty('--cc', lock === 'locked' ? '#7dffb0' : '#ffb347');
    this._set('c-lk-a', lock === 'locked' ? 'Locked' : isMissing(lock) ? 'Lock offline' : words(lock));
    this._set('c-lk-b', doorOpen ? 'Door open' : 'Door closed');
    sr.getElementById('c-ht-i').style.setProperty('--cc', heating.length ? '#ffa45c' : 'rgba(255,255,255,.6)');
    this._set('c-ht-a', heating.length ? `Heating ${heating.length}` : 'Heat idle');
    this._set('c-ht-b', heating.length ? heating.join(', ') : 'All rooms at target');
    this._extras();
    this._renderSheet();
  }

  _washerRunning() {
    const op = stateOf(this._hass, this._c.washer);
    return WASHER_RUNNING.indexOf(String(op).toLowerCase().replace(/ /g, '')) > -1;
  }

  /** The washer in a few words; `long` for the room chip and sheet ("Washer idle" rather than "Idle"). */
  _washerText(long) {
    const h = this._hass;
    const op = stateOf(h, this._c.washer);
    const left = numberOf(h, this._c.washer_left);
    if (!this._washerRunning() && stateOf(h, this._c.laundry) === 'on') return long ? 'Empty washer' : 'Empty';
    if (this._washerRunning()) {
      const unit = attrOf(h, this._c.washer_left, 'unit_of_measurement');
      const min = left == null ? null : unit === 's' ? Math.round(left / 60) : unit === 'h' ? Math.round(60 * left) : Math.round(left);
      return min != null ? `${min} min left` : 'Running';
    }
    if (isMissing(op)) return long ? 'Washer offline' : 'Offline';
    if (op === 'finished') return 'Done';
    if (long) return `Washer ${op === 'inactive' ? 'idle' : words(op).toLowerCase()}`;
    return op === 'inactive' ? 'Idle' : words(op);
  }

  /** The room sheet: slides in from the right (landscape) or up from the bottom (portrait). */
  _renderSheet() {
    const sr = this.shadowRoot;
    const sheet = sr.getElementById('sheet');
    const h = this._hass;
    const c = this._c;
    const side = !this._port;
    sheet.classList.toggle('open', this._open != null);
    if (side) {
      Object.assign(sheet.style, { top: u(14.8), bottom: u(2.2), right: u(2.2), left: 'auto', width: u(50), height: 'auto', transform: this._open != null ? 'none' : 'translateX(110%)' });
    } else {
      Object.assign(sheet.style, { left: u(2.2), right: u(2.2), bottom: u(2.2), top: 'auto', width: 'auto', height: '58%', transform: this._open != null ? 'none' : 'translateY(110%)' });
    }
    if (!side && this._v2() && this._open != null) {
      // phone: the lower part of what is on screen
      if (!sheet._vb) sheet._vb = this._visBox();
      Object.assign(sheet.style, { top: Math.round(sheet._vb.top + 0.4 * sheet._vb.h) + 'px', bottom: 'auto', height: Math.round(0.6 * sheet._vb.h - 10) + 'px' });
    } else sheet._vb = null;
    if (this._open == null) return;
    const ri = this._open;
    const room = c.rooms[ri];
    if (!room) return;
    const rt = this._roomTemp(room);
    const nFx = (room.fixtures || []).length;
    const sub =
      rt.t != null ? `${oneDecimal(rt.t)}°${rt.hu != null ? ` · ${Math.round(rt.hu)}%` : ''}` : room.id === 'laundry' ? esc(this._washerText(true)) : `${nFx} light${nFx === 1 ? '' : 's'}`;
    sr.getElementById('sh-head').innerHTML = `<ha-icon icon="${esc(room.icon)}"></ha-icon><div class="ttl">${esc(room.name)}<div class="sub">${sub}${this._occ(room) ? ' · someone here' : ''}</div></div><button class="x" data-act="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button>`;

    let body = '';
    if (room.climate && stateObj(h, room.climate)) {
      const heat = this._heating(room);
      const target = this._pend[room.climate] != null ? this._pend[room.climate] : parseFloat(attrOf(h, room.climate, 'temperature'));
      const mode = stateOf(h, room.climate);
      const modes = (attrOf(h, room.climate, 'hvac_modes') || []).filter((m) => ['off', 'heat', 'auto'].indexOf(m) > -1);
      const modeButtons = modes.map((m) => `<button class="btn ${m === mode ? (m === 'heat' ? 'hot' : 'on') : ''}" data-act="mode" data-m="${esc(m)}">${esc(cap(m))}</button>`).join('');
      body += `<div class="sec"><div class="h">Climate</div><div class="clim ${heat ? 'heat' : ''}"><div><div class="big">${oneDecimal(parseFloat(attrOf(h, room.climate, 'current_temperature')))}<small>°C</small></div><div class="st"><ha-icon icon="mdi:radiator"></ha-icon>${heat ? 'Heating' : mode === 'off' ? 'Off' : 'Idle'}</div></div><div></div><div class="tgt"><button class="rb" data-act="temp" data-d="-1" aria-label="Lower"><ha-icon icon="mdi:minus"></ha-icon></button><div class="val" id="tgt-v">${Number.isFinite(target) ? `${oneDecimal(target)}°` : '–'}</div><button class="rb" data-act="temp" data-d="1" aria-label="Higher"><ha-icon icon="mdi:plus"></ha-icon></button></div></div>${modes.length > 1 ? `<div class="btns" style="margin-top:${u(1.2)}">${modeButtons}</div>` : ''}</div>`;
    }
    if ((room.fixtures || []).length) {
      const rows = room.fixtures
        .map((f, fi) => {
          const key = `${ri}-${fi}`;
          const q = this._fxState(f);
          const rgb = q.rgb.join(',');
          const note = q.na ? 'Offline' : q.on ? (f.ids.length > 1 && q.n < q.of ? `${q.n} of ${q.of} on` : '') : 'Off';
          if (f.hide_na && q.na) return '';
          return `<div class="row" style="--lc:${rgb}"><button class="tg ${q.on ? 'on' : ''}" data-act="tg" data-k="${key}" aria-label="Toggle ${esc(f.name)}"><ha-icon icon="${esc(f.icon || 'mdi:lightbulb')}"></ha-icon></button><div class="nm">${esc(f.name)}<small id="pc${key}">${q.on ? `${q.pct}%` : esc(note)}${q.on && note ? ` · ${esc(note)}` : ''}</small></div><div class="bar ${q.on ? '' : 'off'}" data-bar="${key}" style="--p:${q.on ? q.pct : 0}%"><i></i></div></div>`;
        })
        .join('');
      body += `<div class="sec"><div class="h">Lights<button class="h-off${room.fixtures.some((f) => this._fxState(f).on) ? '' : ' none'}" data-roff="${ri}">All off</button></div>${rows}</div>`;
    }
    body += this._cleanSec(room);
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
        `Front door · ${esc(words(lock))}`,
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
      body += `<div class="sec"><div class="h">Washer</div>${kv('mdi:washing-machine', esc(this._washerText(true)), `<div class="btns"><button class="btn" data-act="more" data-e="${esc(c.washer)}">Details</button></div>`)}</div>`;
    }
    const bodyEl = sr.getElementById('sh-body');
    const scroll = bodyEl.scrollTop;
    bodyEl.innerHTML = body;
    bodyEl.scrollTop = scroll;
  }
}
