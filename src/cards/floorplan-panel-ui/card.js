// The Home Map's dashboard parts, on top of the map card (../floorplan-panel/card.js): the summary
// header and alert chip, the side panel (music, weather, vacuum button, lights) and the music popup.
// The map card calls _uiCss _muWire _railWire _muPlayers _v2 _visBox _popPos _muDraw _headDraw _railDraw;
// these parts use its _fxAll _fxState _roomTemp _target _toast _more _wash _allOff _vacLbl _set _svc.

import { ICON_PATHS, LIBRARY_TABS, fetchLibrary, musicAssistantPlayers, readPlayer, setVolume } from '../../shared/music.js';
import { esc, humanize } from '../../shared/text.js';
import { weatherIcon } from '../../shared/weather.js';
import { DOWNSTAIRS, HOT_TUB_POWER, VACUUM_ROOM } from '../floorplan-panel/entities.js';
import { closestWith } from '../floorplan-panel/dom.js';
import { inPolygon } from '../floorplan-panel/geometry.js';
import { vacuumBusy } from '../floorplan-panel/vacuum.js';
import { UI_CSS } from './styles.js';

/** A player button icon (shared music icons); `attrs` go on the svg, e.g. ' id="mu-pp"'. */
const icon = (name, attrs = '') => `<svg${attrs} viewBox="0 0 24 24" aria-hidden="true">${ICON_PATHS[name]}</svg>`;

/** What a player is playing, to see when it starts something new. */
const playSig = (st) => `${(st || {}).state}|${((st || {}).attributes || {}).media_title}|${((st || {}).attributes || {}).media_content_id}`;

/** Weather words in the side panel. */
const RAIL_WEATHER_WORDS = {
  'clear-night': 'Clear',
  partlycloudy: 'Partly cloudy',
  'lightning-rainy': 'Thunder and rain',
  'snowy-rainy': 'Sleet',
  'windy-variant': 'Windy and cloudy',
  exceptional: 'Unusual weather',
};

/** Weather words in the morning summary line. */
const MORNING_WORDS = {
  'clear-night': 'clear',
  sunny: 'sunny',
  partlycloudy: 'partly cloudy',
  'lightning-rainy': 'thunder and rain',
  'snowy-rainy': 'sleet',
  'windy-variant': 'windy',
  exceptional: 'unusual weather',
};

