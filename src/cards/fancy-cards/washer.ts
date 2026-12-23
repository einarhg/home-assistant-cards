// fancy-washer-card: an animated washing machine (spinning drum, water, bubbles, a display with
// the time left), its program, temperature, spin and cycle count, and power/start/pause/abort buttons.

import { isMissing, stateOf } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { CLOTHES, LAUNDRY_WAITING, WASHER, displayTime, programName, readWasher, secondsLeft, spinName, tempName, timeLeft, washerColor } from '../../devices/appliance/washer.ts';
import { FancyCard, fancyCss } from './base.ts';

const DRUM_X = 120;
const DRUM_Y = 178;
const RING = 2 * Math.PI * 84; // length of the progress ring

class WasherCard extends FancyCard<typeof WasherCard.defaults & { laundry?: string }> {
  protected override get defaults() { return WasherCard.defaults; }
  static defaults = {
    name: WASHER.name || 'Washer',
    op: WASHER.op,
    power_sensor: WASHER.power,
    power_switch: WASHER.powerSwitch,
    program_active: WASHER.activeProgram,
    program_selected: WASHER.program,
    progress: WASHER.progress,
    remaining: WASHER.remaining,
    finished: WASHER.finished,
    temp: WASHER.temp,
    spin: WASHER.spin,
    spin_sensor: WASHER.spinNow,
    start: WASHER.start,
    pause: WASHER.pause,
    abort: WASHER.abort,
    count: WASHER.count,
    // also optional: laundry (the "laundry waiting" flag)
  };

  getGridOptions() {
    return { columns: 12, rows: 8, min_rows: 6 };
  }

  override signature(hass: typeof this._hass) {
    const c = this.config;
    const keys = ['op', 'power_sensor', 'power_switch', 'program_active', 'program_selected', 'progress', 'remaining', 'finished', 'temp', 'spin', 'spin_sensor', 'start', 'pause', 'abort', 'count'] as const;
    const left = secondsLeft(hass, c.remaining);
    return this.sigOf(hass, keys.map((k) => c[k])) + '#' + stateOf(hass, c.laundry || LAUNDRY_WAITING) + '|' + (left == null ? '' : Math.round(left / 60));
  }

  override onAction(d: DOMStringMap) {
    const c = this.config;
    if (d.act === 'power') this.call('switch', 'toggle', { entity_id: c.power_switch });
    else if (d.act === 'start') this.call('button', 'press', { entity_id: c.start });
    else if (d.act === 'pause') this.call('button', 'press', { entity_id: c.pause });
    else if (d.act === 'abort' && window.confirm('Abort the wash?')) this.call('button', 'press', { entity_id: c.abort });
  }

