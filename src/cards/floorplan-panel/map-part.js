// The floor plan: building it (turned a quarter in portrait), its taps (lights, curtains, badges, rooms,
// the washer), and drawing it from HA state (light buttons and strings, rooms, radiators, door, curtains,
// badges, the TV, motion ripples, the speaker and the balcony weather).

import { tempColor } from '../../shared/dial.js';
import { attrOf, isMissing, numberOf, openMoreInfo, stateOf, stateText } from '../../shared/ha.js';
import { oneDecimal } from '../../shared/num.js';
import { esc } from '../../shared/text.js';
import { OPEN_PLAN } from './config.js';
import { closestWith } from './dom.js';
import { VIEW, points } from './geometry.js';
import { CELL, GRID } from './glow-part.js';
import { DEFS, DOORS, FURNITURE, HOT_TUB, PRECIPITATION, RADIATOR_GLOW, SHOWER_STEAM, TV_LIGHT, WALLS, ripplesSvg } from './plan.js';
import { ShowerSteam, WINDOW } from './shower.js';
import { bathroomHumidity } from './summary.js';
import { vacuumJob } from './vacuum.js';

export class MapPart {
  constructor(card) {
    this.card = card;
    this.heldDown = false; // a light or the washer was held: skip the click that follows
    this.holdTimer = null;
    this.shower = new ShowerSteam(); // is someone showering: from the bathroom's humidity and how fast it changes
    this.showerHistory = false; // the last minutes of bathroom humidity were asked from HA
  }

  /** Builds the plan for the current orientation: the drawing, and on top of it chips, buttons and badges. */
  build() {
    const card = this.card;
    const sr = card.shadowRoot;
    const planEl = sr.getElementById('plan');
    const c = card.config;
    const port = card.portrait;
    const viewBox = port ? `0 0 ${VIEW.h} ${VIEW.w}` : `0 0 ${VIEW.w} ${VIEW.h}`;
    const turn = port ? `translate(0 ${VIEW.w}) rotate(-90) translate(${-VIEW.x} ${-VIEW.y})` : `translate(${-VIEW.x} ${-VIEW.y})`;
    const isOpen = (r) => OPEN_PLAN.indexOf(r.id) > -1;
    sr.host.classList.toggle('isport', !!port);
    const fixtures = card.fixtures();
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
    const lightImage = (n) => `<image class="lm" id="lm${n}" x="${GRID.x}" y="${GRID.y}" width="${GRID.w * CELL}" height="${GRID.h * CELL}" preserveAspectRatio="none" opacity="0"/>`;
    const glows = `<g class="glow" clip-path="url(#cl-floor)">${lightImage(0)}${lightImage(1)}</g>`;
    card.glow.reset();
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
      `${floors}${glows}${ripplesSvg(c.rooms)}${TV_LIGHT}` +
      `<g pointer-events="none">${FURNITURE}${HOT_TUB}${SHOWER_STEAM}${radiators}${strings}<path class="vtrail" id="vtrail" d=""/></g>` +
      `${WALLS}<g pointer-events="none">${doors}</g>${curtains}</g></svg>`;

    // On top of the plan: room chips, light buttons and badges.
    const at = (x, y) => card.planStyle(x, y);
    let over = '';
    c.rooms.forEach((r, ri) => {
      const small = !r.temp && !r.climate && r.id !== 'laundry';
      const p = port && r.chipP ? r.chipP : r.chip;
      over += `<div class="rchip${small ? ' sm' : ''}" id="rc${ri}" data-room="${ri}" style="${at(p[0], p[1])}"><div class="n"><span class="dot"></span>${esc(r.name)}</div>${small ? '' : `<div class="v" id="rv${ri}"></div>`}</div>`;
    });
    fixtures.forEach((x) => {
      over += `<div class="fx" id="fx${x.key}" data-fx="${x.key}" style="${at(x.f.x, x.f.y)}" title="${esc(x.f.name)}"><ha-icon icon="${esc(x.f.icon || 'mdi:lightbulb')}"></ha-icon></div>`;
    });
    over += `<div class="bd" id="b-lock" data-more="${esc(c.lock)}" style="${at(500, 125)}"><ha-icon icon="mdi:lock"></ha-icon></div>`;
    over += `<div class="bd" id="b-wash" data-wash="1" style="${at(158, 202)}"><ha-icon icon="mdi:washing-machine"></ha-icon></div>`;
    over += `<div class="bd" id="b-vac" data-more="${esc(c.vacuum)}" style="${at(356, 238)}"><ha-icon icon="mdi:robot-vacuum"></ha-icon><span class="lbl" id="b-vac-l"></span></div>`;
    over += `<div class="vdot" id="vdot" style="${at(356, 238)}"><i class="nose"></i><ha-icon icon="mdi:robot-vacuum"></ha-icon></div>`;
    over += `<div class="bd" id="b-tub" data-more="${esc(c.hot_tub)}" style="${at(1140, 833)}"><ha-icon icon="mdi:hot-tub"></ha-icon></div>`;
    over += `<div class="bd" id="b-smoke" data-more="${esc(c.smoke)}" style="${at(port ? 700 : 655, port ? 352 : 306)}"><ha-icon icon="mdi:smoke-detector-variant"></ha-icon></div>`;
    planEl.innerHTML = `${svg}<div class="over" id="over">${over}</div>`;
    this.addExtras();
  }

