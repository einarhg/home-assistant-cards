// The side panel's cards as HTML: music, weather, the vacuum button and the lights (a row per room).
// The card puts each into the panel and redraws it only when its HTML changes.

import { stateOf } from '../../shared/ha.js';
import { humanize, esc } from '../../shared/text.js';
import { weatherIcon, weatherName } from '../../shared/weather.js';
import { icon } from './music-popup.js';
import { vacuumBusy, vacuumJob } from './vacuum.js';

const WIND_DIRECTIONS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

/** Music: what the player is playing (or last played), and its buttons. `area`: where the player is. */
export function musicCardHtml(hass, playerId, area) {
  const ms = hass.states[playerId] || { attributes: {} };
  const a = ms.attributes || {};
  const play = ms.state === 'playing';
  const has = play || ms.state === 'paused' || (ms.state === 'idle' && !!a.media_title);
  const pic = has && a.entity_picture ? a.entity_picture : '';
  return (
    `<div class="rc-row"><div class="rc-art${pic ? ' pic' : ''}"${pic ? ` style="background-image:url('${esc(pic)}')"` : ''}><ha-icon icon="mdi:music"></ha-icon></div><div class="rc-grow"><div class="rc-k">${play ? 'Now playing' : ms.state === 'paused' ? 'Paused' : has ? 'Last played' : 'Music'} · ${esc(area || a.friendly_name || 'Speaker')}</div><div class="rc-tt">${esc(has ? a.media_title || 'Playing' : 'Nothing playing')}</div><div class="rc-s">${esc(has ? a.media_artist || '' : 'Tap the list button to pick music')}</div></div></div>` +
    `<div class="rc-ctl"><button data-mu="shuf" class="sh${a.shuffle ? ' on' : ''}" aria-label="Shuffle">${icon('shuffle')}</button>` +
    `<button data-mu="prev" aria-label="Previous">${icon('prev')}</button>` +
    `<button data-mu="pp" class="big" aria-label="Play or pause">${icon(play ? 'pause' : 'play')}</button>` +
    `<button data-mu="next" aria-label="Next">${icon('next')}</button>` +
    `<button data-mu="open" aria-label="Music library">${icon('library')}</button></div>`
  );
}

/** Weather: now, the next 8 hours and the next 5 days. Tap the top row for HA's weather details. */
export function weatherCardHtml(hass, c, hourly, daily) {
  const wxs = hass.states[c.weather];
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
  const fcH = hourly.filter((f) => Date.parse(f.datetime) > Date.now() - 1800e3).slice(0, 8);
  const fcD = daily.slice(0, 5);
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
  const wind = Number.isFinite(wa.wind_speed) ? `Wind ${Math.round(wa.wind_speed)} ${wa.wind_speed_unit || 'm/s'}${wbr ? ` ${wbr}` : ''}` : '';
  return `<div class="wx-now" data-more="${esc(c.weather)}"><ha-icon icon="${weatherIcon(wc)}"></ha-icon><div class="wx-t">${dg(wa.temperature)}</div><div class="rc-grow"><div class="wx-c">${esc(weatherName(wc))}</div><div class="rc-s">${esc([wind, Number.isFinite(wa.humidity) ? `${Math.round(wa.humidity)}% humidity` : ''].filter(Boolean).join(' · '))}</div></div></div>${hrs ? `<div class="wx-hrs">${hrs}</div>` : ''}${days ? `<div class="wx-days">${days}</div>` : ''}`;
}

/** Vacuum: one button, "Vacuum everywhere", or "Send vacuum home" while it cleans. */
export function vacuumCardHtml(hass, c) {
  const vs = stateOf(hass, c.vacuum_status);
  const battery = parseFloat(stateOf(hass, c.vacuum_battery));
  const busy = vacuumBusy(stateOf(hass, c.vacuum), vs);
  return `<button class="rc-vb${busy ? ' go' : ''}" data-vac="${busy ? 'home' : 'all'}" aria-label="${busy ? 'Send the vacuum home' : 'Clean everywhere'}"><span class="rc-vi"><ha-icon icon="mdi:robot-vacuum"></ha-icon></span><span class="rc-grow"><span class="rc-vt">${busy ? 'Send vacuum home' : 'Vacuum everywhere'}</span><span class="rc-vs">${esc((vacuumJob(hass, c, vs) || humanize(vs)) + (Number.isFinite(battery) ? ` · ${Math.round(battery)}%` : ''))}</span></span><ha-icon class="rc-vc" icon="${busy ? 'mdi:home-import-outline' : 'mdi:play'}"></ha-icon></button>`;
}

/**
 * Lights: a row per room (drag sideways = dim, tap = on/off, hold = open the room) with a small icon
 * per fixture. `fixtureState(f)` reads a fixture; `level` { ri, p } shows a level just set for a moment.
 */
export function lightsCardHtml(rooms, fixtureState, level) {
  let total = 0;
  const rows = rooms
    .map((r, ri) => {
      const fx = (r.fixtures || []).filter((f) => !(f.hide_na && fixtureState(f).na));
      if (!fx.length) return '';
      let n = 0;
      let pct = 0;
      let rgb = null;
      const icons = fx
        .map((f) => {
          const q = fixtureState(f);
          if (q.on) {
            n++;
            pct += q.pct;
            if (!rgb) rgb = q.rgb;
          }
          const fc = q.on && q.rgb ? ` style="--fc:${q.rgb.join(',')}"` : '';
          return `<button class="rc-fx${q.on ? ' on' : ''}${q.na ? ' na' : ''}" data-rfx="${ri}:${r.fixtures.indexOf(f)}"${fc} title="${esc(f.name)}" aria-label="${esc(f.name)} ${q.on ? 'off' : 'on'}"><ha-icon icon="${esc(f.icon || 'mdi:lightbulb')}"></ha-icon></button>`;
        })
        .join('');
      total += n;
      let p = n ? Math.round(pct / n) : 0;
      if (level && level.ri === ri) p = level.p;
      const col = rgb ? rgb.join(',') : '255,200,140';
      return `<div class="rc-lr${p ? ' on' : ''}" data-rl="${ri}" style="--lc:${col};--lp:${p}%" role="button" aria-label="${esc(r.name)} lights"><b></b><span class="rc-li"><ha-icon icon="${esc(r.icon || 'mdi:lightbulb')}"></ha-icon></span><span class="rc-lm"><span class="rc-ln">${esc(r.name)}</span><span class="rc-lf">${icons}</span></span><span class="rc-lp">${p ? `${p}%` : 'Off'}</span></div>`;
    })
    .join('');
  return `<div class="rc-hd"><div class="rc-h">Lights <span class="rc-s">· ${total ? `${total} on` : 'all off'}</span></div><button class="rc-btn sm" data-aoff>All off</button></div><div class="rc-lg">${rows}</div>`;
}
