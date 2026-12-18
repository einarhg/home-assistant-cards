// The two pages as HTML, from what model.js read. Taps are data-act attributes (index.js handles them).

import { arcPath, polar } from '../../shared/dial.js';
import { ICONS, trackTime } from '../../shared/music.js';
import { clamp, oneDecimal } from '../../shared/num.js';
import { u } from '../../shared/styles.js';
import { esc } from '../../shared/text.js';
import { MODES } from './config.js';

// The dial: 10–30 °C over 260° (from -130° to 130°), in a 200×200 box centred on 100,100.
const DIAL_FROM = -130;
const angleOf = (t) => DIAL_FROM + 260 * clamp((t - 10) / 20, 0, 1);

const tapAttrs = (act) =>
  !act ? '' : `data-act="${act.act}"${act.ent ? ` data-ent="${esc(act.ent)}"` : ''}${act.path ? ` data-path="${act.path}"` : ''} style="cursor:pointer"`;

const chip = (x) => `<div class="chip${x.cls ? ` ${x.cls}` : ''}" ${tapAttrs(x.act)}><ha-icon icon="${x.icon}"></ha-icon>${esc(x.text)}</div>`;

/** The thermostat dial: track, warm arc up to the current temperature, ticks, target marker, numbers. */
function dialSvg(t) {
  let ticks = '';
  for (let deg = 10; deg <= 30; deg += 2) {
    const a = angleOf(deg);
    const outer = polar(100, 100, 86, a);
    const inner = polar(100, 100, deg % 10 === 0 ? 74 : 79, a);
    ticks += `<line x1="${outer[0].toFixed(1)}" y1="${outer[1].toFixed(1)}" x2="${inner[0].toFixed(1)}" y2="${inner[1].toFixed(1)}" stroke="#fff" stroke-width="${deg % 10 === 0 ? 2 : 1}" opacity=".3"/>`;
  }
  let marker = '';
  if (t.target != null) {
    const p = polar(100, 100, 96, angleOf(t.target));
    marker = `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="8" fill="#fff" stroke="${t.color}" stroke-width="4"/>`;
  }
  const arcEnd = t.current != null ? Math.max(angleOf(t.current), -129) : -129;
  return [
    '<svg viewBox="-12 -12 224 204" preserveAspectRatio="xMidYMid meet">',
    t.heating ? `<circle class="halo th" cx="100" cy="100" r="92" fill="${t.color}" opacity=".25"/>` : '',
    `<path d="${arcPath(100, 100, 96, DIAL_FROM, 130)}" fill="none" stroke="#fff" stroke-width="13" stroke-linecap="round" opacity=".14"/>`,
    t.current != null
      ? `<path d="${arcPath(100, 100, 96, DIAL_FROM, arcEnd)}" fill="none" stroke="${t.color}" stroke-width="13" stroke-linecap="round" style="filter:drop-shadow(0 0 7px ${t.color})"/>`
      : '',
    ticks,
    marker,
    `<text x="100" y="112" text-anchor="middle" font-size="50" font-weight="200" fill="#fff">${t.current == null ? '–' : oneDecimal(t.current)}<tspan font-size="22" dy="-18">°</tspan></text>`,
    `<text x="100" y="136" text-anchor="middle" font-size="15" fill="#fff" opacity=".75">${t.off ? 'OFF' : t.target != null ? `target ${oneDecimal(t.target)}°` : ''}</text>`,
    '</svg>',
  ].join('');
}

/** The light bulb button, lit in the light's colour. */
function bulbSvg(l) {
  return [
    '<svg viewBox="-6 -9 76 76">',
    l.on ? `<circle class="halo" cx="32" cy="27" r="28" fill="${l.color}" opacity=".35"/>` : '',
    `<path d="M32 6 C20 6 12 15 12 26 c0 7 4 11 8 15 c2 2 3 4 3 7 h18 c0 -3 1 -5 3 -7 c4 -4 8 -8 8 -15 C52 15 44 6 32 6z" fill="${l.on ? l.color : 'none'}" ${l.on ? `style="filter:drop-shadow(0 0 7px ${l.color})"` : ''} stroke="#fff" stroke-width="2.4" opacity="${l.on ? 1 : 0.5}"/>`,
    '<rect x="23" y="52" width="18" height="4" rx="2" fill="#fff" opacity=".55"/><rect x="26" y="58" width="12" height="3" rx="1.5" fill="#fff" opacity=".55"/></svg>',
  ].join('');
}

