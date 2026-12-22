// The side panel on Home (below the map in portrait): music, weather, the vacuum button, and Goodnight, All off
// and Downstairs. Each card redraws only when its HTML changes. Also what switches a room's or every light.

import { activePlex, plexHtml } from '../../shared/plex.ts';
import { stateOf } from '../../shared/ha.ts';
import { powerDomain } from '../../shared/lights.ts';
import { readPlayer } from '../../shared/music/model.ts';
import { playerHtml, tickPlayers } from '../../shared/music.ts';
import { roomLights } from '../../shared/light-rows.ts';
import { actionsHtml, vacuumCardHtml, weatherCardHtml } from './rail.ts';
import type { HomeMap } from './card.ts';

export class SidePart {
  card: HomeMap;
  progressTimer: ReturnType<typeof setInterval> | null;
  rendered = new WeakMap<HTMLElement, string>();

  constructor(card: HomeMap) {
    this.card = card;
    this.progressTimer = null; // moves the music progress every second
  }

  get plex() {
    const { hass, config: c } = this.card;
    return activePlex(hass, c.movie?.plex, c.movie?.tv ?? c.tv?.[0]);
  }

  tick() {
    const { shadowRoot, hass } = this.card;
    tickPlayers(shadowRoot, hass);
  }

  draw() {
    const card = this.card;
    const sr = card.shadowRoot;
    const rail = sr.getElementById('rail');
    if (!rail) return;
    const h = card.hass;
    const c = card.config;
    const put = (id: string, html: string) => {
      let el = sr.getElementById(id);
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.className = 'card rc';
        rail.appendChild(el);
      }
      if (this.rendered.get(el) !== html) {
        this.rendered.set(el, html);
        el.innerHTML = html;
      }
    };
    const plex = this.plex;
    if (plex) put('rc-mu', plexHtml(h, plex, { idle: readPlayer(h, card.music.player()).idle }));
    else if (c.player) put('rc-mu', playerHtml(h, card.music.player(), { volume: false }));
    else sr.getElementById('rc-mu')?.remove();
    if (c.weather) put('rc-wx', weatherCardHtml(h, c, card.forecast(), card.dailyForecast()));
    if (c.vacuum) put('rc-vac', vacuumCardHtml(h, c, card.vacuumControl.busy));
    const actions = actionsHtml(h, c);
    if (actions) put('rc-act', actions);
    this.tick();
    if (!this.progressTimer)
      this.progressTimer = setInterval(() => {
        if (!card.isConnected) {
          clearInterval(this.progressTimer ?? undefined);
          this.progressTimer = null;
          return;
        }
        this.tick();
      }, 1000);
  }

  /** Every light on the map off. */
  allOff() {
    const card = this.card;
    const ids: string[] = [];
    card.model.fixtures().forEach((x) =>
      x.f.ids.forEach((id) => {
        if (stateOf(card.hass, id) === 'on') ids.push(id);
      }),
    );
    if (ids.length) card.report(card.call(powerDomain(ids), 'turn_off', { entity_id: ids }), 'All lights off');
    else card.toast('Already dark');
  }

  /** The switch in a room's sheet: anything on turns the room off, else every fixture on. */
  toggleRoom(ri: number) {
    const card = this.card;
    const r = card.config.rooms[ri];
    if (!r) return;
    const { ids, anyOn } = this.roomLights(ri);
    if (!ids.length) return;
    card.report(card.call('homeassistant', anyOn ? 'turn_off' : 'turn_on', { entity_id: ids }), `${r.name} lights ${anyOn ? 'off' : 'on'}`);
  }

  roomLights(ri: number) {
    return roomLights(this.card.hass, this.card.config.rooms[ri]);
  }

  /** "All off" in a room's Lights section: every fixture in the room. */
  roomOff(ri: number) {
    const card = this.card;
    const r = card.config.rooms[ri];
    if (!r) return;
    const ids: string[] = [];
    (r.fixtures || []).forEach((f) => {
      if (!card.model.fixtureState(f).na) card.model.lightTarget(f).forEach((i) => ids.push(i));
    });
    if (!ids.length) return;
    card.report(card.call('homeassistant', 'turn_off', { entity_id: ids }), `${r.name} lights off`);
  }
}
