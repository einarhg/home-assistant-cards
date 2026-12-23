// fancy-hero-card: a banner with an animated sky (sun or moon, stars, clouds, rain, snow, fog)
// over hills and the house, a greeting, the outside temperature, and status chips.
// Tapping a chip locks the door, marks the laundry emptied, or opens details.

import { attrOf, canLock, isMissing, openMoreInfo, stateObj, stateOf } from '../../core/ha.ts';
import { clamp } from '../../core/num.ts';
import { cap, esc } from '../../core/text.ts';
import { greeting, hourNow } from '../../core/time.ts';
import { isWaiting, noteOf, readAppliance } from '../../devices/appliance/index.ts';
import { whereabouts } from '../../devices/person.ts';
import { weatherName } from '../../devices/weather.ts';
import { devicesOf } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { skyPhase } from '../../ui/sky.ts';
import { FancyCard, fancyCss } from './base.ts';

/** Sky colours for each phase of the day: gradient a→b, near and far hills m1 m2, cloud colour and opacity. */
const SKY = {
  day: { a: '#2f80ed', b: '#8fd3ff', m1: '#6d8fb8', m2: '#456a93', cl: '#ffffff', co: 0.92 },
  golden: { a: '#4b5fbf', b: '#ffb77a', m1: '#7a6a9a', m2: '#4a4478', cl: '#ffe3c4', co: 0.85 },
  dusk: { a: '#1d2b5a', b: '#c2677e', m1: '#3a3f78', m2: '#242a5a', cl: '#b9a3c9', co: 0.45 },
  night: { a: '#040a1c', b: '#1a2a55', m1: '#142244', m2: '#0a1530', cl: '#8ea2c8', co: 0.3 },
};

/** Number of clouds for each weather. */
const CLOUDS: Record<string, number | undefined> = { partlycloudy: 2, cloudy: 4, fog: 3, rainy: 5, pouring: 6, snowy: 5, 'snowy-rainy': 5, hail: 5, lightning: 6, 'lightning-rainy': 6, windy: 2, 'windy-variant': 3, exceptional: 3 };

/** A fixed "random" number from 0 to 1 for each n, so the stars and clouds stay put between redraws. */
const rand = (n: number) => {
  let e = (n + 1831565813) | 0;
  e = Math.imul(e ^ (e >>> 15), 1 | e);
  e ^= e + Math.imul(e ^ (e >>> 7), 61 | e);
  return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
};

const chip = (icon: string, text: string, cls: string, act?: string, id = '') =>
  `<div class="chip ${cls || ''}"${act ? ` data-act="${act}" data-id="${esc(id)}"` : ''}><ha-icon icon="${esc(icon)}"></ha-icon><span>${esc(text)}</span></div>`;

const cloud = (x: number, y: number, scale: number, opacity: number, secs: number, delay: number, fill: string) => `<g style="animation:drift ${secs}s linear infinite;animation-delay:-${delay}s;transform-box:view-box"><g transform="translate(${x} ${y}) scale(${scale})" opacity="${opacity}" fill="${fill}">
        <ellipse cx="0" cy="0" rx="46" ry="16"/><ellipse cx="-22" cy="-10" rx="24" ry="17"/><ellipse cx="10" cy="-16" rx="28" ry="20"/><ellipse cx="34" cy="-6" rx="20" ry="13"/></g></g>`;

type Phase = keyof typeof SKY;
class HeroCard extends FancyCard {
  private timer: ReturnType<typeof setInterval> | undefined;
  private lights = 0;

  override start() {
    this.timer = setInterval(() => {
      if (this.hass) this.update(this.hass);
    }, 60000);
  }

  override stop() {
    clearInterval(this.timer);
  }

  getGridOptions() {
    return { columns: 'full', rows: 5, min_rows: 4 };
  }

  override signature(hass: typeof this._hass) {
    const { home } = this;
    let lights = 0; // single lights on (light groups have a list of members)
    for (const id in hass?.states)
      if (id.startsWith('light.')) {
        const s = hass?.states?.[id];
        if (s?.state === 'on' && !s.attributes?.entity_id) lights++;
      }
    this.lights = lights;
    const elevation = attrOf(hass, home.sun, 'elevation');
    return JSON.stringify([
      lights, hourNow(home.timeZone), stateOf(hass, home.weather), outsideReading(hass, home), stateOf(hass, home.sun),
      elevation == null ? '' : Math.round(2 * parseFloat(String(elevation))), this.chips(),
    ]);
  }