  /** Adds snow and rain on the balcony, and the speaker. */
  addExtras() {
    const card = this.card;
    const sr = card.shadowRoot;
    const g = sr.querySelector('svg.map > g');
    const over = sr.getElementById('over');
    if (!g || !over) return;
    g.insertAdjacentHTML('beforeend', `<g id="wxp" class="wxp" clip-path="url(#cl-balcony)" pointer-events="none">${PRECIPITATION}</g>`);
    const at = card.config.speaker_pos || [600, 468];
    const p = card.planPercent(at[0], at[1]);
    over.insertAdjacentHTML(
      'beforeend',
      `<div class="spk" id="spk" data-act="spk" title="Speaker" style="left:${p[0].toFixed(3)}%;top:${p[1].toFixed(3)}%"><ha-icon icon="mdi:speaker"></ha-icon><i class="ring"></i><i class="ring r2"></i><span class="st" id="spk-t"></span></div>`,
    );
  }

  /** Taps on the map: hold the washer = laundry emptied, hold a light = its details, drag a brightness bar. */
  wire() {
    const card = this.card;
    const sr = card.shadowRoot;
    const up = (el, attr) => closestWith(sr, el, attr);
    sr.addEventListener('pointerdown', (ev) => {
      if (up(ev.target, 'data-wash')) {
        this.heldDown = false;
        clearTimeout(this.holdTimer);
        this.holdTimer = setTimeout(() => {
          this.heldDown = true;
          const laundry = card.hass && card.hass.states[card.config.laundry];
          if (laundry && laundry.state === 'on') {
            card.call('input_boolean', 'turn_off', { entity_id: card.config.laundry });
            card.toast('Marked as emptied');
          } else card.toast('No laundry waiting');
        }, 600);
        return;
      }
      const fx = up(ev.target, 'data-fx');
      const bar = !up(ev.target, 'data-k') && up(ev.target, 'data-bar'); // not its on/off button
      if (bar) card.sheet.dragBar(ev, bar);
      else if (fx) {
        this.heldDown = false;
        clearTimeout(this.holdTimer);
        this.holdTimer = setTimeout(() => {
          this.heldDown = true;
          const x = card.fixtureByKey(fx.getAttribute('data-fx'));
          if (x) openMoreInfo(card, card.lightTarget(x.f)[0]);
        }, 550);
      }
    });
    const stop = () => clearTimeout(this.holdTimer);
    sr.addEventListener('pointerup', stop);
    sr.addEventListener('pointercancel', stop);
    sr.addEventListener('pointerleave', stop);
    sr.addEventListener('click', (ev) => {
      const t = ev.target;
      const act = up(t, 'data-act');
      if (act) {
        card.action(act);
        return;
      }
      const fx = up(t, 'data-fx');
      if (fx) {
        if (this.heldDown) {
          this.heldDown = false;
          return;
        }
        const x = card.fixtureByKey(fx.getAttribute('data-fx'));
        if (x) card.toggleFixture(x.f);
        return;
      }
      const cover = up(t, 'data-cover');
      if (cover) {
        this.toggleCover(card.config.curtains[+cover.getAttribute('data-cover')]);
        return;
      }
      const toggle = up(t, 'data-toggle');
      if (toggle) {
        const id = toggle.getAttribute('data-toggle');
        card.call('switch', 'toggle', { entity_id: id });
        card.toast(`${attrOf(card.hass, id, 'friendly_name') || id} ${stateOf(card.hass, id) === 'on' ? 'off' : 'on'}`);
        return;
      }
      if (t.id === 'wpop') {
        card.laundry.open(false);
        return;
      }
      if (up(t, 'data-wash')) {
        if (this.heldDown) {
          this.heldDown = false;
          return;
        }
        card.laundry.open(true);
        return;
      }
      const more = up(t, 'data-more');
      if (more) {
        openMoreInfo(card, more.getAttribute('data-more'));
        return;
      }
      const room = up(t, 'data-room');
      if (room) {
        const ri = +room.getAttribute('data-room');
        if (card.config.rooms[ri].id === 'laundry') {
          card.laundry.open(true);
          return;
        }
        card.showRoom(card.room === ri ? null : ri);
      }
    });
  }