  override render(): string | void {
    if (!this.config.op) return '<div>No washer configured</div>';
    const hass = this._hass;
    const c = this.config;
    const w = readWasher(hass, { op: c.op, power: c.power_sensor, powerSwitch: c.power_switch, finished: c.finished, progress: c.progress });
    const secs = secondsLeft(hass, c.remaining);
    const left = timeLeft(secs);
    const program = isMissing(stateOf(hass, c.program_active)) ? programName(stateOf(hass, c.program_selected)) : programName(stateOf(hass, c.program_active));
    const color = washerColor(w, '#7b8aa6');
    const display = w.run
      ? secs != null
        ? displayTime(secs)
        : 'RUN'
      : w.error
        ? 'ERR'
        : w.finished
          ? 'END'
          : w.pause
            ? 'PAUSE'
            : w.waiting
              ? 'WAIT'
              : w.off
                ? '--:--'
                : 'READY';
    const spin = stateOf(hass, c.spin);
    const count = stateOf(hass, c.count);
    const waiting = stateOf(hass, c.laundry || LAUNDRY_WAITING) === 'on' && !w.run;

    /** A round button; greyed out while its entity has no state. */
    const button = (act: string, icon: string, title: string, entity: string | undefined, cls: string) =>
      `<button class="rb ${cls || ''} ${entity ? (isMissing(stateOf(hass, entity)) ? 'dis' : '') : ''}" data-act="${act}" title="${title}"><ha-icon icon="${icon}"></ha-icon></button>`;

    this.shadowRoot.innerHTML = `<style>${fancyCss}
        .card{padding:18px 16px 16px;background:linear-gradient(160deg,color-mix(in srgb,${color} 16%,var(--card-background-color,#1c1f26)) 0%,var(--card-background-color,#1c1f26) 62%);border:1px solid color-mix(in srgb,${color} 30%,transparent);display:flex;flex-direction:column;align-items:center}
        svg{width:100%;max-width:236px;height:auto;filter:drop-shadow(0 10px 18px rgba(0,0,0,.35))}
        .drum{animation:spin 2.4s linear infinite;transform-origin:120px 178px;transform-box:view-box}
        .drum.stop{animation:none}
        .wave{animation:wave 1.6s linear infinite}
        .glow{animation:pulse 2.2s ease-in-out infinite;transform-origin:120px 178px;transform-box:view-box}
        .title{font-size:17px;font-weight:600;margin-top:8px}
        .status{font-size:13px;margin-top:2px;color:${color};font-weight:600;letter-spacing:.4px;text-transform:uppercase}
        .sub{font-size:13px;opacity:.75;margin-top:3px;text-align:center}
        .chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:12px}
        .chip{padding:5px 11px;border-radius:999px;font-size:12px;background:color-mix(in srgb,var(--primary-text-color,#fff) 9%,transparent)}
        .ctrl{display:flex;gap:12px;margin-top:14px}
        .rb{width:46px;height:46px;border-radius:50%;border:0;cursor:pointer;display:flex;align-items:center;justify-content:center;color:var(--primary-text-color,#fff);background:color-mix(in srgb,var(--primary-text-color,#fff) 11%,transparent);transition:transform .15s,background .2s}
        .rb:hover{transform:scale(1.08)}.rb:active{transform:scale(.94)}
        .rb.on{background:#22c55e;color:#fff}.rb.go{background:#16a34a;color:#fff}.rb.stopb{background:#dc2626;color:#fff}.rb.dis{opacity:.35}
      </style>
      <ha-card><div class="card">
        ${machine(w, color, display)}
        <div class="title">${esc(c.name)}</div>
        <div class="status">${esc(w.status)}${w.run && w.progress ? ' · ' + Math.round(w.progress) + '%' : ''}</div>
        <div class="sub">${esc(program)}${w.run && left ? ' · ' + left + ' left' : ''}</div>
        <div class="chips"><span class="chip">${esc(tempName(stateOf(hass, c.temp)))}</span><span class="chip">${esc(spinName(isMissing(spin) ? stateOf(hass, c.spin_sensor) : spin))}</span><span class="chip">${esc(count === 'unavailable' ? '–' : count)} cycles</span></div>
        ${waiting ? '<div class="lw"><ha-icon icon="mdi:basket-unfill"></ha-icon><div class="t"><b>Laundry waiting</b>Clean clothes are still in the drum</div><button type="button">Mark emptied</button></div>' : ''}<div class="ctrl">
          ${button('power', 'mdi:power', 'Power', c.power_switch, w.off ? '' : 'on')}
          ${button('start', 'mdi:play', 'Start', c.start, 'go')}
          ${button('pause', 'mdi:pause', 'Pause', c.pause, '')}
          ${button('abort', 'mdi:stop', 'Abort', c.abort, 'stopb')}
        </div>
      </div></ha-card>${
        waiting
          ? '<style>.lw{display:flex;align-items:center;gap:10px;width:100%;margin-top:12px;padding:10px 12px;border-radius:16px;background:rgba(255,170,60,.16);border:1px solid rgba(255,190,100,.45)}.lw ha-icon{color:#ffb44d;flex:none}.lw .t{flex:1;min-width:0;font-size:13px;line-height:1.3}.lw .t b{display:block;font-size:14px}.lw button{flex:none;border:0;cursor:pointer;padding:8px 14px;border-radius:999px;background:#ffb44d;color:#1b1406;font-weight:700;font-size:13px;font-family:inherit}.lw button:active{transform:scale(.95)}</style>'
          : ''
      }`;
    const emptied = this.shadowRoot.querySelector('.lw button');
    if (emptied)
      emptied.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.call('input_boolean', 'turn_off', { entity_id: c.laundry || LAUNDRY_WAITING });
      });
  }
}

