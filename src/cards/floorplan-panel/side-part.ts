// The side panel on Home (below the map in portrait): music, weather, the vacuum and the home's buttons. Each card redraws
// only when its HTML changes. Also what switches a room's lamps.

import { roomLights } from '../../devices/light/lamps.ts';
import { switchLights } from '../../devices/light/lights.ts';
import { filmOn, filmSetup } from '../../devices/player/film.ts';
import { filmHtml } from '../../features/films/player.ts';
import { playerHtml, readPlayer, tickPlayers } from '../../features/music/music.ts';
import { mainPlayer } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import type { HomeMap } from './card.ts';
import { actionsHtml, vacuumsHtml, weatherCardHtml } from './rail.ts';

export class SidePart {
  card: HomeMap;
  progressTimer: ReturnType<typeof setInterval> | null;
  rendered = new WeakMap<HTMLElement, string>();

  constructor(card: HomeMap) {
    this.card = card;
    this.progressTimer = null; // moves the music progress every second
  }

  /** The player of the film that is on, or undefined. */
  get film() {
    return filmOn(this.card.hass, filmSetup(this.card.home));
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
    const { hass: h, home } = card;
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
    const { film } = this;
    const player = card.music.player();
    if (film) put('rc-mu', filmHtml(h, filmSetup(home), film, { idle: readPlayer(h, player).idle }));
    else if (mainPlayer(home)) put('rc-mu', playerHtml(h, home, player, { volume: false }));
    else sr.getElementById('rc-mu')?.remove();
    if (home.weather) put('rc-wx', weatherCardHtml(h, home, card.forecast(), card.dailyForecast()));
    const vacuums = vacuumsHtml(h, home, (vacuum) => card.vacuumControl.busy(vacuum));
    if (vacuums) put('rc-vac', vacuums);
    const actions = actionsHtml(h, home, card.confirm.armed);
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

  roomLights(ri: number) {
    return roomLights(this.card.hass, this.card.floor.rooms[ri]?.lamps);
  }

  /** The switch in a room's sheet: anything on turns the room off, else every lamp on. */
  toggleRoom(room: MapRoom) {
    const { ids, anyOn } = roomLights(this.card.hass, room.lamps);
    if (ids.length) this.switchRoom(room, ids, !anyOn);
  }

  /** Every lamp in the room off. */
  roomOff(ri: number) {
    const { card } = this;
    const room = card.floor.rooms[ri];
    const ids = (room?.lamps ?? []).filter((lamp) => !card.model.lampState(lamp).na).flatMap((lamp) => card.model.lampTarget(lamp));
    if (room && ids.length) this.switchRoom(room, ids, false);
  }

  private switchRoom(room: MapRoom, ids: string[], on: boolean) {
    const { card } = this;
    void card.report(card.call(...switchLights(on ? 'turn_on' : 'turn_off', ids)), `${room.name} lights ${on ? 'on' : 'off'}`);
  }
}
