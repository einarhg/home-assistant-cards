// The top bar: the clock and date, the summary line, a second line that rotates through a few facts,
// and the chips (alert, downstairs door, lock).

import { areaName, isMissing, lockAction, stateOf, stateText } from '../../shared/ha.ts';
import { esc } from '../../shared/text.ts';
import type { Alert } from './summary.ts';
import { DOWNSTAIRS } from './config.ts';
import { alerts, houseHour, summaryLine } from './summary.ts';
import type { HomeMap } from './card.ts';

export class HeaderPart {
  card: HomeMap;
  lockCommand: ReturnType<typeof lockAction> = null;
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
    const path = this.card.config.health_path;
    if (path && customElements.get('home-health-card')) {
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
    if (this.drawWarnings(dialog, alerts(this.card.hass, this.card.config))) dialog.showModal();
    else dialog.remove();
  }

  private drawWarnings(dialog: HTMLDialogElement, items: Alert[]) {
    if (!items.length && !dialog.querySelector('home-health-card')) {
      dialog.close();
      return false;
    }
    const list = dialog.querySelector('.warning-list');
    if (!list) return false;
    const title = dialog.querySelector('#warning-title');
    if (title) title.textContent = items.length ? 'Warnings' : 'System status';
    const html = items.map(({ sev, t, room, wash, more }) => {
      const target = room != null ? `data-warningroom="${room}"` : wash ? 'data-warningwash=""' : `data-more="${esc(more)}"`;
      const icon = sev === 3 ? 'alert-octagon' : wash ? 'basket-unfill' : 'alert-outline';
      return `<button class="li ${sev === 3 ? 'bad' : 'warn'}" ${target}><ha-icon icon="mdi:${icon}"></ha-icon><span>${esc(t)}</span><ha-icon icon="mdi:chevron-right"></ha-icon></button>`;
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
    const tz = this.card.config.time_zone;
    const now = new Date();
    try {
      el.textContent = now.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });
      const date = sr.getElementById('date');
      if (date) date.textContent = now.toLocaleDateString('en-GB', { weekday: 'long', month: 'long', day: 'numeric', timeZone: tz });
    } catch (e) {
      el.textContent = now.toTimeString().slice(0, 5);
    }
  }

  /** The lock chip: green icon when locked, orange chip when not. */
  drawLock() {
    const card = this.card;
    const lock = stateOf(card.hass, card.config.lock);
    const lockIcon = card.shadowRoot.getElementById('c-lk-i');
    if (!lockIcon) return;
    this.lockCommand = lockAction(lock);
    lockIcon.setAttribute('icon', lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant');
    lockIcon.style.setProperty('--cc', lock === 'locked' ? '#7dffb0' : '#ffb347');
    card.setText('c-lk-a', lock === 'locked' ? 'Unlock' : lock === 'unlocked' ? 'Lock' : isMissing(lock) ? 'Lock offline' : stateText(lock));
    const lockChip = lockIcon.closest('.chip');
    if (lockChip) lockChip.classList.toggle('warn', lock !== 'locked' && !isMissing(lock));
  }

  /** The summary line, the rotating second line, the downstairs and alert chips. */
  draw() {
    const card = this.card;
    const h = card.hass;
    const c = card.config;
    const sr = card.shadowRoot;
    const al = alerts(h, c);
    const dialog = sr.querySelector<HTMLDialogElement>('dialog.warnings[open]');
    if (dialog) this.drawWarnings(dialog, al);
    const fixtures = card.model.fixtures().filter(x => !x.f.hide_na || !card.model.fixtureState(x.f).na).map(x => card.model.fixtureState(x.f));
    const lights = fixtures.filter(x => x.on).length;
    const offline = fixtures.filter(x => x.na).length;
    const bad = new Set(al.filter((x) => x.room != null).map((x) => x.room));
    const temps: number[] = [];
    c.rooms.forEach((r, ri) => {
      if (r.outdoor || bad.has(ri)) return;
      const t = card.model.roomTemp(r).t;
      if (t != null) temps.push(t);
    });
    const player = card.music.player();
    let music = '';
    if (player && stateOf(h, player) === 'playing') {
      const area = areaName(h, player);
      music = area ? `Music in the ${area.toLowerCase()}` : 'Music playing';
    }
    const line = summaryLine(h, c, { hour: houseHour(c.time_zone), alerts: al, lights, forecast: card.forecast(), vacuumPoint: card.robot.point });
    const indoor = temps.length ? `${(temps.reduce((p, q) => p + q, 0) / temps.length).toFixed(1)}°` : '';
    const avg = indoor && indoor + ' inside';
    const facts = [[avg, line.outside ? `${line.outside} outside` : ''].filter(Boolean).join(' · '), lights ? `${lights} light${lights === 1 ? '' : 's'} on` : offline ? offline + ' offline' : 'All lights off', music].filter(Boolean);
    card.setText('sum1', line.text);
    if (c.heating) card.setText('indoor', indoor || 'Climate');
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
    const dnb = sr.getElementById('dnb');
    if (dnb) {
      const run = stateOf(h, c.downstairs || DOWNSTAIRS) === 'on';
      dnb.classList.toggle('run', run);
      card.setText('dn-t', run ? 'Opening…' : c.labels.downstairs);
    }
    const chip = sr.getElementById('alc');
    if (chip) {
      chip.style.display = al.length || c.health_path ? '' : 'none';
      if (c.health_path) {
        chip.classList.toggle('warn', !!al.length);
        chip.setAttribute('aria-label', 'Warnings and Home health');
        chip.querySelector('ha-icon')?.setAttribute('icon', al.length ? 'mdi:alert-outline' : 'mdi:heart-pulse');
      }
      chip.classList.toggle('bad', !!al.length && al[0]!.sev >= 3);
      card.setText('al-a', al.length ? al[0]!.t + (al.length > 1 ? ` +${al.length - 1}` : '') : c.health_path ? 'Home health' : '');
    }
  }
}
