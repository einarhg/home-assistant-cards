// A page with no floor plan has north at the top, and just the current weather. Its size can change without a new reading.

import type { HassStates } from '../../../core/ha.ts';
import type { CardHost } from '../../../ui/host.ts';
import { pageSky, showsPageWeather } from '../../../ui/sky.ts';
import { Backdrop, backdropCss, sceneOf } from './backdrop.ts';
import { readOutside } from './outside.ts';
import type { Place } from './place.ts';

interface Host extends Pick<CardHost, 'home' | 'shadowRoot' | 'isConnected'> {
  hass: (HassStates & { config?: Place }) | undefined;
}

export class PageWeather {
  private readonly card: Host;
  private backdrop = new Backdrop();
  private place: HTMLElement | undefined;
  private observer: ResizeObserver | undefined;

  constructor(card: Host) {
    this.card = card;
  }

  /** Called after drawing and when the card comes back on screen. A player may be showing cover art instead. */
  draw() {
    const { home, shadowRoot, hass, isConnected } = this.card;
    const place = isConnected && showsPageWeather(home.backgroundStyle) ? shadowRoot.querySelector<HTMLElement>('.weather-sky') : null;
    if (this.place && this.place !== place) this.stop();
    if (!place) return;
    if (!this.place) {
      this.place = place;
      this.observer = new ResizeObserver(() => { if (this.place === place) this.draw(); });
      this.observer.observe(place);
    }
    const { clientWidth: width, clientHeight: height } = place;
    if (!width || !height) return;
    const { sun, weather } = pageSky(hass, home);
    const now = Date.now(), outside = readOutside(sun, weather, [], now);
    this.backdrop.draw(place, sceneOf(outside, [width, height], now, hass?.config ?? {}, { north: 0, turned: false }, home.backgroundStyle));
  }

  stop() {
    this.observer?.disconnect();
    this.observer = this.place = undefined;
    this.backdrop.clear();
  }
}

/** Dim the moving sky where the text and controls are directly on it. */
export const pageWeatherCss = backdropCss('.weather-sky') + `
  .weather-sky,.weather-sky::after{position:absolute;inset:0;pointer-events:none}
  .weather-sky::after{content:"";background:#04112d59}
`;
