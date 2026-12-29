// fancy-washer-card: an appliance as a large white machine (what is in it, a display with the time left), its program, settings and
// cycle count, and its buttons.

import { say, sayCount } from '../../core/say.ts';
import {
  applianceColour, applianceMotionCss, applianceSvg, isWaiting, markEmptied, factsAbout, offerOf, readAppliance, statusWord, timeLeft, watches, wordsOf,
} from '../../devices/appliance/index.ts';
import type { Press } from '../../devices/appliance/index.ts';
import { devicesOf } from '../../home/home.ts';
import { armedAttributes, ConfirmTap } from '../../ui/confirm-tap.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { FancyCard, fancyControls } from './base.ts';

class WasherCard extends FancyCard {
  protected override deviceKind = 'appliance' as const;
  private confirm = new ConfirmTap(() => this.redraw(), { root: this.shadowRoot });
  override stop() { this.confirm.clear(); }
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
    // It may do something else by now than when the button was drawn.
    const press = d.act as Press, offer = offerOf(this.hass, appliance, press);
    if (!offer || offer.away || d.to !== offer.to) return;
    if (this.confirm.go(press, offer.does, offer.twice)) void this.call(...offer.call);
    this.redraw();
  }

  override render() {
    const { appliance, hass } = this;
    if (!appliance) return html`<div>${say('This home has no appliance in its settings')}</div>`;
    const w = readAppliance(hass, appliance);
    const words = wordsOf(appliance);
    const left = timeLeft(w.secondsLeft);
    const color = applianceColour(w, '#7b8aa6');
    const waiting = isWaiting(hass, appliance) && !w.running;
    const facts = [...factsAbout(hass, appliance), w.cycles && sayCount(Number(w.cycles), '{n} cycle|{n} cycles', { n: w.cycles })].filter(Boolean);

    /** A round button; greyed out while its entity is away, left out when there is nothing to ask for now. */
    const button = (press: Press, icon: string, title: string, cls: string) => {
      const offer = offerOf(hass, appliance, press);
      this.confirm.settle(press, offer?.does ?? '');
      if (!offer) return '';
      const armed = offer.twice && this.confirm.isArmed(press, offer.does);
      const again = say(press === 'stop' ? 'Tap again to stop' : 'Tap again: {name}', { name: title });
      return html`<button class="btn round ${cls}" ?disabled=${offer.away} data-act=${press} data-to=${offer.to ?? nothing}
        ${attributes(armedAttributes(armed, title))} title=${armed ? again : title}>${haIcon(armed ? 'mdi:alert' : icon)}</button>`;
    };

    const inside = html`<div class="lw">${haIcon('mdi:basket-unfill')}<div class="t"><b>${words.waiting}</b>${words.inside}</div>
      <button class="btn" type="button" data-act="emptied">${say('Mark emptied')}</button></div>`;
    return html`<ha-card><div class="card" style="--c:${color}">
        ${applianceSvg(appliance, w, { colour: color, waiting, look: 'white' })}
        <div class="title">${this.config.name ?? appliance.name}</div>
        <div class="status">${statusWord(appliance, w)}${w.running && w.progress ? ' · ' + Math.round(w.progress) + '%' : ''}</div>
        <div class="sub">${w.program || '–'}${w.running && left ? ` · ${say('{time} left', { time: left })}` : ''}</div>
        <div class="chips">${facts.map((fact) => html`<span class="chip">${fact}</span>`)}</div>
        ${waiting ? inside : ''}<div class="ctrl">
          ${button('power', 'mdi:power', say('Power [button]'), w.off ? '' : 'on')}
          ${button('start', 'mdi:play', say(w.paused ? 'Resume' : 'Start'), 'go')}
          ${button('pause', 'mdi:pause', say('Pause'), '')}
          ${button('stop', 'mdi:stop', say('Stop'), 'bad')}
        </div>
      </div></ha-card>`;
  }

  /** --c: the colour of what it does. */
  static override styles = `${fancyControls}
        .card{padding:18px 16px 16px;display:flex;flex-direction:column;align-items:center}
        svg{width:100%;max-width:236px;height:auto;filter:drop-shadow(0 10px 18px rgba(0,0,0,.35))}
        ${applianceMotionCss}
        .title{font-size:17px;font-weight:600;margin-top:8px}
        .status{font-size:13px;margin-top:2px;color:color-mix(in srgb,var(--c) 55%,var(--primary-text-color,#fff));
          font-weight:600}
        .sub{font-size:13px;opacity:.75;margin-top:3px;text-align:center}
        .chips{display:flex;flex-wrap:wrap;justify-content:center;gap:6px;margin-top:12px}
        .chip{padding:5px 11px;border-radius:999px;font-size:12px;background:color-mix(in srgb,var(--primary-text-color,#fff) 9%,transparent)}
        .ctrl{display:flex;gap:12px;margin-top:14px}
        .ctrl .btn{width:46px;height:46px}
        .lw{display:flex;align-items:center;gap:10px;width:100%;margin-top:12px;padding:10px 12px;border-radius:16px;
          background:rgba(255,170,60,.16);border:1px solid rgba(255,190,100,.45)}
        .lw ha-icon{color:#ffb44d;flex:none}
        .lw .t{flex:1;min-width:0;font-size:13px;line-height:1.3}
        .lw .t b{display:block;font-size:14px}
        .lw .btn{font-size:13px}`;
}

export const washer = ['fancy-washer-card', WasherCard, {
  name: 'Fancy washing machine', description: 'An animated washer, dryer or dishwasher with its controls',
}] as const;
