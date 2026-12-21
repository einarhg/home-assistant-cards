// The side panel (below the map in portrait): music, weather, the vacuum button and the Lights card, and
// the taps there and in the top bar (downstairs door, alert chip, lock chip). Each card in it redraws only
// when its HTML changes.

import { activePlex, plexHtml, tickPlex } from '../../shared/plex.ts';
import { bindHold } from '../../shared/hold.ts';
import { stateOf } from '../../shared/ha.ts';
import { dragBrightness } from '../../shared/level-bar.ts';
import { brightnessTargets, powerDomain } from '../../shared/lights.ts';
import { playerHtml, tickPlayers } from '../../shared/music.ts';
import { lightsCardHtml, vacuumCardHtml, weatherCardHtml } from './rail.ts';
import type { HomeMap } from './card.ts';

export class SidePart {
  card: HomeMap;
  progressTimer: ReturnType<typeof setInterval> | null;
  rowDragging: boolean;
  rowLevel: { ri: number; p: number } | null;
  rowLevelTimer: ReturnType<typeof setTimeout> | null;
  rendered = new WeakMap<HTMLElement, string>();

  constructor(card: HomeMap) {
    this.card = card;
    this.progressTimer = null; // moves the music progress every second
    this.rowDragging = false; // a room row is being dragged: don't redraw the Lights card
    this.rowLevel = null; // { ri, p }: a level just set by dragging, shown until HA catches up
    this.rowLevelTimer = null;
  }

  get plex() {
    const { hass, config: c } = this.card;
    return activePlex(hass, c.movie?.plex, c.movie?.tv ?? c.tv?.[0]);
  }

  tick() {
    const { shadowRoot, hass } = this.card;
    tickPlayers(shadowRoot, hass);
    const panel = shadowRoot.getElementById('rc-mu');
    if (panel && this.plex) tickPlex(panel, hass, this.plex);
  }

  draw() {
    const card = this.card;
    const sr = card.shadowRoot;
    const rail = sr.getElementById('rail');
    if (!rail) return;
    const h = card.hass;
    const c = card.config;
    const put = (id: string, html: string, grow = false) => {
      let el = sr.getElementById(id);
      if (!el) {
        el = document.createElement('div');
        el.id = id;
        el.className = grow ? 'card rc grow' : 'card rc';
        rail.appendChild(el);
      }
      if (this.rendered.get(el) !== html) {
        this.rendered.set(el, html);
        el.innerHTML = html;
      }
    };
    const plex = this.plex;
    if (plex) put('rc-mu', `<div class="pl"><div class="pl-in">${plexHtml(h, plex, 'data-plex')}</div></div>`);
    else if (c.player) put('rc-mu', playerHtml(h, card.music.player(), { volume: false }));
    else sr.getElementById('rc-mu')?.remove();
    if (c.weather) put('rc-wx', weatherCardHtml(h, c, card.forecast(), card.dailyForecast()));
    if (c.vacuum) put('rc-vac', vacuumCardHtml(h, c, card.vacuumControl.busy));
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
    if (!this.rowDragging) put('rc-li', lightsCardHtml(c.rooms, (f) => card.model.fixtureState(f), this.rowLevel), true);
  }

  /** Hold a room row to open the room, drag it sideways to dim it. The click handler skips the click after either. */
  wireLights() {
    const card = this.card;
    const sr = card.shadowRoot;
    bindHold(sr, '[data-rl]', (row) => card.showRoom(Number(row.dataset.rl)), {
      ignore: '[data-rfx]',
      drag: (row, ev) => {
        const ri = Number(row.dataset.rl);
        const ids = this.roomLights(ri).ids;
        if (!brightnessTargets(card.hass, ids).length) return;
        this.rowDragging = true;
        dragBrightness(row, ev, card, ids, {
          finish: (p) => {
            this.rowDragging = false;
            if (p != null) this.showLevel(ri, p);
            else {
              const lights = sr.getElementById('rc-li');
              if (lights) this.rendered.delete(lights);
              card.refresh();
            }
          },
        });
      },
    });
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

  /** Room switch in the Lights card: anything on turns the room off, else every fixture on. */
  toggleRoom(ri: number) {
    const card = this.card;
    const r = card.config.rooms[ri];
    if (!r) return;
    const { ids, anyOn } = this.roomLights(ri);
    if (!ids.length) return;
    card.report(card.call('homeassistant', anyOn ? 'turn_off' : 'turn_on', { entity_id: ids }), `${r.name} lights ${anyOn ? 'off' : 'on'}`);
  }

  roomLights(ri: number) {
    const card = this.card;
    const fx = (card.config.rooms[ri]?.fixtures || []).filter((f) => !card.model.fixtureState(f).na);
    const on = fx.filter((f) => card.model.fixtureState(f).on);
    return { anyOn: on.length > 0, ids: (on.length ? on : fx).flatMap((f) => card.model.lightTarget(f)) };
  }

  showLevel(ri: number, p: number) {
    const card = this.card;
    this.rowLevel = { ri, p };
    clearTimeout(this.rowLevelTimer ?? undefined);
    this.rowLevelTimer = setTimeout(() => {
      this.rowLevel = null;
      card.refresh();
    }, 2500);
    card.refresh();
  }

  toggleFixture(ri: number, fi: number) {
    const card = this.card;
    const r = card.config.rooms[ri];
    const f = r && (r.fixtures || [])[fi];
    if (!f) return;
    const q = card.model.fixtureState(f);
    if (q.na) return;
    card.report(card.call('homeassistant', q.on ? 'turn_off' : 'turn_on', { entity_id: card.model.lightTarget(f) }), `${f.name} ${q.on ? 'off' : 'on'}`);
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
