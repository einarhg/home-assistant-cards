// The room's read-only heater details. Load longer history only on demand.
import { numberOf, stateObj, stateOf } from '../../core/ha.ts';
import { HistoryRequest } from '../../core/history.ts';
import type { Sample } from '../../core/history.ts';
import { numberText, say } from '../../core/say.ts';
import { durationText, HOUR, MINUTE, timeText } from '../../core/time.ts';
import { heaterIcon, highSince, lifetime, readHeater, restoreHeater, threshold } from '../../devices/heater.ts';
import { devicesOf } from '../../home/home.ts';
import type { Device } from '../../home/home.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { HEAT } from '../../ui/styles.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';

type Heater = Device<'heater'>;
interface Recordings { request: HistoryRequest; hours: number; rows: Sample[] }

export class HeaterMeters {
  private card: () => HomeMap;
  private recent = new HistoryRequest();
  private records = new Map<string, Recordings>();
  private connected = false;
  constructor(card: () => HomeMap) { this.card = card; }

  connect(hass?: MapHass) {
    if (!hass) return this.stop();
    const heaters = devicesOf(this.card().home, 'heater').filter(h => h.manual_reset && h.power);
    if (!heaters.length) return;
    for (const h of heaters) {
      const record = this.records.get(h.id);
      const s = stateObj(hass, h.power);
      if (!record || !s) continue;
      const at = Date.parse(s.last_reported || s.last_updated || s.last_changed || '');
      if (at > (record.rows[record.rows.length - 1]?.at ?? 0)) record.rows.push({ at, state: s.state });
      while (record.rows.length && record.rows[0]!.at < Date.now() - 25 * HOUR) record.rows.shift();
    }
    if (this.connected) return;
    this.connected = true;
    void this.recent.load(hass, heaters.flatMap(h => [h.entity, h.power!]), 20 * MINUTE, ({ r }) => {
      for (const h of heaters) restoreHeater(h, r[h.entity] ?? [], r[h.power!] ?? []);
      this.card().redraw();
    });
  }

  stop() {
    this.connected = false;
    this.recent.cancel();
    for (const record of this.records.values()) record.request.cancel();
    this.records.clear();
  }

  open(h: Heater) {
    const target = this.card().shadowRoot.getElementById('meter-' + h.id);
    if (target instanceof HTMLDetailsElement) {
      target.open = true;
      this.period(h.id, 6);
      target.scrollIntoView({ block: 'nearest' });
    }
  }

  toggle(summary: Element) {
    const id = summary.parentElement?.dataset.meter;
    if (id && !this.records.has(id)) this.period(id, 6);
  }

  period(id: string, hours: number) {
    const card = this.card();
    const h = devicesOf(card.home, 'heater').find(d => d.manual_reset && d.id === id);
    if (!h?.power || !card.hass) return;
    const power = h.power;
    this.records.get(id)?.request.cancel();
    const record: Recordings = { hours, request: new HistoryRequest(), rows: [] };
    this.records.set(id, record);
    card.sheet.draw();
    void record.request.load(card.hass, [power], hours * HOUR, ({ r, end }) => {
      record.rows = [...(r[power] ?? []), ...record.rows.filter(s => s.at > end)];
      card.sheet.draw();
    });
  }

  private history(h: Heater) {
    const record = this.records.get(h.id);
    if (!record) return '';
    const { hours, rows } = record;
    const end = Date.now(), width = hours * HOUR, start = end - width;
    const spans = [];
    let total = 0, cursor = start;
    const bar = (from: number, to: number, color: string) => html`<i style=${'position:absolute;inset-block:0;left:' +
      100 * (from - start) / width + '%;width:' + 100 * (to - from) / width + '%;background:' + color}></i>`;
    const gap = 'repeating-linear-gradient(45deg,transparent 0 3px,#ffffff55 3px 5px)';
    let high = 0;
    const finish = () => {
      if (high && cursor - high >= MINUTE) {
        spans.push(bar(high, cursor, HEAT));
        total += cursor - high;
      }
      high = 0;
    };
    for (const [i, s] of rows.entries()) {
      const from = Math.max(start, s.at), to = Math.min(end, rows[i + 1]?.at ?? end, s.at + lifetime(h, Number(s.state)));
      if (!s.state.trim() || !Number.isFinite(Number(s.state)) || to <= from) continue;
      if (from > cursor) {
        finish();
        spans.push(bar(cursor, from, gap));
      }
      if (Number(s.state) > threshold(h)) high ||= from;
      else finish();
      cursor = to;
    }
    finish();
    if (cursor < end) spans.push(bar(cursor, end, gap));
    const label = say('Above {n} W', { n: threshold(h) });
    return html`<div class="kv">${label}<div class="pick small" role="group" aria-label=${label}>${[6, 24].map(n =>
      html`<button data-periodheat=${n} data-id=${h.id} aria-pressed=${hours === n}>${say('{n} h [period]', { n })}</button>`)}</div></div>
      ${cursor === start ? say('No readings') : html`<div style="height:22px;position:relative;background:#0004" aria-hidden="true">${spans}</div>
        <div class="kv"><span>${timeText(start, this.card().home)}</span>
          <span>≈ ${total ? durationText(total) : say('{n} min', { n: 0 })}</span><span>${timeText(end, this.card().home)}</span></div>`}`;
  }

  row(h: Heater) {
    const { hass, home } = this.card();
    const s = readHeater(hass, h);
    const fact = (id: string | undefined, name: string) => {
      const v = numberOf(hass, id);
      if (v == null) return '';
      return html`<div class="kv">${name}<span>${numberText(String(+v.toFixed(2)))} ${stateObj(hass, id)?.attributes?.unit_of_measurement ?? ''}</span></div>`;
    };
    const relay = stateOf(hass, h.entity);
    const since = s.heating ? highSince(h, this.records.get(h.id)?.rows ?? []) : s.low;
    return html`<details class="each" id=${'meter-' + h.id} data-meter=${h.id}>
      <summary>${haIcon(heaterIcon(h))}<span>${[s.attention ? '' : h.name, s.word, s.power].filter(Boolean).join(' · ')}</span></summary>
      <div>${s.hint ? html`<div>${s.hint}</div>` : ''}
        ${since ? `${s.heating ? s.word : say('No draw')} · ${durationText(Date.now() - since)}`
          : !s.power && s.at ? say('Last reading at {time}', { time: timeText(s.at, home) })
          : s.last ? say('Last high draw ended at {time}', { time: timeText(s.last, home) }) : ''}
        ${this.history(h)}
        ${fact(h.energy_today, say('Energy today'))}${fact(h.energy_yesterday, say('Energy yesterday'))}
        <details class="each"><summary>${say('Plug readings')} · ${say('Read only')}</summary>
          <div>${relay === 'on' ? say('Plug on') : relay === 'off' ? say('Plug off') : say('Offline')}
          ${fact(h.current, say('Current'))}${fact(h.voltage, say('Voltage'))}${fact(h.energy_month, say('Energy this month'))}</div>
        </details>
      </div></details>`;
  }
}
