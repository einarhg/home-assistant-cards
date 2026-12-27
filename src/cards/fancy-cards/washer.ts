// fancy-washer-card: an appliance as a large white machine (what is in it, a display with the time left), its program, settings and
// cycle count, and its buttons.

import { say, sayCount } from '../../core/say.ts';
import {
  applianceColour, applianceMotionCss, applianceSvg, isAway, isWaiting, markEmptied, moduleOf, readAppliance, statusWord, timeLeft, watches, wordsOf,
} from '../../devices/appliance/index.ts';
import type { ApplianceCommand } from '../../devices/appliance/index.ts';
import { devicesOf } from '../../home/home.ts';
import { armedAttributes, ConfirmTap } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { FancyCard, fancyCss } from './base.ts';

type Button = Extract<ApplianceCommand, { do: 'start' | 'pause' | 'stop' | 'power' }>['do'];

class WasherCard extends FancyCard {
  protected override deviceKind = 'appliance' as const;
  private confirm = new ConfirmTap(() => this.redraw(), { root: this.shadowRoot });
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
    const call = moduleOf(appliance).call(this.hass, appliance, { do: command });
    if (!call || isAway(this.hass, call)) return;
    if (command === 'stop' && !this.confirm.tap('stop')) return this.redraw();
    void this.call(...call);
    this.redraw();
  }

  override render() {
    const { appliance, hass } = this;
    if (!appliance) return html`<div>${say('This home has no appliance in its settings')}</div>`;
    const module = moduleOf(appliance);
    const w = readAppliance(hass, appliance);
    const words = wordsOf(appliance);
    const left = timeLeft(w.secondsLeft);
    const color = applianceColour(w, '#7b8aa6');
    const waiting = isWaiting(hass, appliance) && !w.running;
    const facts = [...module.facts(hass, appliance), w.cycles && sayCount(Number(w.cycles), '{n} cycle|{n} cycles', { n: w.cycles })].filter(Boolean);

    /** A round button; greyed out while its entity is away, left out when the appliance has none. */
    const button = (command: Button, icon: string, title: string, cls: string) => {
      const call = module.call(hass, appliance, { do: command });
      if (!call) return '';
      const armed = command === 'stop' && this.confirm.isArmed('stop');
      return html`<button class="rb ${cls}" ?disabled=${isAway(hass, call)} data-act=${command}
        ${attributes(armedAttributes(armed, title))} title=${armed ? say('Tap again to stop') : title}>${
        haIcon(armed ? 'mdi:alert' : icon)}</button>`;
    };

    const inside = html`<div class="lw">${haIcon('mdi:basket-unfill')}<div class="t"><b>${words.waiting}</b>${words.inside}</div>
      <button type="button" data-act="emptied">${say('Mark emptied')}</button></div>`;
    return html`<ha-card><div class="card" style="--c:${color}">
        ${applianceSvg(appliance, w, { colour: color, waiting, look: 'white' })}
        <div class="title">${this.config.name ?? appliance.name}</div>
        <div class="status">${statusWord(appliance, w)}${w.running && w.progress ? ' · ' + Math.round(w.progress) + '%' : ''}</div>
        <div class="sub">${w.program || '–'}${w.running && left ? ` · ${say('{time} left', { time: left })}` : ''}</div>
        <div class="chips">${facts.map((fact) => html`<span class="chip">${fact}</span>`)}</div>
        ${waiting ? inside : ''}<div class="ctrl">
          ${button('power', 'mdi:power', say('Power [button]'), w.off ? '' : 'on')}
          ${button('start', 'mdi:play', say('Start'), 'go')}
          ${button('pause', 'mdi:pause', say('Pause'), '')}
          ${button('stop', 'mdi:stop', say('Stop'), 'stopb')}
        </div>
      </div></ha-card>`;
  }

  /** --c: the colour of what it does. */
  static override styles = `${fancyCss}
        .card{padding:18px 16px 16px;
          background:linear-gradient(160deg,color-mix(in srgb,var(--c) 16%,var(--card-background-color,#1c1f26)) 0%,var(--card-background-color,#1c1f26) 62%);
          border:1px solid color-mix(in srgb,var(--c) 30%,transparent);display:flex;flex-direction:column;
          align-items:center}
        svg{width:100%;max-width:236px;height:auto;filter:drop-shadow(0 10px 18px rgba(0,0,0,.35))}
        ${applianceMotionCss}
        .title{font-size:17px;font-weight:600;margin-top:8px}
        .status{font-size:13px;margin-top:2px;color:color-mix(in srgb,var(--c) 72%,var(--primary-text-color,#fff));
          font-weight:600;letter-spacing:.4px;text-transform:uppercase}
        .sub{font-size:13px;opacity:.75;margin-top:3px;text-align:center}
        .chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:12px}
        .chip{padding:5px 11px;border-radius:999px;font-size:12px;background:color-mix(in srgb,var(--primary-text-color,#fff) 9%,transparent)}
        .ctrl{display:flex;gap:12px;margin-top:14px}
        .rb{width:46px;height:46px;border-radius:50%;border:0;cursor:pointer;display:flex;align-items:center;
          justify-content:center;color:var(--primary-text-color,#fff);
          background:color-mix(in srgb,var(--primary-text-color,#fff) 11%,transparent);
          transition:transform .15s,background .2s}
        .rb:hover{transform:scale(1.08)}.rb:active{transform:scale(.94)}
        .rb.on{background:#22c55e;color:#fff}.rb.go{background:#15803d;color:#fff}.rb.stopb{background:#dc2626;color:#fff}
        .rb:disabled{opacity:.35;cursor:default}
        .lw{display:flex;align-items:center;gap:10px;width:100%;margin-top:12px;padding:10px 12px;border-radius:16px;
          background:rgba(255,170,60,.16);border:1px solid rgba(255,190,100,.45)}
        .lw ha-icon{color:#ffb44d;flex:none}
        .lw .t{flex:1;min-width:0;font-size:13px;line-height:1.3}
        .lw .t b{display:block;font-size:14px}
        .lw button{flex:none;border:0;cursor:pointer;padding:8px 14px;border-radius:999px;background:#ffb44d;color:#1b1406;
          font-weight:700;font-size:13px;font-family:inherit}
        .lw button:active{transform:scale(.95)}`;
}

export const washer = ['fancy-washer-card', WasherCard, {
  name: 'Fancy washing machine', description: 'An animated washer, dryer or dishwasher with its controls',
}] as const;