  override render() {
    const { _hass: hass, home, lights } = this;
    const sun = stateObj(hass, home.sun);
    const elevation = sun && sun.attributes && sun.attributes.elevation != null ? parseFloat(String(sun.attributes.elevation)) : -30;
    const azimuth = sun && sun.attributes && sun.attributes.azimuth != null ? parseFloat(String(sun.attributes.azimuth)) : 180;
    const weather = stateOf(hass, home.weather) || '';
    const { temp: outside, fallback } = outsideReading(hass, home);
    const phase = skyPhase(elevation);
    const sky = SKY[phase];
    const people = devicesOf(home, 'person');
    const firstName = people.length === 1 ? String(attrOf(hass, people[0]!.entity, 'friendly_name') || '').split(' ')[0] : '';
    const date = new Date().toLocaleDateString(hass?.locale?.language || undefined, { weekday: 'long', day: 'numeric', month: 'long', timeZone: home.timeZone });

    this.shadowRoot.innerHTML = `<style>${fancyCss}
        .card{min-height:268px;background:#0b1220;box-shadow:0 8px 28px rgba(0,0,0,.28)}
        svg.bg{position:absolute;inset:0;width:100%;height:100%}
        .ov{position:relative;z-index:1;min-height:268px;padding:22px 26px 18px;display:flex;flex-direction:column;justify-content:space-between;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.35)}
        .top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
        .greet{font-size:15px;opacity:.9;letter-spacing:.3px}
        .name{font-size:34px;font-weight:700;line-height:1.1;letter-spacing:-.5px}
        .date{font-size:13px;opacity:.8;margin-top:4px}
        .temp{text-align:right}
        .big{font-size:64px;font-weight:200;line-height:1;letter-spacing:-2px}
        .wx{font-size:14px;opacity:.92;margin-top:2px}
        .chips{display:flex;flex-wrap:wrap;gap:8px}
        .chip{display:flex;align-items:center;gap:7px;padding:7px 13px;border-radius:999px;background:rgba(255,255,255,.16);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);border:1px solid rgba(255,255,255,.22);font-size:13px;font-weight:500;text-shadow:none}
        .chip.warn{background:rgba(255,170,60,.3);border-color:rgba(255,190,100,.6)}
        .chip.good{background:rgba(70,220,140,.28);border-color:rgba(120,240,170,.55)}
        .chip.live{background:rgba(60,190,255,.3);border-color:rgba(120,215,255,.6);animation:flicker 2.2s ease-in-out infinite}
        @media(max-width:520px){.big{font-size:48px}.name{font-size:28px}}
      </style>
      <ha-card><div class="card">
        <svg class="bg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
          <defs>
            <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky.a}"/><stop offset="1" stop-color="${sky.b}"/></linearGradient>
            <radialGradient id="sunGlow"><stop offset="0" stop-color="#fff2b0" stop-opacity=".9"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
            <linearGradient id="fogG" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
            <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
            <mask id="moonMask"><rect width="800" height="260" fill="#fff"/><circle cx="661" cy="55" r="20" fill="#000"/></mask>
          </defs>
          <rect width="800" height="260" fill="url(#sky)"/>
          ${stars(phase)}${sunOrMoon(elevation, azimuth, phase)}${clouds(weather, sky)}
          <polygon points="0,205 90,150 170,185 260,118 360,190 450,138 540,195 650,128 740,180 800,150 800,260 0,260" fill="${sky.m1}"/>
          <polygon points="0,228 120,192 220,216 330,176 440,222 560,186 680,224 800,196 800,260 0,260" fill="${sky.m2}"/>
          <rect x="0" y="230" width="800" height="30" fill="#0a101e" opacity=".55"/>
          ${house(lights > 0)}${overcast(weather, phase)}${fog(weather)}${rain(weather)}${snow(weather)}
        </svg>
        <div class="ov">
          <div class="top">
            <div><div class="greet">${greeting(hourNow(home.timeZone))}${firstName ? ',' : ''}</div><div class="name">${esc(firstName || 'Welcome home')}</div><div class="date">${esc(date)}</div></div>
            <div class="temp"><div class="big">${outside == null ? '–' : Math.round(outside)}°</div><div class="wx">${esc(weatherName(weather))} ${fallback ? 'forecast' : 'outside'}</div></div>
          </div>
          <div class="chips">${this.chips()}</div>
        </div>
      </div></ha-card><style>.chip[data-act]{cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;transition:transform .12s,background .2s}.chip[data-act]:active{transform:scale(.95)}.chip.arm{background:rgba(255,80,80,.38);border-color:rgba(255,140,140,.7)}</style>`;
  }

