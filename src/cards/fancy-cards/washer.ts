// fancy-washer-card: an animated washing machine (spinning drum, water, bubbles, a display with
// the time left), its program, settings and cycle count, and its buttons. For any appliance.

import { stateOf } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import {
  applianceColour, displayTime, isWaiting, markEmptied, moduleOf, readAppliance, statusWord, timeLeft, watches, wordsOf,
} from '../../devices/appliance/index.ts';
import type { ApplianceCommand, ApplianceState } from '../../devices/appliance/index.ts';
import { CLOTHES } from '../../features/laundry/view.ts';
import { devicesOf } from '../../home/home.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { haIcon } from '../../ui/icon.ts';
import { FancyCard, fancyCss } from './base.ts';

const DRUM_X = 120;
const DRUM_Y = 178;
const RING = 2 * Math.PI * 84; // length of the progress ring
type Button = Extract<ApplianceCommand, { do: 'start' | 'pause' | 'stop' | 'power' }>['do'];

class WasherCard extends FancyCard {
  private confirm = new ConfirmTap(() => this.redraw());
  private get appliance() {
    const all = devicesOf(this.home, 'appliance');
    return all.find(({ id }) => id === this.config.device) ?? all.find(({ type }) => type === 'washer') ?? all[0];
  }

  getGridOptions() {
    return { columns: 12, rows: 8, min_rows: 6 };
  }

  override signature(hass: typeof this.hass) {
    const { appliance } = this;
    if (!appliance) return '';
    const left = readAppliance(hass, appliance).secondsLeft;
    return this.sigOf(hass, watches(appliance)) + '#' + (left == null ? '' : Math.round(left / 60)) + '|' + this.confirm.armed;
  }

  override onAction(d: DOMStringMap) {
    const { appliance } = this;
    if (!appliance || !d.act) return;
    if (d.act === 'emptied') return void this.call(...markEmptied(appliance));
    const command = d.act as Button;
    if (command !== 'stop') this.confirm.clear();
    else if (!this.confirm.tap('stop')) return this.redraw();
    const call = moduleOf(appliance).call(this.hass, appliance, { do: command });
    if (call) void this.call(...call);
    this.redraw();
  }