  toggleCover(id) {
    const card = this.card;
    const pos = attrOf(card.hass, id, 'current_position');
    const open = pos != null ? pos > 50 : stateOf(card.hass, id) === 'open';
    card.call('cover', open ? 'close_cover' : 'open_cover', { entity_id: id });
    card.toast(open ? 'Closing curtain' : 'Opening curtain');
  }

  /** Lights, rooms, the door, curtains, badges and the robot from HA state. */
  /**
   * Once: the bathroom's humidity of the last few minutes from HA's history, so a rise or fall that began
   * before the card loaded still counts. Redraws if it got any.
   */
  loadShowerHistory(id) {
    const h = this.card.hass;
    if (this.showerHistory || !id || !h || !h.callWS) return;
    this.showerHistory = true;
    Promise.resolve(
      h.callWS({
        type: 'history/history_during_period',
        start_time: new Date(Date.now() - WINDOW).toISOString(),
        entity_ids: [id],
        minimal_response: true,
        no_attributes: true,
        significant_changes_only: false,
      }),
    )
      .then((r) => {
        const rows = (r && r[id]) || [];
        // whole ms, as Date.parse reads the live state's time, so the newest reading isn't counted twice
        rows.forEach((o) => this.shower.add(Math.floor(1e3 * (o.lu != null ? o.lu : o.lc)), parseFloat(o.s)));
        if (rows.length) this.card.refresh();
      })
      .catch(() => {});
  }

