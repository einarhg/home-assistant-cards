// The top bar: the clock and date, the summary line, a second line that rotates through a few facts,
// and the warnings button. The tabs are tabs-part.ts.

import { areaName, stateOf } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { hourNow } from '../../core/time.ts';
import '../../features/health/health-card.ts';
import { summaryLine } from '../../features/warnings/summary.ts';
import { warnings } from '../../features/warnings/warnings.ts';
import type { Warning } from '../../features/warnings/warnings.ts';
import { roomReadings } from '../../home/rooms.ts';
import type { HomeMap } from './card.ts';

export class HeaderPart {
  card: HomeMap;
  timer: ReturnType<typeof setInterval> | null;

  constructor(card: HomeMap) {
    this.card = card;
    this.timer = null; // turns the second line every 8 s
  }

  private warningMarkup = new WeakMap<Element, string>();

  openWarnings() {
    const root = this.card.shadowRoot;
    if (root.querySelector('dialog.warnings')) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'warnings';
    dialog.setAttribute('aria-labelledby', 'warning-title');
    dialog.innerHTML = '<header><span id="warning-title">Warnings</span><button class="x" aria-label="Close warnings"><ha-icon icon="mdi:close"></ha-icon></button></header><div class="warning-list"></div>';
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
    if (title) title.textContent = items.length ? 'Warnings' : 'System status';
    const html = items.map(({ level, text, room, appliance, entity }) => {
      const target = room ? `data-warningroom="${esc(room)}"` : appliance ? `data-wash="${esc(appliance)}"` : `data-more="${esc(entity)}"`;
      const icon = level === 3 ? 'alert-octagon' : appliance ? 'basket-unfill' : 'alert-outline';
      return `<button class="li ${level === 3 ? 'bad' : 'warn'}" ${target}><ha-icon icon="mdi:${icon}"></ha-icon><span>${esc(text)}</span><ha-icon icon="mdi:chevron-right"></ha-icon></button>`;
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
    const tz = this.card.home.timeZone;
    const now = new Date();
    try {
      el.textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
      const date = sr.getElementById('date');
      if (date) date.textContent = now.toLocaleDateString('en-GB', { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz });
    } catch (e) {
      el.textContent = now.toTimeString().slice(0, 5);
    }
  }

  /** The summary line, the rotating second line and the warnings button. */
  draw() {
    const card = this.card;
    const { hass: h, home } = card;
    const sr = card.shadowRoot;
    const al = warnings(h, home);
    const dialog = sr.querySelector<HTMLDialogElement>('dialog.warnings[open]');
    if (dialog) this.drawWarnings(dialog, al);
    const lamps = home.floors.flatMap((floor) => floor.rooms.flatMap((room) => room.lamps))
      .map((lamp) => ({ lamp, state: card.model.lampState(lamp) })).filter(({ lamp, state }) => !lamp.hideOffline || !state.na);
    const lights = lamps.filter(({ state }) => state.on).length;
    const offline = lamps.filter(({ state }) => state.na).length;
    const bad = new Set(al.map(({ room }) => room));
    const temps = home.rooms.filter((room) => !room.outdoor && !bad.has(room.id)).map((room) => roomReadings(h, room).temp).filter((t) => t != null);
    const player = card.music.player();
    let music = '';
    if (player && stateOf(h, player) === 'playing') {
      const area = areaName(h, player);
      music = area ? `Music in the ${area.toLowerCase()}` : 'Music playing';
    }
    const line = summaryLine(h, home, {
      hour: hourNow(home.timeZone), warnings: al, lights, forecast: card.forecast(), roomOf: (vacuum) => card.roomOf(vacuum)?.name ?? card.robotRoom(vacuum),
    });
    const indoor = temps.length ? `${(temps.reduce((p, q) => p + q, 0) / temps.length).toFixed(1)}°` : '';
    const avg = indoor && indoor + ' inside';
    const facts = [[avg, line.outside ? `${line.outside} outside` : ''].filter(Boolean).join(' · '), lights ? `${lights} light${lights === 1 ? '' : 's'} on` : offline ? offline + ' offline' : 'All lights off', music].filter(Boolean);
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
    const chip = sr.getElementById('alc');
    if (chip) {
      chip.style.display = al.length || home.pages.health ? '' : 'none';
      if (home.pages.health) {
        chip.classList.toggle('warn', !!al.length);
        chip.setAttribute('aria-label', 'Warnings and Home health');
        chip.querySelector('ha-icon')?.setAttribute('icon', al.length ? 'mdi:alert-outline' : 'mdi:heart-pulse');
      }
      chip.classList.toggle('bad', !!al.length && al[0]!.level >= 3);
      card.setText('al-n', al.length ? String(al.length) : '');
    }
  }
}
