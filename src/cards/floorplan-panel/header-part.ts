// The top bar: the clock and date, the summary line, a second line that rotates through a few facts,
// and the button for the window with warnings, Home health and the settings (status-part.ts). The tabs are tabs-part.ts.

import { areaName, stateOf } from '../../core/ha.ts';
import { readHeater } from '../../devices/heater/heater.ts';
import { HealthWatch } from '../../features/health/watch.ts';
import { numberText, say, sayCount } from '../../core/say.ts';
import { clock, hourNow } from '../../core/time.ts';
import { summaryLine } from '../../features/warnings/summary.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import type { Warning } from '../../features/warnings/warnings.ts';
import { lampsOf } from '../../devices/light/room-lights.ts';
import { devicesOf } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { html, keyed } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';

export class HeaderPart {
  card: HomeMap;
  timer: ReturnType<typeof setInterval> | null;

  constructor(card: HomeMap) {
    this.card = card;
    this.timer = null; // turns the second line every 8 s
  }

  /** Counts what needs attention in Home health, for the number on the heart. */
  health = new HealthWatch(() => this.draw());

  /** What the second line says in turn: guest mode while it is on, how warm it is inside and outside, the lamps, the music, and what heats for hours. */
  private facts(outside: string, lights: number, offline: number, alerts: Warning[]) {
    const { hass, home, music } = this.card;
    // A room with a warning may have a sensor that is stuck.
    const bad = new Set(alerts.map(({ room }) => room));
    const temps = home.rooms.filter((room) => !room.outdoor && !bad.has(room.id)).map((room) => roomReadings(hass, room).temp).filter((t) => t != null);
    const average = temps.length ? numberText((temps.reduce((a, b) => a + b, 0) / temps.length).toFixed(1)) : '';
    const player = music.player();
    const area = player && areaName(hass, player);
    return [
      stateOf(hass, home.guestMode) === 'on' ? say('Guest mode on') : '',
      [average && say('{temp}° inside', { temp: average }), outside && say('{temp} outside', { temp: outside })].filter(Boolean).join(' · '),
      lights ? sayCount(lights, '{n} light on|{n} lights on')
        : offline ? sayCount(offline, '{n} light unavailable|{n} lights unavailable') : say('All lights off'),
      player && stateOf(hass, player) === 'playing' ? (area ? say('Music in the {room:lower}', { room: area }) : say('Music playing')) : '',
      ...devicesOf(home, 'heater').filter((heater) => readHeater(hass, heater).heating)
        .map(({ name, manual_reset }) => say(manual_reset ? '{name} is likely heating' : '{name} is heating', { name })),
    ].filter(Boolean);
  }

  /** Use the rotating line for a short introduction, leaving the controls and command feedback clear. */
  private hints = new Set<string>();
  private tip: { text: string; until: number; visible: () => boolean } | undefined;
  hint(text: string) {
    const { card } = this;
    if (this.hints.has(text) || warnings(card.hass, card.home).length) return;
    const { tab } = card.tabs, { shown } = card.overlay;
    this.hints.add(text);
    this.tip = { text, until: Date.now() + 5000, visible: () => tab === card.tabs.tab && shown === card.overlay.shown };
    this.draw();
  }

  /** The clock, the summary line, the rotating second line and the warnings button. */
  draw() {
    const { card, card: { hass, home } } = this;
    const { time, date } = clock(home);
    card.fill('clock', html`<div class="h1" id="time">${time}</div><div class="h2" id="date">${date}</div>`);
    const al = warnings(hass, home);
    card.status.draw();
    const lamps = lampsOf(hass, home).map((lamp) => ({ lamp, state: card.model.lampState(lamp) })).filter(({ lamp, state }) => !lamp.hideOffline || !state.na);
    const lights = lamps.filter(({ state }) => state.on).length;
    if (card.isConnected) this.health.connect(hass, home);
    const maintenance = this.health.count(home);
    const line = summaryLine(hass, home, {
      maintenance, hour: hourNow(home), warnings: al, lights, forecast: card.forecast(),
      roomOf: (vacuum) => card.roomOf(vacuum)?.name ?? card.robotRoom(vacuum),
    });
    const facts = this.facts(line.outside, lights, lamps.filter(({ state }) => state.na).length, al);
    // The second line goes through the facts, one every 8 s. Each fades in, so it is an element of its own.
    if (this.tip && (al.length || !this.tip.visible() || Date.now() >= this.tip.until)) this.tip = undefined;
    const fact = this.tip?.text ?? facts[Math.floor(Date.now() / 8000) % facts.length] ?? '';
    // A warning is worth two lines, and leads to all there is to know about it. On a small screen it takes the place of the second line,
    // and the clock gives it room. How many more there are is on the button beside it.
    const headline = al.length ? html`<button class="s1" id="sum1" data-alert aria-haspopup="dialog">${line.short === line.text
      ? html`<span>${line.text}</span>` : html`<span class="whole">${line.text}</span><span class="short">${line.short}</span>`}</button>`
      : html`<div class="s1" id="sum1">${line.text}</div>`;
    card.fill('sum', html`${headline}${keyed(fact, html`<div class="s2" id="sum2">${fact}</div>`)}`);
    if (!this.timer)
      this.timer = setInterval(() => {
        if (!card.isConnected) {
          clearInterval(this.timer ?? undefined);
          this.timer = null;
          return;
        }
        this.draw();
      }, 8000);
    card.fill('chips', this.chipHtml(al, maintenance));
  }

  /** The button for the window: a heart, with how many things need attention, or how many warnings there are. */
  private chipHtml(al: Warning[], maintenance: number) {
    const admin = this.card.hass?.user?.is_admin;
    const count = al.length || maintenance;
    const urgent = al.filter(({ level }) => level >= 3).length;
    const status = al.length ? [say('Warnings and Home health'), sayCount(count, '{n} warning|{n} warnings'),
      urgent && urgent < count && say('{n} of them danger', { n: urgent })].filter(Boolean).join(' · ')
      : count ? say('Home health: {n} need attention', { n: count }) : say('Home health');
    const label = admin ? [status, say('Settings')].join(' · ') : status;
    const look = `${count ? '' : ' round'}${urgent ? ' bad' : al.length ? ' warn' : ''}`;
    return html`<button class="btn${look}" id="alc" title=${label} aria-haspopup="dialog" aria-label=${label} data-alert>${
      haIcon(al.length ? 'mdi:alert-outline' : 'mdi:heart-pulse')}<b id="al-n">${count || ''}</b>${
      admin ? html`<span class="gear">${haIcon('mdi:cog-outline')}</span>` : ''}</button>`;
  }
}