  draw() {
    const card = this.card;
    const sr = card.shadowRoot;
    const h = card.hass;
    const c = card.config;

    // Lights: buttons, glow on the floor, light strings
    const lamps = [];
    card.fixtures().forEach((x) => {
      const q = card.fixtureState(x.f);
      const rgb = q.rgb.join(',');
      const btn = sr.getElementById(`fx${x.key}`);
      if (btn) {
        btn.classList.toggle('on', q.on);
        btn.classList.toggle('na', !!q.na);
        btn.style.display = x.f.hide_na && q.na ? 'none' : '';
        btn.style.setProperty('--lc', rgb);
        btn.title = `${x.f.name}${q.on ? ` · ${q.pct}%` : ''}`;
      }
      if (q.on && x.f.r) lamps.push({ key: x.key, f: x.f, pct: q.pct, rgb: q.rgb });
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
    card.glow.setLamps(lamps);

    // Rooms: presence, open sheet, radiators, temperature chips
    c.rooms.forEach((r, ri) => {
      const occ = card.occupied(r);
      const heat = card.heating(r);
      const floor = sr.getElementById(`fl-${ri}`);
      if (floor) {
        floor.classList.toggle('occ', occ);
        floor.classList.toggle('sel', card.room === ri);
      }
      const chip = sr.getElementById(`rc${ri}`);
      if (chip) {
        chip.classList.toggle('occ', occ);
        chip.classList.toggle('sel', card.room === ri);
      }
      const rad = sr.getElementById(`rd${ri}`);
      if (rad) rad.classList.toggle('heat', heat);
      const val = sr.getElementById(`rv${ri}`);
      if (val) {
        let text = '';
        if (r.id === 'laundry') text = card.washerText();
        else {
          const rt = card.roomTemp(r);
          text = `${oneDecimal(rt.t)}°${rt.hu != null ? ` · ${Math.round(rt.hu)}%` : ''}`;
        }
        if (val.textContent !== text) val.textContent = text;
        if (r.id !== 'laundry') {
          const rt = card.roomTemp(r);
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
    const shower = sr.getElementById('shsteam');
    if (shower) {
      const b = bathroomHumidity(h, c.rooms);
      this.loadShowerHistory(b.id);
      const k = this.shower.update(b.here, b.rest, b.at, Date.now());
      shower.style.opacity = k ? (0.35 + 0.65 * k).toFixed(2) : '0';
      shower.querySelector('.steam').classList.toggle('on', k > 0);
    }
    const smoke = sr.getElementById('b-smoke');
    if (smoke) smoke.className = 'bd ' + (stateOf(h, c.smoke) === 'on' ? 'bad' : 'good');
    const running = card.washerState().running;
    const wash = sr.getElementById('b-wash');
    if (wash) wash.className = 'bd ' + (running ? 'act spin' : stateOf(h, c.laundry) === 'on' ? 'wait' : stateOf(h, c.washer) === 'finished' ? 'warn' : '');
    const vac = stateOf(h, c.vacuum);
    const vstatus = stateOf(h, c.vacuum_status);
    const vacBadge = sr.getElementById('b-vac');
    if (vacBadge) {
      const out = vac === 'cleaning' || vac === 'returning' || (/sweep|mop|clean|return/i.test(vstatus) && !/wash|dry/i.test(vstatus));
      vacBadge.className = 'bd ' + (out ? 'act' : vac === 'error' ? 'bad' : '');
    }
    card.robot.move();
    const battery = numberOf(h, c.vacuum_battery);
    card.setText(
      'b-vac-l',
      vac === 'cleaning'
        ? vacuumJob(h, c, vstatus) || 'Cleaning'
        : vac === 'error'
          ? 'Error'
          : vac === 'returning'
            ? 'Returning'
            : `${vacuumJob(h, c, vstatus) || stateText(vstatus)}${battery != null ? ` · ${Math.round(battery)}%` : ''}`,
    );
  }

  /** The TV and its light on the floor. */
  drawTv() {
    const card = this.card;
    const sr = card.shadowRoot;
    const tv = sr.querySelector('path.tv');
    const tvOn = (card.config.tv || []).some((id) => ['on', 'playing', 'paused', 'idle'].indexOf(stateOf(card.hass, id)) > -1);
    if (tv) tv.classList.toggle('on', tvOn);
    const tvLight = sr.getElementById('tvl');
    if (tvLight) tvLight.classList.toggle('on', tvOn);
  }

  /** One soft ripple when a room's motion or presence sensor turns on (timed from HA's last_changed). */
  drawRipples() {
    const card = this.card;
    const h = card.hass;
    const sr = card.shadowRoot;
    const now = Date.now();
    card.config.rooms.forEach((r, ri) => {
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

  /** The speaker on the map (rings while it plays, what plays beside it) and snow or rain on the balcony. */
  drawSpeakerAndWeather() {
    const card = this.card;
    const sr = card.shadowRoot;
    const h = card.hass;
    const c = card.config;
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
}
