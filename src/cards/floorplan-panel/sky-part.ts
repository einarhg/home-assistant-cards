// What is around the plan: the weather behind it, the shadow and the lamplight that the home throws, and the snow that lies outside. How
// each looks is in features/floorplan/outside/.

import { stateObj } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import { numberOr } from '../../core/num.ts';
import { HOUR } from '../../core/time.ts';
import { celsius } from '../../core/units.ts';
import { Backdrop } from '../../features/floorplan/outside/backdrop.ts';
import { groundPlace, paintGround } from '../../features/floorplan/outside/ground.ts';
import { floorCss, glassOf, lookOf, skyCss } from '../../features/floorplan/outside/look.ts';
import { paintLying, REMEMBERED, snowLying, trimWeather } from '../../features/floorplan/outside/lying.ts';
import type { Spell } from '../../features/floorplan/outside/lying.ts';
import { readOutside } from '../../features/floorplan/outside/outside.ts';
import { moonAt, wayTo } from '../../features/floorplan/outside/place.ts';
import type { MoonOrSun } from '../../features/floorplan/outside/place.ts';
import { floorColour, floorColours, PLAIN } from '../../features/floorplan/flooring.ts';
import type { Rgb } from '../../ui/blend.ts';
import type { HomeMap } from './card.ts';
import type { ActiveLamp } from './glow-part.ts';

export class SkyPart {
  card: HomeMap;
  private backdrop = new Backdrop();
  private history = new HistoryRequest();
  /** The weather of the last days, and when it was asked for. */
  private spells: Spell[] = [];
  private askedAt = 0;
  private drawn: Record<string, string | undefined> = {};
  /** Which of the two pictures of the ground shows. */
  private front = 0;

  constructor(card: HomeMap) {
    this.card = card;
  }

  /** Another plan, or the same one the other way round. */
  reset() {
    this.drawn = {};
  }

  /** The card leaves the page, or the home is another one. */
  stop() {
    this.backdrop.clear();
    this.history.cancel();
    this.spells = [];
    this.askedAt = 0;
  }

  draw() {
    const { card, card: { hass, home, floor, shadowRoot: root } } = this;
    const background = root.getElementById('bg');
    if (!background || !hass || !card.isConnected || !card.clientWidth) return;
    const now = Date.now();
    const lies = { north: floor.north, turned: !!card.portrait };
    const outside = readOutside(stateObj(hass, home.sun), stateObj(hass, home.weather), card.forecast(), now);
    const sun = { way: wayTo(outside.sun.from, lies), height: outside.sun.height };
    const moon = moonAt(now, hass.config ?? {}, sun.height, lies);
    const look = lookOf(outside, moon.light);
    const page = [card.clientWidth, card.clientHeight] as const;
    const sky = skyCss(look, outside, sun.way, moon, page);
    this.backdrop.draw(background, {
      outside, look, sky, moon, page, along: wayTo(outside.wind.from + 180, lies), light: moon.light > 0.05 ? moon.way : sun.way,
    });
    card.style.setProperty('--sky', sky); // the top bar has it too where there is no blur
    // In Climate the floors have the colour of their temperature, which their own would change
    const ground = (colour: Rgb) => floorCss(look, card.matches('.climate') ? PLAIN : colour);
    card.style.setProperty('--ground', ground(floorColour(floor)));
    // Rooms with a floor of their own
    floorColours(floor).forEach((colour, i) => { if (colour) root.getElementById(`own-${i}`)?.style.setProperty('fill', ground(colour)); });
    card.glow.setDaylight(look.daylight, look.colourful);
    card.style.setProperty('--dim', glassOf(look).toFixed(2));
    const casts = sun.height > 0 ? { ...sun, light: Math.min(1, sun.height / 6) } : { ...moon, light: 0.8 * moon.light };
    // Where the plan shows something else than the lamps, no light falls out of the windows either
    const lamps = card.matches('.climate,.chores') ? [] : card.glow.lamps;
    this.drawGround(lamps, { ...casts, light: casts.light * look.clear }, look.day, Math.max(outside.fog, outside.snow, 0.5 * outside.rain));
    this.drawLying(look.day, now);
  }