/** The washing machine drawing: display, dial, progress ring, drum with clothes, water and bubbles. */
function machine(w: ReturnType<typeof readWasher>, color: string, display: string) {
  const clothes = [...CLOTHES, '#ffffff'].map((fill, i) => {
    const a = (i / 6) * Math.PI * 2;
    const x = DRUM_X + 26 * Math.cos(a);
    const y = DRUM_Y + 26 * Math.sin(a);
    return `<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="17" ry="11" transform="rotate(${((180 * a) / Math.PI + 40).toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fill}" opacity=".92"/>`;
  }).join('');
  let holes = '';
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    holes += `<circle cx="${(DRUM_X + 50 * Math.cos(a)).toFixed(1)}" cy="${(DRUM_Y + 50 * Math.sin(a)).toFixed(1)}" r="1.8" fill="#0b1426" opacity=".5"/>`;
  }
  const bubbles = w.run
    ? [0, 1, 2, 3, 4]
        .map(
          (i) =>
            `<circle cx="${86 + 17 * i}" cy="222" r="${2 + (i % 3)}" fill="#dff4ff" opacity=".7" style="animation:rise ${(2 + 0.5 * i).toFixed(1)}s ease-in infinite;animation-delay:-${0.7 * i}s"/>`,
        )
        .join('')
    : '';
  const water = w.run ? 192 : w.pause ? 196 : 248; // how high the water stands
  return `<svg viewBox="0 0 240 306" role="img" aria-label="Washing machine">
          <defs>
            <linearGradient id="body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfcfe"/><stop offset="1" stop-color="#cfd6e4"/></linearGradient>
            <radialGradient id="glass" cx=".35" cy=".3"><stop offset="0" stop-color="#2b4170"/><stop offset="1" stop-color="#0d1630"/></radialGradient>
            <linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7fd4ff" stop-opacity=".85"/><stop offset="1" stop-color="#2b7fd6" stop-opacity=".9"/></linearGradient>
            <clipPath id="drumClip"><circle cx="120" cy="178" r="59"/></clipPath>
          </defs>
          <ellipse cx="120" cy="298" rx="92" ry="6" fill="#000" opacity=".25"/>
          <rect x="20" y="8" width="200" height="284" rx="24" fill="url(#body)" stroke="#aeb8cb" stroke-width="2"/>
          <rect x="20" y="8" width="200" height="66" rx="24" fill="#e6ebf4"/>
          <rect x="20" y="52" width="200" height="22" fill="#e6ebf4"/>
          <line x1="28" y1="74" x2="212" y2="74" stroke="#aeb8cb" stroke-width="1.5"/>
          <rect x="58" y="24" width="96" height="32" rx="8" fill="#0a1220"/>
          <text x="106" y="47" text-anchor="middle" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="19" font-weight="700" fill="${color}" ${w.run ? '' : 'opacity=".9"'}>${esc(display)}</text>
          <circle cx="188" cy="40" r="15" fill="#d3dae8" stroke="#aeb8cb" stroke-width="2"/>
          <line x1="188" y1="40" x2="188" y2="29" stroke="#4b5870" stroke-width="3" stroke-linecap="round" transform="rotate(${w.run ? 60 : w.off ? -50 : 20} 188 40)"/>
          <circle cx="40" cy="40" r="5" fill="${w.off ? '#9aa5ba' : color}" ${w.run ? 'class="glow"' : ''}/>
          <circle cx="120" cy="178" r="84" fill="none" stroke="#c0c9da" stroke-width="7" opacity=".7"/>
          ${w.progress > 0 ? `<circle cx="120" cy="178" r="84" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round" stroke-dasharray="${((w.progress / 100) * RING).toFixed(1)} ${RING.toFixed(1)}" transform="rotate(-90 120 178)"/>` : ''}
          <circle cx="120" cy="178" r="76" fill="#cfd6e4" stroke="#a9b3c8" stroke-width="4"/>
          <circle cx="120" cy="178" r="64" fill="url(#glass)"/>
          <g clip-path="url(#drumClip)">
            <g class="drum ${w.run ? '' : 'stop'}">${holes}${clothes}</g>
            <g transform="translate(0 ${water})"><g class="wave" style="${w.run ? '' : 'animation:none'}"><path d="M40 0 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V90 H40 Z" fill="url(#water)"/></g></g>
            ${bubbles}
          </g>
          <ellipse cx="96" cy="148" rx="26" ry="12" transform="rotate(-35 96 148)" fill="#fff" opacity=".16"/>
          <circle cx="120" cy="178" r="64" fill="none" stroke="#8d98b0" stroke-width="2" opacity=".6"/>
          ${w.finished ? '<circle cx="120" cy="178" r="64" fill="#22c55e" opacity=".22" class="glow"/><path d="M98 178 l16 16 l30 -34" fill="none" stroke="#eafff2" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>' : ''}
          ${w.error ? '<circle cx="120" cy="178" r="64" fill="#ef4444" opacity=".25" class="glow"/>' : ''}
          <rect x="96" y="268" width="48" height="8" rx="4" fill="#b8c1d3"/>
        </svg>`;
}

export const washer = ['fancy-washer-card', WasherCard, { name: 'Fancy washing machine', description: 'Animated washer with controls' }] as const;
