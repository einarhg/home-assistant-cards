// fancy-washer-card: an appliance as a large white machine (what is in it, a display with the time left), its program, settings and
// cycle count, and its buttons.

import { stateOf } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import {
  applianceColour, applianceMotionCss, applianceSvg, isWaiting, markEmptied, moduleOf, readAppliance, statusWord, timeLeft, watches, wordsOf,
} from '../../devices/appliance/index.ts';
import type { ApplianceCommand } from '../../devices/appliance/index.ts';
import { devicesOf } from '../../home/home.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { draw } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { FancyCard, fancyCss } from './base.ts';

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
    draw(`<style>${fancyCss}
        .card{padding:18px 16px 16px;
          background:linear-gradient(160deg,color-mix(in srgb,${color} 16%,var(--card-background-color,#1c1f26)) 0%,var(--card-background-color,#1c1f26) 62%);
          border:1px solid color-mix(in srgb,${color} 30%,transparent);display:flex;flex-direction:column;
          align-items:center}
        svg{width:100%;max-width:236px;height:auto;filter:drop-shadow(0 10px 18px rgba(0,0,0,.35))}
        ${applianceMotionCss}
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
        ${applianceSvg(appliance, w, { colour: color, waiting, look: 'white' })}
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
      </div></ha-card>`, this.shadowRoot);
  }
}

export const washer = ['fancy-washer-card', WasherCard, {
  name: 'Fancy washing machine', description: 'An animated washer, dryer or dishwasher with its controls',
}] as const;