  /** Lights on; locks (tap to lock, or for the lock's own dialog); appliances; who is home. */
  private chips() {
    const { _hass: hass, home, lights } = this;
    const out = [chip('mdi:lightbulb-on', lights + (lights === 1 ? ' light on' : ' lights on'), '')];
    const locks = devicesOf(home, 'lock');
    for (const { entity, name } of locks) {
      const lock = stateOf(hass, entity);
      const [door, device] = locks.length > 1 ? [name, name] : ['Door', 'Lock'];
      out.push(isMissing(lock) ? chip('mdi:lock-alert', `${device} offline`, 'warn', 'info', entity)
        : lock === 'unlocked' ? chip('mdi:lock-open-variant', `${door} unlocked · tap to lock`, 'warn', 'lock', entity)
          : lock === 'locked' ? chip('mdi:lock', `${door} locked`, '', 'info', entity)
            : lock === 'locking' || lock === 'unlocking' ? chip('mdi:lock-clock', `${cap(lock)}…`, '')
              : lock === 'jammed' ? chip('mdi:lock-alert', `${device} jammed`, 'warn', 'info', entity)
                : lock === 'open' ? chip('mdi:door-open', `${door} open`, 'warn', 'info', entity) : chip('mdi:lock', cap(lock), '', 'info', entity));
    }
    for (const appliance of devicesOf(home, 'appliance')) {
      const note = noteOf(appliance, readAppliance(hass, appliance), isWaiting(hass, appliance));
      if (note && !note.quiet) out.push(note.act === 'emptied' ? chip(note.icon, `${note.text} · tap when emptied`, note.tone, 'emptied', appliance.id) : chip(note.icon, note.text, note.tone, 'info', appliance.entity));
    }
    const people = devicesOf(home, 'person');
    for (const { entity, name } of people) {
      const where = whereabouts(hass, entity);
      if (where) out.push(chip('mdi:account', people.length > 1 ? `${name} · ${where.toLowerCase()}` : where, ''));
    }
    return out.join('');
  }

  override onAction({ act, id = '' }: DOMStringMap) {
    if (act === 'lock' && canLock(stateOf(this._hass, id))) void this.call('lock', 'lock', { entity_id: id });
    else if (act === 'info') openMoreInfo(this, id);
    else if (act === 'emptied') void this.call('input_boolean', 'turn_off', { entity_id: devicesOf(this.home, 'appliance').find((a) => a.id === id)?.waiting });
  }
}

// --- the picture --------------------------------------------------------------------------

/** Twinkling stars at night (46) and dusk (16). */
function stars(phase: Phase) {
  if (phase !== 'night' && phase !== 'dusk') return '';
  let out = '';
  const n = phase === 'night' ? 46 : 16;
  for (let i = 0; i < n; i++)
    out += `<circle cx="${(800 * rand(3 * i + 1)).toFixed(0)}" cy="${(130 * rand(3 * i + 2)).toFixed(0)}" r="${(0.6 + 1.3 * rand(3 * i + 3)).toFixed(1)}" fill="#fff" style="animation:twinkle ${(2 + 3 * rand(i + 9)).toFixed(1)}s ease-in-out infinite;animation-delay:-${(4 * rand(i + 17)).toFixed(1)}s"/>`;
  return out;
}

