// The top bar: the clock and date, the summary line, a second line that rotates through a few facts,
// and the warnings button. The tabs are tabs-part.ts.

import { areaName, stateOf } from '../../core/ha.ts';
import { readHeater } from '../../devices/heater.ts';
import { HealthWatch } from '../../features/health/watch.ts';
import { numberText, say, sayCount } from '../../core/say.ts';
import { clock, hourNow } from '../../core/time.ts';
import { summaryLine } from '../../features/warnings/summary.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import type { Warning } from '../../features/warnings/warnings.ts';
import { lampsOf } from '../../devices/light/room-lights.ts';
import { devicesOf } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { closeButton } from '../../ui/close.ts';
import { attributes, draw, html, keyed, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

/** A warning, and where a tap on it leads. */
function warningHtml({ level, text, about, icon, room, appliance, entity, settings }: Warning) {
  const tap = settings ? { 'data-settings': '' } : room ? { 'data-warningroom': room } : appliance ? { 'data-wash': appliance } : { 'data-more': entity ?? '' };
  const words = html`<span>${text}${about && html`<small>${about}</small>`}</span>`;
  return html`<button class="li ${level === 3 ? 'bad' : 'warn'}" ${attributes(tap)}>${
    haIcon(icon ?? (appliance ? 'mdi:basket-unfill' : 'mdi:alert-outline'))}${words}${haIcon('mdi:chevron-right')}</button>`;
}

export class HeaderPart {
  card: HomeMap;
  timer: ReturnType<typeof setInterval> | null;

  constructor(card: HomeMap) {
    this.card = card;
    this.timer = null; // turns the second line every 8 s
  }

  /** Counts what needs attention in Home health, for the number on the heart. */
  health = new HealthWatch(() => this.draw());
  /** Home health in the list of warnings. */
  private status: HTMLElementTagNameMap['home-health-card'] | undefined;

  openWarnings() {
    const { hass, home, shadowRoot: root } = this.card;
    if (root.querySelector('dialog.warnings')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'warnings';
    dialog.setAttribute('aria-labelledby', 'warning-title');
    dialog.addEventListener('click', (ev) => {
      if (ev.target === dialog || (ev.target instanceof Element && ev.target.closest('button'))) dialog.close();
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    const path = home.pages.health;
    this.status = undefined;
    if (path) {
      this.status = document.createElement('home-health-card');
      this.status.setAttribute('embedded', '');
      this.status.setConfig({ path });
      this.status.hass = hass;
      dialog.style.width = 'min(94vw, 490px)';
    }
    root.append(dialog);
    if (this.drawWarnings(dialog, warnings(hass, home))) dialog.showModal();
    else dialog.remove();
  }

  /** Says whether there is anything to show. */
  private drawWarnings(dialog: HTMLDialogElement, items: Warning[]) {
    const { status } = this;
    if (!items.length && !status) {
      dialog.close();
      return false;
    }
    if (status) status.belowWarnings = items.length > 0;
    draw(html`<header><span id="warning-title">${items.length ? `${say('Warnings')} · ${items.length}` : say('System status')}</span>${closeButton()}</header>
      <div class="warning-list">${items.map(warningHtml)}</div>${status}`, dialog);
    return true;
  }

  /** Goes with every update: Home health looks at more than the map does. */
  setHass(hass: MapHass | undefined) {
    if (this.status?.isConnected) this.status.hass = hass;
  }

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
      lights ? sayCount(lights, '{n} light on|{n} lights on') : offline ? say('{n} offline', { n: offline }) : say('All lights off'),
      player && stateOf(hass, player) === 'playing' ? (area ? say('Music in the {room:lower}', { room: area }) : say('Music playing')) : '',
      ...devicesOf(home, 'heater').filter((heater) => readHeater(hass, heater).heating).map(({ name }) => say('{name} is heating', { name })),
    ].filter(Boolean);
  }

  /** The clock, the summary line, the rotating second line and the warnings button. */
  draw() {
    const { card, card: { hass, home } } = this;
    const { time, date } = clock(home);
    card.fill('clock', html`<div class="h1" id="time">${time}</div><div class="h2" id="date">${date}</div>`);
    const al = warnings(hass, home);
    const dialog = card.shadowRoot.querySelector<HTMLDialogElement>('dialog.warnings[open]');
    if (dialog) this.drawWarnings(dialog, al);
    const lamps = lampsOf(hass, home).map((lamp) => ({ lamp, state: card.model.lampState(lamp) })).filter(({ lamp, state }) => !lamp.hideOffline || !state.na);
    const lights = lamps.filter(({ state }) => state.on).length;
    const line = summaryLine(hass, home, {
      hour: hourNow(home), warnings: al, lights, forecast: card.forecast(), roomOf: (vacuum) => card.roomOf(vacuum)?.name ?? card.robotRoom(vacuum),
    });
    const facts = this.facts(line.outside, lights, lamps.filter(({ state }) => state.na).length, al);
    // The second line goes through the facts, one every 8 s. Each fades in, so it is an element of its own.
    const fact = facts[Math.floor(Date.now() / 8000) % facts.length] ?? '';
    // A warning is worth two lines, and leads to all there is to know about it. On a small screen it takes the place of the second line.
    const headline = al.length ? html`<button class="s1" id="sum1" data-alert aria-haspopup="dialog"><span>${line.text}</span></button>`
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
    card.fill('chips', this.chipHtml(al));
  }

  /** The button for warnings. A home with a page for Home health has it always: a heart, with what needs attention there. */
  private chipHtml(al: Warning[]) {
    const { card: { hass, home, isConnected }, health } = this;
    const { health: page } = home.pages;
    if (page && isConnected) health.connect(hass, home);
    if (!page && !al.length) return nothing;
    const count = al.length || health.count(home);
    const label = !page ? say('Warnings') : al.length ? say('Warnings and Home health')
      : count ? say('Home health: {n} need attention', { n: count }) : say('Home health');
    const look = `${al.length ? ' warn' : ''}${al.some(({ level }) => level >= 3) ? ' bad' : ''}`;
    return html`<button class="chip al${look}" id="alc" aria-haspopup="dialog" aria-label=${label} data-alert>${
      haIcon(al.length ? 'mdi:alert-outline' : 'mdi:heart-pulse')}<b id="al-n">${count || ''}</b></button>`;
  }
}
