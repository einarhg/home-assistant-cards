// fancy-hero-card: a banner with an animated sky (sun or moon, stars, clouds, rain, snow, fog)
// over hills and the house, a greeting, the outside temperature, and status chips.
// Tapping a chip locks the door, marks the laundry emptied, or opens details.

import { attrOf, openMoreInfo, stateObj, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { dateText, greeting, hourNow } from '../../core/time.ts';
import { markEmptied } from '../../devices/appliance/index.ts';
import { lampsOn } from '../../devices/light/lamps.ts';
import { weatherName } from '../../devices/weather.ts';
import { lockDoor } from '../../features/actions/actions.ts';
import { greetedName, homeFacts } from '../../features/warnings/facts.ts';
import { devicesOf, lampsOf } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { draw } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { skyPhase } from '../../ui/sky.ts';
import { FancyCard, fancyCss } from './base.ts';
import { skyPicture } from './hero-sky.ts';

class HeroCard extends FancyCard {
  private timer: ReturnType<typeof setInterval> | undefined;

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

  override signature(hass: typeof this.hass) {
    const { home } = this;
    const elevation = attrOf(hass, home.sun, 'elevation');
    return JSON.stringify([
      hourNow(home), stateOf(hass, home.weather), outsideReading(hass, home), stateOf(hass, home.sun),
      elevation == null ? '' : Math.round(2 * parseFloat(String(elevation))), this.chips(),
    ]);
  }

  override render() {
    const { hass, home } = this;
    const { elevation, azimuth } = stateObj(hass, home.sun)?.attributes ?? {};
    const sun = { elevation: parseFloat(String(elevation ?? -30)), azimuth: parseFloat(String(azimuth ?? 180)) };
    const weather = stateOf(hass, home.weather) || '';
    const { temp: outside, fallback } = outsideReading(hass, home);
    const name = greetedName(hass, home);
    const picture = skyPicture(sun, skyPhase(sun.elevation), weather, lampsOn(hass, lampsOf(home)) > 0);

    draw(`<style>${fancyCss}
        .card{min-height:268px;background:#0b1220;box-shadow:0 8px 28px rgba(0,0,0,.28)}
        svg.bg{position:absolute;inset:0;width:100%;height:100%}
        .ov{position:relative;z-index:1;min-height:268px;padding:22px 26px 18px;display:flex;flex-direction:column;
          justify-content:space-between;color:#fff;text-shadow:0 2px 12px rgba(0,0,0,.35)}
        .top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
        .greet{font-size:15px;opacity:.9;letter-spacing:.3px}
        .name{font-size:34px;font-weight:700;line-height:1.1;letter-spacing:-.5px}
        .date{font-size:13px;opacity:.8;margin-top:4px}
        .temp{text-align:right}
        .big{font-size:64px;font-weight:200;line-height:1;letter-spacing:-2px}
        .wx{font-size:14px;opacity:.92;margin-top:2px}
        .chips{display:flex;flex-wrap:wrap;gap:8px}
        .chip{display:flex;align-items:center;gap:7px;padding:7px 13px;border-radius:999px;
          background:rgba(255,255,255,.16);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
          border:1px solid rgba(255,255,255,.22);font-size:13px;font-weight:500;text-shadow:none}
        .chip.warn{background:rgba(255,170,60,.3);border-color:rgba(255,190,100,.6)}
        .chip.good{background:rgba(70,220,140,.28);border-color:rgba(120,240,170,.55)}
        .chip.live{background:rgba(60,190,255,.3);border-color:rgba(120,215,255,.6);animation:flicker 2.2s ease-in-out infinite}
        .chip[data-act]{cursor:pointer;user-select:none;-webkit-tap-highlight-color:transparent;
          transition:transform .12s,background .2s}
        .chip[data-act]:active{transform:scale(.95)}
        @media(max-width:520px){.big{font-size:48px}.name{font-size:28px}}
      </style>
      <ha-card><div class="card">
        ${picture}
        <div class="ov">
          <div class="top">
            <div>
              <div class="greet">${greeting(hourNow(home))}${name ? ',' : ''}</div><div class="name">${esc(name || say('Welcome home'))}</div>
              <div class="date">${esc(dateText(Date.now(), home))}</div>
            </div>
            <div class="temp">
              <div class="big">${outside == null ? '–' : Math.round(outside)}°</div>
              <div class="wx">${esc(say(fallback ? '{weather} forecast' : '{weather} outside', { weather: weatherName(weather) }))}</div>
            </div>
          </div>
          <div class="chips">${this.chips()}</div>
        </div>
      </div></ha-card>`, this.shadowRoot);
  }

  private chips() {
    return homeFacts(this.hass, this.home).map(({ icon, text, tone, hint, tap }) => {
      const act = tap && ` data-act="${tap.do}" data-id="${esc(tap.do === 'emptied' ? tap.appliance.id : tap.entity)}"`;
      return `<div class="chip ${tone}"${act ?? ''}>${haIcon(icon)}<span>${esc(text)}${hint ? ' · ' + hint : ''}</span></div>`;
    }).join('');
  }

  override onAction({ act, id = '' }: DOMStringMap) {
    if (act === 'lock') lockDoor(this, id);
    else if (act === 'info') openMoreInfo(this, id);
    else if (act === 'emptied') {
      const appliance = devicesOf(this.home, 'appliance').find((a) => a.id === id);
      if (appliance) void this.call(...markEmptied(appliance));
    }
  }
}

export const hero = ['fancy-hero-card', HeroCard, { name: 'Fancy hero banner', description: 'Animated sky, weather and house banner' }] as const;