/** The sun where it is in the sky (by azimuth and elevation), or the moon once the sun is down. */
function sunOrMoon(elevation: number, azimuth: number, phase: Phase) {
  if (elevation > -2) {
    const x = 140 + 520 * clamp((azimuth - 90) / 180, 0, 1);
    const y = 190 - 2.4 * clamp(elevation, 0, 60);
    return `<circle cx="${x}" cy="${y}" r="64" fill="url(#sunGlow)"/><circle cx="${x}" cy="${y}" r="22" fill="${phase === 'day' ? '#fff6c8' : '#ffd08a'}"/>`;
  }
  return `<circle cx="650" cy="62" r="52" fill="#cfe0ff" opacity=".12" filter="url(#blur)"/>
          <g mask="url(#moonMask)"><circle cx="650" cy="62" r="22" fill="#f4f1de"/></g>`;
}

function clouds(weather: string, sky: typeof SKY[Phase]) {
  let out = '';
  for (let i = 0, n = CLOUDS[weather] || 0; i < n; i++)
    out += cloud(60 + 700 * rand(i + 40), 40 + 70 * rand(i + 50), 0.8 + 0.9 * rand(i + 60), sky.co, 70 + 70 * rand(i + 70), 90 * rand(i + 80), sky.cl);
  return out;
}

/** The house; its windows glow while any light is on. */
const house = (lit: boolean) => `
        ${lit ? '<circle cx="87" cy="214" r="34" fill="#ffc15e" opacity=".28" filter="url(#blur)"/>' : ''}
        <rect x="60" y="198" width="54" height="34" fill="#141a2b"/>
        <polygon points="54,198 87,174 120,198" fill="#0a0f1c"/>
        <rect x="70" y="208" width="12" height="12" fill="${lit ? '#ffd27a' : '#2a3350'}"/>
        <rect x="92" y="208" width="12" height="12" fill="${lit ? '#ffd27a' : '#2a3350'}"/>
        <polygon points="150,232 160,196 170,232" fill="#0a1a1c"/><polygon points="168,232 180,186 192,232" fill="#0a1a1c"/>`;

/** A grey layer over everything when there are many clouds. */
function overcast(weather: string, phase: Phase) {
  if ((CLOUDS[weather] || 0) < 4) return '';
  const light = phase === 'day' || phase === 'golden';
  return `<rect width="800" height="260" fill="${light ? '#6b7685' : '#000'}" opacity="${light ? 0.35 : 0.2}"/>`;
}

function fog(weather: string) {
  if (weather !== 'fog') return '';
  let out = '';
  for (let i = 0; i < 4; i++)
    out += `<rect x="-100" y="${110 + 28 * i}" width="1000" height="26" fill="url(#fogG)" opacity="${0.5 - 0.07 * i}" style="animation:drift ${60 + 25 * i}s linear infinite alternate;animation-delay:-${11 * i}s"/>`;
  return out;
}

function rain(weather: string) {
  const n =
    weather === 'pouring' || weather === 'lightning-rainy' ? 60 : weather === 'rainy' || weather === 'snowy-rainy' || weather === 'lightning' || weather === 'hail' ? 34 : 0;
  let out = '';
  for (let i = 0; i < n; i++) {
    const x = (820 * rand(i + 100)).toFixed(0);
    out += `<line x1="${x}" y1="-20" x2="${Number(x) - 6}" y2="-4" stroke="#bfe0ff" stroke-width="1.3" opacity=".65" style="animation:fall ${(0.55 + 0.6 * rand(i + 110)).toFixed(2)}s linear infinite;animation-delay:-${(1.2 * rand(i + 120)).toFixed(2)}s"/>`;
  }
  return out;
}

function snow(weather: string) {
  const n = weather === 'snowy' ? 46 : weather === 'snowy-rainy' ? 18 : 0;
  let out = '';
  for (let i = 0; i < n; i++)
    out += `<circle cx="${(800 * rand(i + 200)).toFixed(0)}" cy="-10" r="${(1.3 + 2 * rand(i + 210)).toFixed(1)}" fill="#fff" opacity=".9" style="animation:fall ${(3.5 + 4 * rand(i + 220)).toFixed(1)}s linear infinite;animation-delay:-${(6 * rand(i + 230)).toFixed(1)}s"/>`;
  return out;
}

export const hero = ['fancy-hero-card', HeroCard, { name: 'Fancy hero banner', description: 'Animated sky, weather and house banner' }] as const;