  /** The shadow and the light out of the windows: two pictures, the new one fades in over the old one, like the light on the floor. */
  private drawGround(on: readonly ActiveLamp[], light: MoonOrSun, day: number, mist: number) {
    const { floor, portrait, shadowRoot: root } = this.card;
    const round = (v: number) => Math.round(v * 20);
    const lamps = day < 0.8 ? on.map(({ key, pct, rgb }) => [key, pct, rgb]) : [];
    const casts = [...light.way.map(round), round(light.light), Math.round(light.height), round(day), round(mist)];
    const key = JSON.stringify([floor.id, portrait, casts, lamps, lamps.length && this.card.glow.clothsKey]);
    if (this.drawn.ground === key) return;
    const first = !this.drawn.ground;
    this.drawn.ground = key;
    if (!first) this.front = 1 - this.front;
    const pictures = [0, 1].map((n) => root.getElementById(`ground${n}`));
    const picture = pictures[this.front];
    if (!(picture instanceof HTMLCanvasElement)) return;
    paintGround(picture, floor, !!portrait, { lamps: on, light, day, mist, cloths: this.card.glow.cloths });
    picture.style.cssText = groundPlace(floor, !!portrait);
    root.getElementById('around')?.classList.toggle('live', this.card.glow.live);
    pictures.forEach((one, n) => one?.classList.toggle('front', n === this.front));
  }

  /** Snow on the balcony or in the garden. */
  private drawLying(day: number, now: number) {
    const { card: { floor, portrait, shadowRoot: root } } = this;
    const picture = root.getElementById('lying');
    if (!(picture instanceof HTMLCanvasElement) || !floor.rooms.some(({ outdoor }) => outdoor)) return;
    const much = Math.round(10 * snowLying(this.weatherSoFar(now), now)) / 10;
    const key = JSON.stringify([floor.id, portrait, much, much && Math.round(day * 10)]);
    if (this.drawn.lying === key) return;
    this.drawn.lying = key;
    picture.hidden = !much;
    if (much) paintLying(picture, floor, !!portrait, much, day);
  }

  /** What Home Assistant remembers of the weather, asked for now and then, and what it is now. */
  private weatherSoFar(now: number) {
    const { card: { hass, home } } = this;
    const { weather } = home;
    if (!weather || !hass) return [];
    const warmth = (attributes: Readonly<Record<string, unknown>> | undefined) => {
      const t = numberOr(attributes?.temperature, NaN);
      return Number.isNaN(t) ? undefined : celsius(t, attributes?.temperature_unit === '°F' ? { temperature: '°F' } : { temperature: '°C' });
    };
    if (typeof hass.callWS === 'function' && now - this.askedAt > 3 * HOUR) {
      this.askedAt = now;
      this.history.load(hass, [weather], REMEMBERED, ({ r, err }) => {
        if (err) return;
        // What the card has seen since then stays. A home may not keep any of it, and then that is all there is.
        const told = (r[weather] ?? []).map(({ at, state, attributes }) => ({ at, condition: state, warmth: warmth(attributes) }));
        const until = told[told.length - 1]?.at ?? 0;
        this.spells = [...told, ...this.spells.filter(({ at }) => at > until)];
        this.draw();
      }, { no_attributes: false, minimal_response: false });
    }
    // What it sees itself since then, it adds
    const state = stateObj(hass, weather), last = this.spells[this.spells.length - 1];
    const changed = Date.parse(state?.last_updated ?? state?.last_changed ?? '');
    const at = Math.max(Number.isNaN(changed) ? now : changed, last?.at ?? 0);
    const spell = state && { at, condition: state.state, warmth: warmth(state.attributes) };
    if (spell && (!last || at > last.at || spell.condition !== last.condition)) this.spells.push(spell);
    trimWeather(this.spells, now);
    return this.spells;
  }
}
