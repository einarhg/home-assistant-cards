// fancy-hero-card: a banner with an animated sky (sun or moon, stars, clouds, rain, snow, fog)
// over hills and the house, a greeting, the outside temperature, and status chips.
// Tapping a chip locks the door, marks the laundry emptied (with a second tap), or opens details.

import { attrOf, openMoreInfo, stateObj, stateOf } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { dateText, greeting, hourNow } from '../../core/time.ts';
import { emptiedKey, markEmptied } from '../../devices/appliance/index.ts';
import { lampsOn } from '../../devices/light/lamps.ts';
import { lampsOf } from '../../devices/light/room-lights.ts';
import { weatherName } from '../../devices/weather.ts';
import { lockDoor } from '../../features/device-list/actions.ts';
import { PageWeather, pageWeatherCss } from '../../features/floorplan/outside/page-weather.ts';
import { greetedName, homeFacts } from '../../features/warnings/facts.ts';
import { devicesOf } from '../../home/home.ts';
import { outsideReading } from '../../home/rooms.ts';
import { breath } from '../../ui/beat.ts';
import { ConfirmTap, armedAttributes, twoTapName } from '../../ui/confirm-tap.ts';
import { attributes, html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { pageSky, showsPageWeather, skyHtml } from '../../ui/sky.ts';
import { FancyCard, fancyControls } from './base.ts';
import { skyPhase, skyPicture } from './hero-sky.ts';

/** The button of what plays or runs. */
const LIVE = breath('flicker', 0.78, 1);

class HeroCard extends FancyCard {
  private timer: ReturnType<typeof setInterval> | undefined;
  private weather = new PageWeather(this);
  private confirm = new ConfirmTap(() => this.redraw(), { root: this.shadowRoot });

  override start() {
    this.weather.draw();
    this.timer = setInterval(() => {
      if (this.hass) this.update(this.hass);
    }, 60000);
  }

  override stop() {
    this.weather.stop();
    clearInterval(this.timer);
    this.confirm.clear();
  }

  override afterRender() { this.weather.draw(); }

  getGridOptions() {
    return { columns: 'full', rows: 5, min_rows: 4 };
  }

  override signature(hass: typeof this.hass) {
    const { home } = this;
    const elevation = attrOf(hass, home.sun, 'elevation');
    return JSON.stringify([
      hourNow(home), stateOf(hass, home.weather), outsideReading(hass, home), stateOf(hass, home.sun),
      showsPageWeather(home.backgroundStyle) && this.sigOf(hass, [home.sun, home.weather]),
      elevation == null ? '' : Math.round(2 * parseFloat(String(elevation))), homeFacts(hass, home), this.confirm.armed,
    ]);
  }

  private sky(weather: string) {
    const { hass, home } = this;
    if (home.backgroundStyle !== 'classic') return skyHtml(pageSky(hass, home));
    const { elevation, azimuth } = stateObj(hass, home.sun)?.attributes ?? {};
    const numberIn = (value: unknown, otherwise: number) => { const n = parseFloat(String(value)); return Number.isFinite(n) ? n : otherwise; };
    const sun = { elevation: numberIn(elevation, -30), azimuth: numberIn(azimuth, 180) };
    return skyPicture(sun, skyPhase(sun.elevation), weather, lampsOn(hass, lampsOf(hass, home)) > 0);
  }

  override render() {
    const { hass, home } = this;
    const weather = stateOf(hass, home.weather) || '';
    const { temp: outside, fallback } = outsideReading(hass, home);
    const description = home.weather ? say(fallback ? '{weather} forecast' : '{weather} outside', { weather: weatherName(weather) }) : '';
    const name = greetedName(hass, home);
    return html`<ha-card><div class="card">
        ${this.sky(weather)}
        <div class="ov">
          <div class="top">
            <div>
              <div class="greet">${greeting(hourNow(home))}${name ? ',' : ''}</div><div class="name">${name || say('Welcome home')}</div>
              <div class="date">${dateText(Date.now(), home)}</div>
            </div>
            ${home.weather || home.outside ? html`<div class="temp">
              <div class="big">${outside == null ? '–' : Math.round(outside)}°</div>
              ${description ? html`<div class="wx">${description}</div>` : ''}
            </div>` : ''}
          </div>
          <div class="chips">${homeFacts(hass, home).map(({ icon, text, tone, hint, tap }) => {
            const words = `${text}${hint ? ' · ' + hint : ''}`;
            const inside = html`${haIcon(icon)}<span>${words}</span>`, look = `${tap ? 'btn' : 'chip'} ${tone}`;
            if (!tap) return html`<div class=${look}>${inside}</div>`;
            if (tap.do !== 'emptied') return html`<button class=${look} data-act=${tap.do} data-id=${tap.entity}>${inside}</button>`;
            const waits = this.confirm.isArmed(emptiedKey(tap.appliance));
            return html`<button class=${look} data-act="emptied" data-id=${tap.appliance.id} ${attributes(armedAttributes(waits, say('Mark emptied')))}>${
              haIcon(icon)}${twoTapName(waits, words)}</button>`;
          })}</div>
        </div>
      </div></ha-card>`;
  }

  static override styles = `${fancyControls}${pageWeatherCss}
        .card{min-height:268px;background:#0b1220}
        svg.bg{position:absolute;inset:0;width:100%;height:100%}
        .ov{position:relative;z-index:1;min-height:268px;padding:22px 26px 18px;display:flex;flex-direction:column;
          justify-content:space-between;color:#fff;
          text-shadow:0 1px 2px rgba(10,20,45,.55),0 0 10px rgba(10,20,45,.6),0 0 24px rgba(10,20,45,.45)}
        .top{display:flex;justify-content:space-between;align-items:flex-start;gap:12px}
        .greet{font-size:15px;opacity:.9;letter-spacing:.3px}
        .name{font-size:34px;font-weight:600;line-height:1.1;letter-spacing:-.5px}
        .date{font-size:13px;opacity:.8;margin-top:4px}
        .temp{text-align:right}
        .big{font-size:64px;font-weight:300;line-height:1;letter-spacing:-2px}
        .wx{font-size:14px;opacity:.92;margin-top:2px}
        .chips{display:flex;flex-wrap:wrap;gap:8px}
        .chips{align-items:center}
        .chips .btn,.chip{font-size:13px}
        .chip{display:flex;align-items:center;gap:7px;padding:7px 0;font-weight:500}
        ${LIVE.keyframes}.btn.live{animation:${LIVE.run}}
        @media(max-width:520px){.big{font-size:48px}.name{font-size:28px}}`;

  override onAction({ act, id = '' }: DOMStringMap) {
    if (act === 'lock') lockDoor(this, id);
    else if (act === 'info') openMoreInfo(this, id);
    else if (act === 'emptied') {
      const appliance = devicesOf(this.home, 'appliance').find((a) => a.id === id);
      if (appliance && this.confirm.tap(emptiedKey(appliance))) void this.call(...markEmptied(appliance));
      this.redraw();
    }
  }
}

export const hero = ['fancy-hero-card', HeroCard, { name: 'Fancy hero banner', description: 'Animated sky, weather and house banner' }] as const;