const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** The map card class `Base` with the dashboard parts. */
export const withDashboard = (Base) =>
  class FloorplanPanelCard extends Base {
    _uiCss() {
      return UI_CSS;
    }

    // ----- music popup: hold the speaker on the map, or the list button in the side panel -----

    _muWire() {
      const sr = this.shadowRoot;
      const up = (el, attr) => closestWith(sr, el, attr);
      const isSpk = (t) => {
        const s = up(t, 'data-act');
        return !!s && s.getAttribute('data-act') === 'spk';
      };
      const stop = () => clearTimeout(this._muT);
      sr.addEventListener(
        'pointerdown',
        (ev) => {
          if (isSpk(ev.target)) {
            this._muHeld = false;
            stop();
            this._muT = setTimeout(() => {
              this._muHeld = true;
              this._music(true);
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
          if (isSpk(t) && this._muHeld) {
            this._muHeld = false;
            ev.stopPropagation();
            return;
          }
          if (t.id === 'mpop') {
            ev.stopPropagation();
            this._music(false);
            return;
          }
          const m = up(t, 'data-mu');
          if (m) {
            ev.stopPropagation();
            this._muAct(m);
          }
        },
        true,
      );
      sr.addEventListener(
        'change',
        (ev) => {
          const t = ev.target;
          if (t && t.hasAttribute && t.hasAttribute('data-mvol')) setVolume((d, s, data) => this._hass.callService(d, s, data), this._muP(), t.value);
        },
        true,
      );
    }

    _muPlayers() {
      return musicAssistantPlayers(this._hass);
    }

    /** The player the popup controls: this speaker if it is playing, else whatever plays, else the one picked. */
    _muP() {
      const h = this._hass;
      const c = this._c;
      const players = this._muPlayers();
      const is = (id, s) => h.states[id] && h.states[id].state === s;
      if (is(c.player, 'playing')) return c.player;
      return players.find((id) => is(id, 'playing')) || (is(c.player, 'paused') ? c.player : players.find((id) => is(id, 'paused'))) || this._muSel || c.player;
    }

    /** Phone layout: the card is taller than the screen, so popups go where the user is looking. */
    _visBox() {
      const r = this.getBoundingClientRect();
      const hh = parseFloat(getComputedStyle(this).getPropertyValue('--header-height')) || 0;
      const t = Math.max(r.top, hh);
      const b = Math.min(r.bottom, window.innerHeight);
      return { top: Math.max(0, Math.round(t - r.top)), h: Math.max(220, Math.round(b - t)) };
    }

    _popPos(pop) {
      if (this._port && this._v2()) {
        const v = this._visBox();
        Object.assign(pop.style, { top: `${v.top}px`, bottom: 'auto', height: `${v.h}px` });
      } else Object.assign(pop.style, { top: '', bottom: '', height: '' });
    }

    _music(open) {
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
        this._muOpen = false;
        this._muSel = null;
        return;
      }
      this._muOpen = true;
      this._muTab = 'playlist';
      sr.getElementById('mu').innerHTML = [
        '<div class="mu-top"><div class="mu-art" id="mu-art"><ha-icon icon="mdi:music"></ha-icon></div><div class="mu-tt"><div class="a" id="mu-a"></div><div class="b" id="mu-b"></div></div></div>',
        `<div class="mu-ctl"><button data-mu="shuf" id="mu-sh" class="sh" title="Shuffle">${icon('shuffle')}</button><button data-mu="prev" aria-label="Previous">${icon('prev')}</button><button class="big" data-mu="pp" aria-label="Play or pause">${icon('play', ' id="mu-pp"')}</button><button data-mu="next" aria-label="Next">${icon('next')}</button><span class="mu-sp"></span></div>`,
        `<div class="mu-vol">${icon('sound', ' class="mvi"')}<input type="range" min="0" max="100" step="1" data-mvol id="mu-v"></div>`,
        '<div class="mu-row" id="mu-spk"></div>',
        `<div class="mu-row mu-tabs">${LIBRARY_TABS.map((t) => `<button data-mu="tab" data-k="${t.key}" class="${t.key === 'playlist' ? 'on' : ''}">${t.name}</button>`).join('')}</div>`,
        '<div class="mu-grid" id="mu-g"></div>',
      ].join('\n        ');
      pop.classList.add('open');
      this._popPos(pop);
      this._muDraw();
      this._muLoad();
    }

    /** The open library list (fetched from Music Assistant each time). */
    _muLoad() {
      const tab = this._muTab;
      const g = this.shadowRoot.getElementById('mu-g');
      if (!g) return;
      g.innerHTML = '<div class="mu-msg">Loading…</div>';
      fetchLibrary(this._hass, this._c.ma_entry, tab)
        .then((items) => {
          if (this._muTab !== tab) return;
          g.innerHTML = items.length
            ? items
                .map(
                  (it) =>
                    `<button class="mu-it" data-mu="play" data-uri="${esc(it.uri)}" data-type="${esc(it.media_type)}" data-n="${esc(it.name)}"><span class="mu-ia"><ha-icon icon="${it.media_type === 'playlist' ? 'mdi:playlist-music' : 'mdi:music-note'}"></ha-icon>${it.image ? `<i style="background-image:url('${esc(it.image)}')"></i>` : ''}</span><span class="mu-in">${esc(it.name)}</span><span class="mu-ib">${esc((it.artists || []).map((a) => a.name).join(', '))}</span></button>`,
                )
                .join('')
            : '<div class="mu-msg">Nothing here yet</div>';
        })
        .catch(() => {
          if (this._muTab === tab) g.innerHTML = '<div class="mu-msg">Music Assistant did not answer</div>';
        });
    }

    _muDraw() {
      if (!this._muOpen) return;
      const h = this._hass;
      const sr = this.shadowRoot;
      const P = this._muP();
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
        const html = this._muPlayers()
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
      sr.querySelectorAll('.mu-it.pend').forEach((el) => {
        const s1 = h.states[el.dataset.p];
        if (s1 && s1.state === 'playing' && playSig(s1) !== el.dataset.from) el.classList.remove('pend');
      });
    }

    _muAct(m) {
      const k = m.getAttribute('data-mu');
      const h = this._hass;
      const P = this._muP();
      const svc = (d, s, data) => h.callService(d, s, data);
      if (k === 'close') {
        this._music(false);
        return;
      }
      if (k === 'open') {
        this._music(true);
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
      if (k === 'tab') {
        this._muTab = m.getAttribute('data-k');
        this.shadowRoot.querySelectorAll('.mu-tabs button').forEach((b) => b.classList.toggle('on', b === m));
        this._muLoad();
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
        this._muSel = e;
        this._muDraw();
        return;
      }
      if (k === 'play') {
        // spinner on the item until the player really starts something new (HA state), at most 20 s
        this.shadowRoot.querySelectorAll('.mu-it.pend').forEach((x) => x.classList.remove('pend'));
        m.dataset.from = playSig(h.states[P]);
        m.dataset.p = P;
        m.classList.add('pend');
        setTimeout(() => m.classList.remove('pend'), 20000);
        svc('music_assistant', 'play_media', { entity_id: P, media_id: m.getAttribute('data-uri'), media_type: m.getAttribute('data-type'), enqueue: 'replace' });
        this._toast(`Starting ${m.getAttribute('data-n')}…`);
      }
    }

    // ----- summary header, alert chip and side panel; card option layout: classic keeps the old look -----

    _v2() {
      return this._c.layout !== 'classic';
    }

    _st(id) {
      const s = this._hass.states[id];
      return s ? s.state : undefined;
    }

    /** Things that need a look, worst first; all read from HA. */
    _alerts() {
      const h = this._hass;
      const c = this._c;
      const out = [];
      const now = Date.now();
      if (c.smoke && this._st(c.smoke) === 'on') out.push({ sev: 3, t: 'Smoke detected', more: c.smoke });
      if (c.door && this._st(c.door) === 'on') out.push({ sev: 2, t: 'Front door open', more: c.door });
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
      if (c.vacuum && this._st(c.vacuum) === 'error') out.push({ sev: 2, t: 'Vacuum needs help', more: c.vacuum });
      if (c.laundry && this._st(c.laundry) === 'on') out.push({ sev: 1, t: 'Laundry waiting', wash: true });
      return out.sort((x, y) => y.sev - x.sev);
    }

    _areaName(id) {
      const h = this._hass;
      const ent = (h.entities || {})[id] || {};
      const area = ent.area_id || ((h.devices || {})[ent.device_id] || {}).area_id;
      return area && h.areas && h.areas[area] ? h.areas[area].name : '';
    }

    /** The hourly forecast (and daily, in _fcD), fetched from HA every 30 min. */
    _fcGet() {
      const c = this._c;
      const h = this._hass;
      if (!c.weather || !h.callWS) return this._fc || [];
      if (!this._fcAt || Date.now() - this._fcAt > 1800e3) {
        this._fcAt = Date.now();
        const get = (type) =>
          h
            .callWS({ type: 'call_service', domain: 'weather', service: 'get_forecasts', service_data: { type }, target: { entity_id: c.weather }, return_response: true })
            .then((r) => {
              const x = r && r.response && r.response[c.weather];
              return (x && x.forecast) || [];
            });
        Promise.all([get('hourly'), get('daily').catch(() => [])])
          .then(([hourly, daily]) => {
            this._fc = hourly;
            this._fcD = daily;
            this._headDraw();
            this._railDraw();
          })
          .catch(() => {
            this._fcAt = Date.now() - 1500e3;
          });
      }
      return this._fc || [];
    }

    /** The room the vacuum is in: from its position on the plan, else from its own room sensor. */
    _vacRoom() {
      const pt = this._vacPt;
      if (pt) for (const r of this._c.rooms) if (inPolygon(pt, r.poly || [])) return r.name;
      const n = this._st(VACUUM_ROOM);
      return n && !/unknown|unavailable/.test(n) ? n : '';
    }

    /** The header line: the one most useful thing right now. `out` is the outside temperature. */
    _story(hr, greet, al, lights) {
      const h = this._hass;
      const c = this._c;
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
        const rm = this._vacRoom();
        return res(`Vacuum is cleaning${rm ? ` the ${rm.toLowerCase()}` : ''}.`);
      }
      if (vs === 'returning') return res('Vacuum is heading home.');
      const ws = st(c.washer);
      if (ws === 'run') {
        const l = num(c.washer_left);
        return res(l != null && l > 0 ? `Washer running, ${mins(l * 3600e3)} left.` : 'Washer running.');
      }
      if (ws === 'finished') {
        const lc = Date.parse((h.states[c.washer] || {}).last_changed);
        return res(Number.isFinite(lc) ? `Washer done ${mins(now - lc)} ago.` : 'Washer done.');
      }
      const tp = num(c.hot_tub_power || HOT_TUB_POWER);
      if (st(c.hot_tub) === 'on' && tp != null && tp > 200) return res('Hot tub is heating.');
      // 3. heads-ups from the hourly forecast, next 12 h
      const fc = this._fcGet().filter((f) => {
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
        const word = MORNING_WORDS[w] || w.replace(/-/g, ' ');
        return res(`Good morning. ${o ? `${o} and ` : ''}${word}.`);
      }
      // 5. nothing going on
      return res(`${greet}. All quiet.`);
    }

    _headDraw() {
      if (!this._v2()) return;
      const h = this._hass;
      const c = this._c;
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
      this._fxAll().forEach((x) => {
        if (this._fxState(x.f).on) lights++;
      });
      const bad = new Set(al.filter((x) => x.room != null).map((x) => x.room));
      const ts = [];
      c.rooms.forEach((r, ri) => {
        if (r.id === 'balcony' || bad.has(ri)) return;
        const t = this._roomTemp(r).t;
        if (t != null) ts.push(t);
      });
      const P = this._muP();
      const ps = h.states[P];
      let music = '';
      if (ps && ps.state === 'playing') {
        const an = this._areaName(P);
        music = an ? `Music in the ${an.toLowerCase()}` : 'Music playing';
      }
      const sto = this._story(hr, greet, al, lights);
      const avg = ts.length ? `${(ts.reduce((p, q) => p + q, 0) / ts.length).toFixed(1)}° inside` : '';
      const facts = [[avg, sto.out ? `${sto.out} outside` : ''].filter(Boolean).join(' · '), lights ? `${lights} light${lights === 1 ? '' : 's'} on` : 'All lights off', music].filter(Boolean);
      this._set('sum1', sto.t);
      // the second line rotates through the facts every 8 s
      const s2 = sr.getElementById('sum2');
      const f2 = facts.length ? facts[Math.floor(Date.now() / 8000) % facts.length] : '';
      if (s2 && s2.textContent !== f2) {
        s2.textContent = f2;
        s2.style.animation = 'none';
        void s2.offsetWidth;
        s2.style.animation = 'sfade .7s ease';
      }
      if (!this._hdT)
        this._hdT = setInterval(() => {
          if (!this.isConnected) {
            clearInterval(this._hdT);
            this._hdT = null;
            return;
          }
          this._headDraw();
        }, 8000);
      const dnb = sr.getElementById('dnb');
      if (dnb && !this._dnArm) {
        const run = this._st(c.downstairs || DOWNSTAIRS) === 'on';
        dnb.classList.toggle('run', run);
        this._set('dn-t', run ? 'Opening…' : 'Open downstairs');
      }
      const chip = sr.getElementById('alc');
      if (chip) {
        chip.style.display = al.length ? '' : 'none';
        chip.classList.toggle('bad', !!al.length && al[0].sev >= 3);
        this._set('al-a', al.length ? al[0].t + (al.length > 1 ? ` +${al.length - 1}` : '') : '');
      }
    }

    /** Side panel (landscape): music, weather, vacuum, lights. Each card redraws only when its HTML changes. */
    _railDraw() {
      const sr = this.shadowRoot;
      const rail = sr.getElementById('rail');
      if (!rail || !this._v2()) return;
      const h = this._hass;
      const c = this._c;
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
      const P = this._muP();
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
      const fcH = this._fcGet()
        .filter((f) => Date.parse(f.datetime) > Date.now() - 1800e3)
        .slice(0, 8);
      const fcD = (this._fcD || []).slice(0, 5);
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
      const word = RAIL_WEATHER_WORDS[wc] || (wc ? wc.charAt(0).toUpperCase() + wc.slice(1).replace(/-/g, ' ') : '');
      const wind = Number.isFinite(wa.wind_speed) ? `Wind ${Math.round(wa.wind_speed)} ${wa.wind_speed_unit || 'm/s'}${wbr ? ` ${wbr}` : ''}` : '';
      put(
        'rc-wx',
        `<div class="wx-now" data-more="${esc(c.weather)}"><ha-icon icon="${weatherIcon(wc)}"></ha-icon><div class="wx-t">${dg(wa.temperature)}</div><div class="rc-grow"><div class="wx-c">${esc(word)}</div><div class="rc-s">${esc([wind, Number.isFinite(wa.humidity) ? `${Math.round(wa.humidity)}% humidity` : ''].filter(Boolean).join(' · '))}</div></div></div>${hrs ? `<div class="wx-hrs">${hrs}</div>` : ''}${days ? `<div class="wx-days">${days}</div>` : ''}`,
      );

      // Vacuum: clean everywhere, or send it home while it cleans
      const vst = this._st(c.vacuum);
      const vs = String(this._st(c.vacuum_status) || '');
      const vb = parseFloat(this._st(c.vacuum_battery));
      const busy = vacuumBusy(vst, vs);
      put(
        'rc-vac',
        `<button class="rc-vb${busy ? ' go' : ''}" data-vac="${busy ? 'home' : 'all'}" aria-label="${busy ? 'Send the vacuum home' : 'Clean everywhere'}"><span class="rc-vi"><ha-icon icon="mdi:robot-vacuum"></ha-icon></span><span class="rc-grow"><span class="rc-vt">${busy ? 'Send vacuum home' : 'Vacuum everywhere'}</span><span class="rc-vs">${esc((this._vacLbl(vs) || humanize(vs)) + (Number.isFinite(vb) ? ` · ${Math.round(vb)}%` : ''))}</span></span><ha-icon class="rc-vc" icon="${busy ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon></button>`,
      );

      this._lightsCard(put);
    }

    /** Taps in the header and side panel (capture phase, before the map's own handler). */
    _railWire() {
      const sr = this.shadowRoot;
      const up = (el, attr) => closestWith(sr, el, attr);
      sr.addEventListener(
        'click',
        (ev) => {
          if (this._uiClick(ev)) return;
          const t = ev.target;
          const rl = up(t, 'data-rl');
          const al = up(t, 'data-alert');
          const ao = up(t, 'data-aoff');
          const dn = up(t, 'data-dn');
          if (dn) {
            // one tap opens
            ev.stopPropagation();
            this._hass.callService('script', 'turn_on', { entity_id: this._c.downstairs || DOWNSTAIRS });
            this._toast('Opening the downstairs door');
            this._headDraw();
            return;
          }
          const vk = up(t, 'data-vac');
          if (vk) {
            ev.stopPropagation();
            const go = vk.getAttribute('data-vac') === 'home';
            this._hass.callService('vacuum', go ? 'return_to_base' : 'start', { entity_id: this._c.vacuum });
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
            if (this._rlHeld) {
              this._rlHeld = false;
              return;
            }
            this._roomLights(+rl.getAttribute('data-rl'));
            return;
          }
          if (al) {
            ev.stopPropagation();
            const x = this._alerts()[0];
            if (!x) return;
            if (x.room != null) {
              this._open = x.room;
              this._sig = null;
              this.hass = this._hass;
            } else if (x.wash) this._wash(true);
            else if (x.more) this._more(x.more);
          }
        },
        true,
      );
    }

    /** Room switch in the Lights card: anything on turns the room off, else every fixture on. */
    _roomLights(ri) {
      const r = this._c.rooms[ri];
      if (!r) return;
      const fx = (r.fixtures || []).filter((f) => !this._fxState(f).na);
      const on = fx.filter((f) => this._fxState(f).on);
      const ids = [];
      (on.length ? on : fx).forEach((f) => this._target(f).forEach((i) => ids.push(i)));
      if (!ids.length) return;
      this._hass.callService('homeassistant', on.length ? 'turn_off' : 'turn_on', { entity_id: ids });
      this._toast(`${r.name} lights ${on.length ? 'off' : 'on'}`);
    }

    // ----- lights card, room "All off", lock pill, music progress -----

    /**
     * The Lights card: a row per room. Drag sideways = dim the room, tap = on/off, hold = open the room.
     * The small icons switch one fixture. Called from _railDraw with its `put`.
     */
    _lightsCard(put) {
      const sr = this.shadowRoot;
      if (!sr) return;
      if (!this._lightsWired) {
        this._lightsWired = 1;
        this._lightsWire(sr);
      }
      this._mpDraw(sr);
      const c = this._c;
      let tot = 0;
      const hold = this._rlHold;
      const rows = c.rooms
        .map((r, ri) => {
          const fx = (r.fixtures || []).filter((f) => !(f.hide_na && this._fxState(f).na));
          if (!fx.length) return '';
          let n = 0;
          let pct = 0;
          let rgb = null;
          const ic = fx
            .map((f) => {
              const q = this._fxState(f);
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
      if (!this._rlDrag)
        put(
          'rc-li',
          `<div class="rc-hd"><div class="rc-h">Lights <span class="rc-s">· ${tot ? `${tot} on` : 'all off'}</span></div><button class="rc-btn sm" data-aoff>All off</button></div><div class="rc-lg">${rows}</div>`,
          true,
        );
    }

    /** Hold a room row to open the room, drag it sideways to dim it. The click handler skips the click after either. */
    _lightsWire(sr) {
      const up = (el, attr) => closestWith(sr, el, attr);
      const stop = () => clearTimeout(this._rlT);
      sr.addEventListener(
        'pointerdown',
        (ev) => {
          const b = up(ev.target, 'data-rl');
          if (!b || up(ev.target, 'data-fx')) return;
          this._rlHeld = false;
          stop();
          this._rlP = { b, x: ev.clientX, y: ev.clientY, id: ev.pointerId, d: false };
          this._rlT = setTimeout(() => {
            this._rlHeld = true;
            this._rlP = null;
            this._open = +b.getAttribute('data-rl');
            this._sig = null;
            this.hass = this._hass;
          }, 550);
        },
        true,
      );
      sr.addEventListener(
        'pointermove',
        (ev) => {
          const g = this._rlP;
          if (!g || g.id !== ev.pointerId) return;
          const dx = ev.clientX - g.x;
          const dy = ev.clientY - g.y;
          if (!g.d) {
            if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) {
              stop();
              this._rlP = null;
              return;
            }
            if (Math.abs(dx) < 8) return;
            g.d = true;
            stop();
            this._rlDrag = true;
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
        const g = this._rlP;
        this._rlP = null;
        if (!g || !g.d) return;
        this._rlDrag = false;
        this._rlHeld = true;
        g.b.classList.remove('drag');
        if (g.p) this._roomDim(+g.b.getAttribute('data-rl'), g.p);
      };
      sr.addEventListener('pointerup', end, true);
      sr.addEventListener('pointercancel', end, true);
    }

    /** Called first by the click handler: fixture icons, the lock pill, the music progress bar, a room's "All off". True = handled. */
    _uiClick(ev) {
      const sr = this.shadowRoot;
      const up = (attr) => closestWith(sr, ev.target, attr);
      const fb = up('data-fx');
      if (fb) {
        ev.stopPropagation();
        const k = fb.getAttribute('data-fx').split(':');
        this._fxTog(+k[0], +k[1]);
        return true;
      }
      const lk = up('data-more');
      if (lk && lk.classList.contains('lk') && lk.getAttribute('data-more') === this._c.lock) {
        ev.stopPropagation();
        this._lockTap(lk);
        return true;
      }
      const sk = up('data-seek');
      if (sk) {
        ev.stopPropagation();
        const P0 = this._muP();
        const a = (this._hass.states[P0] || {}).attributes || {};
        const d = +a.media_duration;
        if (d > 0) {
          const rc = sk.getBoundingClientRect();
          const f = Math.max(0, Math.min(1, (ev.clientX - rc.left) / rc.width));
          this._hass.callService('media_player', 'media_seek', { entity_id: P0, seek_position: Math.round(f * d) });
          this._mpSeek = { p: f * d, t: Date.now() };
          this._mpTick();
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
    _lockTap(el) {
      const id = this._c.lock;
      const st = this._st(id);
      clearTimeout(this._lkT);
      if (st !== 'locked') {
        this._lkArm = false;
        el.classList.remove('arm');
        this._hass.callService('lock', 'lock', { entity_id: id });
        this._toast('Locking the front door');
        return;
      }
      this._hass.callService('lock', 'unlock', { entity_id: id });
      this._toast('Unlocking the front door');
    }

    /** Music card: progress bar and times, from the player's position in HA. Ticks once a second; tap the bar to jump. */
    _mpDraw(sr) {
      const mu = sr.getElementById('rc-mu');
      if (!mu) return;
      const ctl = mu.querySelector('.rc-ctl');
      if (ctl && !mu.querySelector('.mp')) {
        const d = document.createElement('div');
        d.className = 'mp';
        d.innerHTML = '<div class="mp-bar" data-seek><i></i></div><div class="mp-t"><span class="mp-a"></span><span class="mp-b"></span></div>';
        mu.insertBefore(d, ctl);
      }
      this._mpTick();
      if (!this._mpT)
        this._mpT = setInterval(() => {
          if (!this.isConnected) {
            clearInterval(this._mpT);
            this._mpT = null;
            return;
          }
          this._mpTick();
        }, 1000);
    }

    _mpTick() {
      const sr = this.shadowRoot;
      const el = sr && sr.querySelector('#rc-mu .mp');
      if (!el) return;
      const ms = this._hass.states[this._muP()] || { attributes: {} };
      const a = ms.attributes || {};
      const d = +a.media_duration;
      const live = (ms.state === 'playing' || ms.state === 'paused') && d > 0;
      el.classList.toggle('off', !live);
      if (!live) return;
      let p = +a.media_position || 0;
      const updated = Date.parse(a.media_position_updated_at || '');
      if (ms.state === 'playing' && Number.isFinite(updated)) p += (Date.now() - updated) / 1000;
      const sk = this._mpSeek;
      if (sk && Date.now() - sk.t < 3000) p = sk.p + (ms.state === 'playing' ? (Date.now() - sk.t) / 1000 : 0);
      p = Math.max(0, Math.min(d, p));
      const f = (x) => {
        x = Math.floor(x);
        const hh = Math.floor(x / 3600);
        const mm = Math.floor((x % 3600) / 60);
        const ss = String(x % 60).padStart(2, '0');
        return hh ? `${hh}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`;
      };
      el.querySelector('i').style.width = `${((p / d) * 100).toFixed(2)}%`;
      el.querySelector('.mp-a').textContent = f(p);
      el.querySelector('.mp-b').textContent = `-${f(d - p)}`;
    }

    /** Dims a room: the lights that are on, or all of them when none are. Shows the new level for a moment until HA catches up. */
    _roomDim(ri, p) {
      const r = this._c.rooms[ri];
      if (!r) return;
      const fx = (r.fixtures || []).filter((f) => !this._fxState(f).na);
      const on = fx.filter((f) => this._fxState(f).on);
      const ids = [];
      (on.length ? on : fx).forEach((f) =>
        this._target(f).forEach((i) => {
          if (i.indexOf('light.') === 0) ids.push(i);
        }),
      );
      if (!ids.length) return;
      this._hass.callService('light', 'turn_on', { entity_id: ids, brightness_pct: p });
      this._rlHold = { ri, p };
      clearTimeout(this._rlHT);
      this._rlHT = setTimeout(() => {
        this._rlHold = null;
        this._sig = null;
        this.hass = this._hass;
      }, 2500);
      this._sig = null;
      this.hass = this._hass;
    }

    _fxTog(ri, fi) {
      const r = this._c.rooms[ri];
      const f = r && (r.fixtures || [])[fi];
      if (!f) return;
      const q = this._fxState(f);
      if (q.na) return;
      this._hass.callService('homeassistant', q.on ? 'turn_off' : 'turn_on', { entity_id: this._target(f) });
      this._toast(`${f.name} ${q.on ? 'off' : 'on'}`);
    }

    /** "All off" in a room's Lights section: every fixture in the room. */
    _roomOff(ri) {
      const r = this._c.rooms[ri];
      if (!r) return;
      const ids = [];
      (r.fixtures || []).forEach((f) => {
        if (!this._fxState(f).na) this._target(f).forEach((i) => ids.push(i));
      });
      if (!ids.length) return;
      this._hass.callService('homeassistant', 'turn_off', { entity_id: ids });
      this._toast(`${r.name} lights off`);
    }
  };
