// The top bar: the clock and date, the summary line, a second line that rotates through a few facts,
// and the chips (alert, downstairs door, lock).

import { areaName, isMissing, stateOf, stateText } from '../../shared/ha.ts';
import { DOWNSTAIRS } from './config.ts';
import { alerts, houseHour, summaryLine } from './summary.ts';
import type { HomeMap } from './card.ts';

export class HeaderPart {
  declare card: HomeMap;
  declare timer: ReturnType<typeof setInterval> | null;

  constructor(card: HomeMap) {
    this.card = card;
    this.timer = null; // turns the second line every 8 s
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
    lockIcon.setAttribute('icon', lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant');
    lockIcon.style.setProperty('--cc', lock === 'locked' ? '#7dffb0' : '#ffb347');
    card.setText('c-lk-a', lock === 'locked' ? 'Locked' : isMissing(lock) ? 'Lock offline' : stateText(lock));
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
    const lights = card.model.fixtures().filter((x) => card.model.fixtureState(x.f).on).length;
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
    const avg = temps.length ? `${(temps.reduce((p, q) => p + q, 0) / temps.length).toFixed(1)}° inside` : '';
    const facts = [[avg, line.outside ? `${line.outside} outside` : ''].filter(Boolean).join(' · '), lights ? `${lights} light${lights === 1 ? '' : 's'} on` : 'All lights off', music].filter(Boolean);
    card.setText('sum1', line.text);
    // the second line rotates through the facts every 8 s
    const s2 = sr.getElementById('sum2');
    const fact = facts.length ? facts[Math.floor(Date.now() / 8000) % facts.length] : '';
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
      chip.style.display = al.length ? '' : 'none';
      chip.classList.toggle('bad', !!al.length && al[0].sev >= 3);
      card.setText('al-a', al.length ? al[0].t + (al.length > 1 ? ` +${al.length - 1}` : '') : '');
    }
  }
}