/** The humidity line over the last 24 h. */
function sparkSvg(values) {
  if (values.length <= 2) return '<svg viewBox="0 0 200 60" preserveAspectRatio="none"></svg>';
  const lo = Math.min(...values);
  const span = Math.max(Math.max(...values) - lo, 4);
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * 200).toFixed(1)},${(54 - ((v - lo) / span) * 46).toFixed(1)}`).join(' ');
  return `<svg viewBox="0 0 200 60" preserveAspectRatio="none"><defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6ad0ff" stop-opacity=".55"/><stop offset="1" stop-color="#6ad0ff" stop-opacity="0"/></linearGradient></defs><polygon points="0,60 ${pts} 200,60" fill="url(#sg)"/><polyline points="${pts}" fill="none" stroke="#8fe0ff" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg>`;
}

/** The big clock shown after a while without a touch (hidden until then). */
export function idleHtml(x) {
  return `<div class="idle"><div class="clk">${esc(x.clock.time)}</div><div class="dt">${esc(x.clock.date)}</div><div class="sub"><ha-icon icon="${x.weatherIcon}"></ha-icon>${x.outside == null ? '–' : Math.round(x.outside)}° outside &nbsp;&nbsp;·&nbsp;&nbsp;<ha-icon icon="mdi:sofa"></ha-icon>${x.inside != null ? oneDecimal(x.inside) : '–'}° inside</div>${x.laundry ? '<div class="lw"><ha-icon icon="mdi:washing-machine-alert"></ha-icon>Laundry waiting</div>' : ''}</div>`;
}

const smokeHtml = (on) => (on ? '<div class="smoke"><ha-icon icon="mdi:smoke-detector-alert"></ha-icon><b>SMOKE DETECTED</b></div>' : '');

export function homeHtml(h, c, css, idle) {
  const t = h.thermostat;
  const l = h.light;
  const glow = l.on ? `radial-gradient(circle at 72% 62%,${l.color.replace('rgb(', 'rgba(').replace(')', ',.26)')},rgba(0,0,0,0) 62%)` : 'none';
  const modes = t.modes
    .map((m) => {
      const look = MODES[m] || { icon: 'mdi:thermostat', color: '#8a94ad' };
      return `<button class="mode ${m === t.mode ? 'on' : ''}" style="--mc:${look.color}" data-act="mode" data-mode="${esc(m)}" aria-label="${esc(m)}"><ha-icon icon="${look.icon}"></ha-icon></button>`;
    })
    .join('');
  const scenes = h.scenes.map((s) => `<button class="pill scn" data-act="scene" data-ent="${esc(s.entity)}"><ha-icon icon="${esc(s.icon)}"></ha-icon>${esc(s.name)}</button>`).join('');
  return [
    `<style>${css}</style>`,
    `<div class="bg" style="background:${h.background}"></div><div class="shade"></div><div class="glow" style="background:${glow}"></div>`,
    '<div class="root">',
    `<div class="head"><div><div class="h1 clk">${esc(h.clock.time)}</div><div class="h2 dt">${esc(h.clock.date)}</div></div><div class="chips">${h.chips.map(chip).join('')}</div></div>`,
    `<div class="card therm"><div class="dial">${dialSvg(t)}</div><div class="ctl"><button class="rb" data-act="minus" aria-label="Lower"><ha-icon icon="mdi:minus"></ha-icon></button><div class="modes">${modes}</div><button class="rb" data-act="plus" aria-label="Raise"><ha-icon icon="mdi:plus"></ha-icon></button></div></div>`,
    `<div class="card light" style="--g:${l.on ? l.color : '#8a94ad'}"><div class="lrow"><button class="bulbbtn" data-act="light" aria-label="Toggle light">${bulbSvg(l)}</button><div class="lt" data-act="more" data-ent="${esc(c.light)}"><div class="lname">${esc(l.name)}</div><div class="lpct" id="lpct">${l.pct}<small>%</small></div></div></div>`,
    `<input id="lsl" class="sl" type="range" min="0" max="100" step="1" value="${l.pct}" style="--p:${l.pct}%" aria-label="Brightness"/><div class="scenes">${scenes}</div></div>`,
    '<div class="act">',
    h.scooter ? `<button class="abtn ${h.scooter.on ? 'on' : ''}" data-act="scooter"><ha-icon icon="mdi:scooter-electric"></ha-icon>${esc(h.scooter.name)}</button>` : '',
    `<button class="abtn ${h.cleaning ? 'on' : ''}" data-act="cleanup"><ha-icon icon="${h.cleaning ? 'mdi:home-import-outline' : 'mdi:robot-vacuum'}"></ha-icon>${h.cleaning ? 'Stop & go home' : 'Start cleanup'}<small>${esc(h.vacuumText)}</small></button>`,
    `<button class="abtn ${h.goodnight.on ? 'on' : ''}" data-act="goodnight"><ha-icon icon="mdi:weather-night"></ha-icon>${esc(h.goodnight.name)}</button>`,
    '</div>',
    `<div class="card hum"><div class="hv"><b>${h.humidity == null ? '–' : Math.round(h.humidity)}%</b><span>Humidity</span></div><div class="spark">${sparkSvg(h.history)}</div></div>`,
    '</div>',
    idleHtml(idle),
    smokeHtml(h.smoke),
  ].join('');
}