  override render(): string | void {
    const { appliance, hass } = this;
    if (!appliance) return `<div>${say('This home has no appliance in its settings')}</div>`;
    const module = moduleOf(appliance);
    const w = readAppliance(hass, appliance);
    const words = wordsOf(appliance);
    const left = timeLeft(w.secondsLeft);
    const color = applianceColour(w, '#7b8aa6');
    const waiting = isWaiting(hass, appliance) && !w.running;
    const facts = [...module.facts(hass, appliance), w.cycles && sayCount(Number(w.cycles), '{n} cycle|{n} cycles', { n: w.cycles })].filter(Boolean);

    /** A round button; greyed out while its entity has no state, left out when the appliance has none. */
    const button = (command: Button, icon: string, title: string, cls: string) => {
      const call = module.call(hass, appliance, { do: command });
      if (!call) return '';
      const armed = command === 'stop' && this.confirm.isArmed('stop');
      const dead = ['unavailable', 'unknown'].includes(stateOf(hass, String(call[2].entity_id)));
      return [
        `<button class="rb ${cls} ${dead ? 'dis' : ''}" data-act="${command}" title="${armed ? say('Tap again to stop') : title}">`,
        haIcon(armed ? 'mdi:alert' : icon), '</button>',
      ].join('');
    };

    const inside = [
      `<div class="lw">${haIcon('mdi:basket-unfill')}<div class="t"><b>${words.waiting}</b>${words.inside}</div>`,
      `<button type="button" data-act="emptied">${say('Mark emptied')}</button></div>`,
    ].join('');
    this.shadowRoot.innerHTML = `<style>${fancyCss}
        .card{padding:18px 16px 16px;
          background:linear-gradient(160deg,color-mix(in srgb,${color} 16%,var(--card-background-color,#1c1f26)) 0%,var(--card-background-color,#1c1f26) 62%);
          border:1px solid color-mix(in srgb,${color} 30%,transparent);display:flex;flex-direction:column;
          align-items:center}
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
        .rb{width:46px;height:46px;border-radius:50%;border:0;cursor:pointer;display:flex;align-items:center;
          justify-content:center;color:var(--primary-text-color,#fff);
          background:color-mix(in srgb,var(--primary-text-color,#fff) 11%,transparent);
          transition:transform .15s,background .2s}
        .rb:hover{transform:scale(1.08)}.rb:active{transform:scale(.94)}
        .rb.on{background:#22c55e;color:#fff}.rb.go{background:#16a34a;color:#fff}.rb.stopb{background:#dc2626;color:#fff}.rb.dis{opacity:.35}
        .lw{display:flex;align-items:center;gap:10px;width:100%;margin-top:12px;padding:10px 12px;border-radius:16px;
          background:rgba(255,170,60,.16);border:1px solid rgba(255,190,100,.45)}
        .lw ha-icon{color:#ffb44d;flex:none}
        .lw .t{flex:1;min-width:0;font-size:13px;line-height:1.3}
        .lw .t b{display:block;font-size:14px}
        .lw button{flex:none;border:0;cursor:pointer;padding:8px 14px;border-radius:999px;background:#ffb44d;color:#1b1406;
          font-weight:700;font-size:13px;font-family:inherit}
        .lw button:active{transform:scale(.95)}
      </style>
      <ha-card><div class="card">
        ${machine(w, color, displayOf(w))}
        <div class="title">${esc(this.config.name ?? appliance.name)}</div>
        <div class="status">${esc(statusWord(appliance, w))}${w.running && w.progress ? ' · ' + Math.round(w.progress) + '%' : ''}</div>
        <div class="sub">${esc(w.program || '–')}${w.running && left ? ` · ${say('{time} left', { time: left })}` : ''}</div>
        <div class="chips">${facts.map((fact) => `<span class="chip">${esc(fact)}</span>`).join('')}</div>
        ${waiting ? inside : ''}<div class="ctrl">
          ${button('power', 'mdi:power', say('Power [button]'), w.off ? '' : 'on')}
          ${button('start', 'mdi:play', say('Start'), 'go')}
          ${button('pause', 'mdi:pause', say('Pause'), '')}
          ${button('stop', 'mdi:stop', say('Stop'), 'stopb')}
        </div>
      </div></ha-card>`;
  }
}

/** What its display says: the time left, or a short word. */
function displayOf(w: ApplianceState) {
  if (w.running) return w.secondsLeft != null ? displayTime(w.secondsLeft) : say('RUN');
  if (w.error) return say('ERR');
  if (w.finished) return say('END');
  if (w.paused) return say('PAUSE');
  if (w.scheduled || w.attention) return say('WAIT');
  return w.off ? '--:--' : say('READY');
}

/** A spot in the drum: `share` of the way round, `radius` from the middle. */
const inDrum = (share: number, radius: number) =>
  [DRUM_X + radius * Math.cos(share * 2 * Math.PI), DRUM_Y + radius * Math.sin(share * 2 * Math.PI)].map((v) => v.toFixed(1));

/** What turns: the holes of the drum and the clothes. */
const drum = [
  ...Array.from({ length: 16 }, (_, i) => {
    const [x, y] = inDrum(i / 16, 50);
    return `<circle cx="${x}" cy="${y}" r="1.8" fill="#0b1426" opacity=".5"/>`;
  }),
  ...[...CLOTHES, '#ffffff'].map((fill, i) => {
    const [x, y] = inDrum(i / 6, 26);
    return `<ellipse cx="${x}" cy="${y}" rx="17" ry="11" transform="rotate(${(60 * i + 40).toFixed(0)} ${x} ${y})" fill="${fill}" opacity=".92"/>`;
  }),
].join('');

const bubbles = [0, 1, 2, 3, 4].map((i) => {
  const rise = `style="animation:rise ${(2 + 0.5 * i).toFixed(1)}s ease-in infinite;animation-delay:-${0.7 * i}s"`;
  return `<circle cx="${86 + 17 * i}" cy="222" r="${2 + (i % 3)}" fill="#dff4ff" opacity=".7" ${rise}/>`;
}).join('');

/** Over the glass: a tick when it is done, red for an error. */
const DONE = `<circle cx="120" cy="178" r="64" fill="#22c55e" opacity=".22" class="glow"/>
  <path d="M98 178 l16 16 l30 -34" fill="none" stroke="#eafff2" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`;
