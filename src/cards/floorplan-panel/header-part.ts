// The top bar: the clock and date, the summary line, a second line that rotates through a few facts,
// and the warnings button. The tabs are tabs-part.ts.

import { areaName, stateOf } from '../../core/ha.ts';
import { readHeater } from '../../devices/heater.ts';
import { HealthWatch } from '../../features/health/watch.ts';
import { numberText, say, sayCount } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import { clock, hourNow } from '../../core/time.ts';
import { summaryLine } from '../../features/warnings/summary.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import type { Warning } from '../../features/warnings/warnings.ts';
import { devicesOf, lampsOf } from '../../home/home.ts';
import { roomReadings } from '../../home/rooms.ts';
import { closeButton } from '../../ui/close.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';

export class HeaderPart {
  card: HomeMap;
  timer: ReturnType<typeof setInterval> | null;

  constructor(card: HomeMap) {
    this.card = card;
    this.timer = null; // turns the second line every 8 s
  }

  private warningMarkup = new WeakMap<Element, string>();
  /** Counts what needs attention in Home health, for the number on the heart. */
  health = new HealthWatch(() => this.draw());

  openWarnings() {
    const root = this.card.shadowRoot;
    if (root.querySelector('dialog.warnings')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'warnings';
    dialog.setAttribute('aria-labelledby', 'warning-title');
    dialog.innerHTML = [
      `<header><span id="warning-title">${say('Warnings')}</span>${closeButton()}</header>`,
      '<div class="warning-list"></div>',
    ].join('');
    const path = this.card.home.pages.health;
    if (path) {
      const health = document.createElement('home-health-card');
      health.setAttribute('embedded', '');
      health.setConfig({path});
      health.hass = this.card.hass;
      dialog.style.width = 'min(94vw, 490px)';
      dialog.append(health);
    }
    dialog.addEventListener('click', (ev) => {
      if (ev.target === dialog || (ev.target instanceof Element && ev.target.closest('button'))) dialog.close();
    });
    dialog.addEventListener('close', () => dialog.remove(), { once: true });
    root.append(dialog);
    if (this.drawWarnings(dialog, warnings(this.card.hass, this.card.home))) dialog.showModal();
    else dialog.remove();
  }

  private drawWarnings(dialog: HTMLDialogElement, items: Warning[]) {
    if (!items.length && !dialog.querySelector('home-health-card')) {
      dialog.close();
      return false;
    }
    const list = dialog.querySelector('.warning-list');
    if (!list) return false;
    const title = dialog.querySelector('#warning-title');
    if (title) title.textContent = say(items.length ? 'Warnings' : 'System status');
    const html = items.map(({ level, text, icon: own, room, appliance, entity, settings }) => {
      const target = settings ? 'data-settings'
        : room ? `data-warningroom="${esc(room)}"` : appliance ? `data-wash="${esc(appliance)}"` : `data-more="${esc(entity)}"`;
      const icon = haIcon(own ?? (appliance ? 'mdi:basket-unfill' : 'mdi:alert-outline'));
      return `<button class="li ${level === 3 ? 'bad' : 'warn'}" ${target}>${icon}<span>${esc(text)}</span>${haIcon('mdi:chevron-right')}</button>`;
    }).join('');
    if (this.warningMarkup.get(list) !== html) {
      list.innerHTML = html;
      this.warningMarkup.set(list, html);
    }
    return true;
  }

  drawClock() {
    const sr = this.card.shadowRoot;
    const el = sr.getElementById('time');
    if (!el) return;
    const { time, date } = clock(this.card.home);
    el.textContent = time;
    const day = sr.getElementById('date');
    if (day) day.textContent = date;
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

  /** The summary line, the rotating second line and the warnings button. */
  draw() {
    const card = this.card;
    const { hass: h, home } = card;
    const sr = card.shadowRoot;
    const al = warnings(h, home);
    const dialog = sr.querySelector<HTMLDialogElement>('dialog.warnings[open]');
    if (dialog) this.drawWarnings(dialog, al);
    const lamps = lampsOf(home).map((lamp) => ({ lamp, state: card.model.lampState(lamp) })).filter(({ lamp, state }) => !lamp.hideOffline || !state.na);
    const lights = lamps.filter(({ state }) => state.on).length;
    const line = summaryLine(h, home, {
      hour: hourNow(home), warnings: al, lights, forecast: card.forecast(), roomOf: (vacuum) => card.roomOf(vacuum)?.name ?? card.robotRoom(vacuum),
    });
    const facts = this.facts(line.outside, lights, lamps.filter(({ state }) => state.na).length, al);
    card.setText('sum1', line.text);
    // the second line rotates through the facts every 8 s
    const s2 = sr.getElementById('sum2');
    const fact = facts.length ? facts[Math.floor(Date.now() / 8000) % facts.length] ?? '' : '';
    if (s2 && s2.textContent !== fact) {
      s2.textContent = fact;
      s2.style.animation = 'none';
      void s2.offsetWidth;
      s2.style.animation = 'sfade .7s ease';
    }
    if (!this.timer)
      this.timer = setInterval(() => {
        if (!card.isConnected) {
          clearInterval(this.timer ?? undefined);
          this.timer = null;
          return;
        }
        this.draw();
      }, 8000);
    this.drawChip(al);
  }

  /** The button for warnings. A home with a page for Home health has it always: a heart, with what needs attention there. */
  private drawChip(al: Warning[]) {
    const { card, health } = this;
    const { hass, home } = card;
    const chip = card.shadowRoot.getElementById('alc');
    if (!chip) return;
    const { health: page } = home.pages;
    if (page && card.isConnected) health.connect(hass, home);
    const count = al.length || (page ? health.count(home) : 0);
    chip.style.display = al.length || page ? '' : 'none';
    if (page) {
      chip.classList.toggle('warn', !!al.length);
      chip.setAttribute('aria-label', al.length ? say('Warnings and Home health')
        : count ? say('Home health: {n} need attention', { n: count }) : say('Home health'));
      chip.querySelector('ha-icon')?.setAttribute('icon', al.length ? 'mdi:alert-outline' : 'mdi:heart-pulse');
    }
    chip.classList.toggle('bad', !!al.length && al[0]!.level >= 3);
    card.setText('al-n', count ? String(count) : '');
  }
}