export function musicHtml(m, css, idle) {
  const art = m.art;
  const button = (act, label, icon, cls = 'rb') => `<button class="${cls}" data-act="${act}" aria-label="${label}">${icon}</button>`;
  const small = `width:${u(10)};height:${u(10)}`;
  return [
    `<style>${css}</style>`,
    art ? `<div class="artbg" style="background-image:url('${esc(art)}')"></div>` : `<div class="bg" style="background:${m.background}"></div>`,
    '<div class="shade"></div>',
    '<button class="rb back" data-act="nav" data-path="home" aria-label="Back"><ha-icon icon="mdi:arrow-left"></ha-icon></button>',
    `<button class="pill lib" data-act="lib" aria-label="Music library">${ICONS.library}Library</button>`,
    '<div class="mroot mus">',
    `<div class="art" data-act="lib">${art ? `<img src="${esc(art)}" alt=""/>` : '<ha-icon icon="mdi:music-note"></ha-icon>'}</div>`,
    '<div class="minfo">',
    `<div class="mt">${esc(m.title)}</div><div class="ma">${esc(m.subtitle || ' ')}</div><div class="ms">${esc(m.name)} · ${esc(m.stateText)}</div>`,
    `<div class="prog" id="prog"><div><i id="pbar" style="width:${m.progress}%"></i></div></div>`,
    `<div class="times"><span id="ptime">${Number.isFinite(m.position) ? trackTime(m.position) : '0:00'}</span><span>${Number.isFinite(m.duration) ? trackTime(m.duration) : ''}</span></div>`,
    `<div class="mctl">${button('mp_prev', 'Previous', ICONS.prev)}${button('mp_pp', 'Play pause', m.playing ? ICONS.pause : ICONS.play, 'rb big')}${button('mp_next', 'Next', ICONS.next)}</div>`,
    `<div class="vol"><button class="rb" style="${small}" data-act="mp_mute" aria-label="Mute">${m.muted ? ICONS.muted : ICONS.sound}</button>`,
    `<input id="vsl" class="sl thin" type="range" min="0" max="100" value="${m.volume == null ? 0 : m.volume}" style="--p:${m.volume == null ? 0 : m.volume}%" aria-label="Volume"/>`,
    `<button class="rb" style="${small}" data-act="mp_power" aria-label="Power"><ha-icon icon="mdi:power"></ha-icon></button></div>`,
    m.pick ? '<button class="pill paper pick" data-act="lib"><ha-icon icon="mdi:music-box-multiple"></ha-icon>Choose music</button>' : '',
    '</div></div>',
    idleHtml(idle),
    smokeHtml(m.smoke),
  ].join('');
}