const FAILED = '<circle cx="120" cy="178" r="64" fill="#ef4444" opacity=".25" class="glow"/>';

/** The washing machine drawing: display, dial, progress ring, drum with clothes, water and bubbles. */
function machine(w: ApplianceState, color: string, display: string) {
  const water = w.running ? 192 : w.paused ? 196 : 248; // how high the water stands
  const dial = w.running ? 60 : w.off ? -50 : 20;
  const done = `${((w.progress / 100) * RING).toFixed(1)} ${RING.toFixed(1)}`;
  const progress = `<circle cx="120" cy="178" r="84" fill="none" stroke="${color}" stroke-width="7" stroke-linecap="round"
    stroke-dasharray="${done}" transform="rotate(-90 120 178)"/>`;
  return `<svg viewBox="0 0 240 306" role="img" aria-label="${say('Washing machine')}">
    <defs>
      <linearGradient id="body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfcfe"/><stop offset="1" stop-color="#cfd6e4"/></linearGradient>
      <radialGradient id="glass" cx=".35" cy=".3"><stop offset="0" stop-color="#2b4170"/><stop offset="1" stop-color="#0d1630"/></radialGradient>
      <linearGradient id="water" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#7fd4ff" stop-opacity=".85"/><stop offset="1" stop-color="#2b7fd6" stop-opacity=".9"/>
      </linearGradient>
      <clipPath id="drumClip"><circle cx="120" cy="178" r="59"/></clipPath>
    </defs>
    <ellipse cx="120" cy="298" rx="92" ry="6" fill="#000" opacity=".25"/>
    <rect x="20" y="8" width="200" height="284" rx="24" fill="url(#body)" stroke="#aeb8cb" stroke-width="2"/>
    <rect x="20" y="8" width="200" height="66" rx="24" fill="#e6ebf4"/>
    <rect x="20" y="52" width="200" height="22" fill="#e6ebf4"/>
    <line x1="28" y1="74" x2="212" y2="74" stroke="#aeb8cb" stroke-width="1.5"/>
    <rect x="58" y="24" width="96" height="32" rx="8" fill="#0a1220"/>
    <text x="106" y="47" text-anchor="middle" font-family="ui-monospace,Menlo,Consolas,monospace" font-size="19" font-weight="700"
      fill="${color}" ${w.running ? '' : 'opacity=".9"'}>${esc(display)}</text>
    <circle cx="188" cy="40" r="15" fill="#d3dae8" stroke="#aeb8cb" stroke-width="2"/>
    <line x1="188" y1="40" x2="188" y2="29" stroke="#4b5870" stroke-width="3" stroke-linecap="round" transform="rotate(${dial} 188 40)"/>
    <circle cx="40" cy="40" r="5" fill="${w.off ? '#9aa5ba' : color}" ${w.running ? 'class="glow"' : ''}/>
    <circle cx="120" cy="178" r="84" fill="none" stroke="#c0c9da" stroke-width="7" opacity=".7"/>
    ${w.progress > 0 ? progress : ''}
    <circle cx="120" cy="178" r="76" fill="#cfd6e4" stroke="#a9b3c8" stroke-width="4"/>
    <circle cx="120" cy="178" r="64" fill="url(#glass)"/>
    <g clip-path="url(#drumClip)">
      <g class="drum ${w.running ? '' : 'stop'}">${drum}</g>
      <g transform="translate(0 ${water})"><g class="wave" style="${w.running ? '' : 'animation:none'}">
        <path d="M40 0 q10 -8 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 V90 H40 Z" fill="url(#water)"/></g></g>
      ${w.running ? bubbles : ''}
    </g>
    <ellipse cx="96" cy="148" rx="26" ry="12" transform="rotate(-35 96 148)" fill="#fff" opacity=".16"/>
    <circle cx="120" cy="178" r="64" fill="none" stroke="#8d98b0" stroke-width="2" opacity=".6"/>
    ${w.finished ? DONE : ''}
    ${w.error ? FAILED : ''}
    <rect x="96" y="268" width="48" height="8" rx="4" fill="#b8c1d3"/>
  </svg>`;
}

export const washer = ['fancy-washer-card', WasherCard, {
  name: 'Fancy washing machine', description: 'An animated washer, dryer or dishwasher with its controls',
}] as const;
