// The room's read-only heater details. Load longer history only on demand.
import { numberOf, stateObj, stateOf } from '../../core/ha.ts';
import { powerSample } from '../../core/power.ts';
import { HistoryRequest } from '../../core/history.ts';
import type { Sample } from '../../core/history.ts';
import { numberText, say } from '../../core/say.ts';
import { durationText, HOUR, MINUTE, timeText } from '../../core/time.ts';
import { heaterIcon, highSince, lifetime, readHeater, restoreHeater, threshold } from '../../devices/heater/heater.ts';
import { phaseNow, phaseText, recordedSpells, spellsBetween } from '../../devices/heater/phase.ts';
import type { Phase, Spell } from '../../devices/heater/phase.ts';
import { devicesOf } from '../../home/home.ts';
import type { Device } from '../../home/home.ts';
import { DEEP_BLUE, PINK } from '../../ui/colors.ts';
import { html, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { EDGE, FAINT, GOOD, HEAT, px, SOFT, TYPE, WARN, WELL } from '../../ui/styles.ts';
import type { HomeMap } from './card.ts';
import type { MapHass } from './model.ts';
import { bringInto } from './page.ts';

type Heater = Device<'heater'>;
interface Recordings {
  request: HistoryRequest;
  hours: number;
  rows: Sample[];
  /** What its calendar said when this phase began. An entry is written when a phase is over, and then another one begins. */
  spells?: Spell[] | undefined;
  since?: number | undefined;
  refreshAt?: number;
  revision?: number;
}

/**
 * A colour for each thing it does, in the order of their words below the bar. Any two of them can be told apart, also by somebody who sees
 * colours differently. Standby is what it is most of the time, and gets none.
 */
const DOING: readonly [is: (phase: Phase) => boolean, colour: string][] = [
  [({ is }) => is === 'heating', HEAT],
  [({ is, level }) => is === 'keeping' && level !== 'standby', GOOD],
  [({ is }) => is === 'in-use', PINK],
  [({ is }) => is === 'cooling', DEEP_BLUE],
  [({ level }) => level === 'standby', `${FAINT}99`],
];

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
      if (!record) continue;
      const visible = this.card().shadowRoot.getElementById('meter-' + h.id)?.hasAttribute('open');
      if (visible && h.record?.calendar && (record.since !== phaseNow(hass, h)?.since || Date.now() >= (record.refreshAt ?? 0))) {
        void this.recall(h, record);
      }
      if (!s) continue;
      const at = Date.parse(s.last_reported || s.last_updated || s.last_changed || '');
      if (at > (record.rows[record.rows.length - 1]?.at ?? 0)) record.rows.push({ at, state: String(powerSample(hass, h.power, s.state) ?? '') });
      while (record.rows.length && record.rows[0]!.at < Date.now() - 25 * HOUR) record.rows.shift();
    }
    if (this.connected) return;
    this.connected = true;
    void this.recent.load(hass, heaters.flatMap(h => [h.entity, h.power!]), 20 * MINUTE, ({ r }) => {
      for (const h of heaters) restoreHeater(h, r[h.entity] ?? [],
        (r[h.power!] ?? []).map(s => ({ ...s, state: String(powerSample(hass, h.power, s.state) ?? '') })));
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
    const { shadowRoot } = this.card();
    const target = shadowRoot.getElementById('meter-' + h.id);
    if (target instanceof HTMLDetailsElement) {
      target.open = true;
      this.period(h.id, 6);
      // The sheet may still be on its way in from beyond the edge. scrollIntoView would drag the whole card there.
      bringInto(shadowRoot.getElementById('sh-body')!, target);
    }
  }

  toggle(summary: Element) {
    const id = summary.parentElement?.dataset.meter;
    if (id && !summary.parentElement?.hasAttribute('open')) this.period(id, this.records.get(id)?.hours ?? 6);
  }

  period(id: string, hours: number) {
    const card = this.card();
    const h = devicesOf(card.home, 'heater').find(d => d.manual_reset && d.id === id);
    if (!h?.power || !card.hass) return;
    const power = h.power;
    const before = this.records.get(id);
    before?.request.cancel();
    const record: Recordings = { hours, request: new HistoryRequest(), rows: [], spells: before?.spells, since: before?.since };
    this.records.set(id, record);
    void this.recall(h, record);
    card.sheet.draw();
    void record.request.load(card.hass, [power], hours * HOUR, ({ r, end }) => {
      const samples = (r[power] ?? []).map(s => ({ ...s, state: String(powerSample(card.hass, power, s.state) ?? '') }));
      record.rows = [...samples, ...record.rows.filter(s => s.at > end)];
      card.sheet.draw();
    });
  }

  /** Reads in its calendar what it did in the longest time that the bars show. */
  private async recall(h: Heater, record: Recordings) {
    const card = this.card(), { hass } = card, calendar = h.record?.calendar;
    if (!hass || !calendar) return;
    // Calendar edits do not change the helpers. Refresh on reopening and periodically while visible.
    const revision = record.revision = (record.revision ?? 0) + 1;
    record.refreshAt = Infinity;
    record.since = phaseNow(hass, h)?.since;
    const end = Date.now(), spells = await recordedSpells(hass, calendar, end - 25 * HOUR, end).catch(() => undefined);
    if (revision !== record.revision || this.records.get(h.id) !== record) return;
    record.refreshAt = Date.now() + MINUTE;
    if (!spells) return;
    record.spells = spells;
    card.sheet.draw();
  }

  /** What it was doing, in colours, with their words and how long below. Nothing for a heater without a calendar that has it. */
  private doing(h: Heater, { spells: recorded }: Recordings, start: number, end: number, pick: Html) {
    const { home, hass } = this.card(), spells = recorded ? spellsBetween(recorded, phaseNow(hass, h), start, end) : [];
    if (!spells.length) return '';
    const said = spells.map(({ from, to, phase }) => ({
      from, to, look: phase ? DOING.findIndex(([is]) => is(phase)) : DOING.length, word: phase ? phaseText(h, phase) : say('No readings'),
    }));
    const text = ({ from, to, word }: (typeof said)[number]) => `${word} ${timeText(from, home)}–${timeText(to, home)}`;
    const words = [...new Set(said.map(({ look }) => look))].sort((a, b) => a - b).map((look) => {
      const own = said.filter((one) => one.look === look);
      return { look, word: own[own.length - 1]!.word, long: own.reduce((sum, { from, to }) => sum + to - from, 0) };
    });
    const paint = (look: number) => (DOING[look] ? `background:${DOING[look][1]}` : '');
    return html`<div class="hours"><small>${say('What it was doing')}</small>${pick}</div>
      <div class="track parts" role="img" aria-label=${said.map(text).join(', ')}>${said.map((one) =>
        html`<i class=${DOING[one.look] ? nothing : 'gap'} title=${text(one)} style=${`left:${100 * (one.from - start) / (end - start)}%;width:${
          100 * (one.to - one.from) / (end - start)}%;${paint(one.look)}`}></i>`)}</div>
      <div class="key">${words.map(({ look, word, long }) =>
        html`<span><i class=${DOING[look] ? nothing : 'gap'} style=${paint(look)}></i>${word} <b>${durationText(long)}</b></span>`)}</div>`;
  }

  private history(h: Heater) {
    const record = this.records.get(h.id);
    if (!record) return '';
    const { hours, rows } = record;
    const end = Date.now(), width = hours * HOUR, start = end - width;
    const spans = [];
    let total = 0, cursor = start;
    const bar = (from: number, to: number, look: 'high' | 'gap') => html`<i class=${look} style=${
      `left:${100 * (from - start) / width}%;width:${100 * (to - from) / width}%`}></i>`;
    let high = 0;
    const finish = () => {
      if (high && cursor - high >= MINUTE) {
        spans.push(bar(high, cursor, 'high'));
        total += cursor - high;
      }
      high = 0;
    };
    for (const [i, s] of rows.entries()) {
      const from = Math.max(start, s.at), to = Math.min(end, rows[i + 1]?.at ?? end, s.at + lifetime(h, Number(s.state)));
      if (!s.state.trim() || !Number.isFinite(Number(s.state)) || to <= from) continue;
      if (from > cursor) {
        finish();
        spans.push(bar(cursor, from, 'gap'));
      }
      if (Number(s.state) > threshold(h)) high ||= from;
      else finish();
      cursor = to;
    }
    finish();
    if (cursor < end) spans.push(bar(cursor, end, 'gap'));
    const label = say('Above {n} W', { n: threshold(h) });
    const known = cursor !== start, { home } = this.card();
    const pick = html`<div class="pick small" role="group" aria-label=${label}>${[6, 24].map((n) =>
        html`<button data-periodheat=${n} data-id=${h.id} aria-pressed=${hours === n}>${say('{n} h [period]', { n })}</button>`)}</div>`;
    // The period is that of both bars, so it stands by the first.
    const doing = this.doing(h, record, start, end, pick);
    return html`${doing}<div class="hours"><div><small>${label}</small><b>${!known ? say('No readings')
        : total ? `≈ ${durationText(total)}` : say('{n} min', { n: 0 })}</b></div>
      ${doing ? '' : pick}</div>
      ${known ? html`<div class="track" aria-hidden="true">${spans}</div>
        <div class="ends"><span>${timeText(start, home)}</span><span>${timeText(end, home)}</span></div>` : ''}`;
  }

  /** How it is, in a line and what goes with it. */
  private saysHtml(h: Heater, s: ReturnType<typeof readHeater>) {
    const { home } = this.card();
    const since = s.check ? s.low : s.phase ? s.phase.since : s.heating ? highSince(h, this.records.get(h.id)?.rows ?? []) : s.low;
    const lasting = (word: string) => (since ? `${word} · ${durationText(Date.now() - since)}` : word);
    const [line, note] = s.check ? [s.hint, since ? lasting(say('No draw')) : '']
      : s.phase || s.heating || since ? [lasting(s.word ?? ''), '']
      : [s.word, s.hint || (!s.power && s.at ? say('Last reading at {time}', { time: timeText(s.at, home) })
        : s.last ? say('Last high draw ended at {time}', { time: timeText(s.last, home) }) : '')];
    return html`<span class="says"><b>${h.name}</b><span class="st">${line}</span>${note ? html`<small>${note}</small>` : ''}</span>`;
  }

  row(h: Heater) {
    const { hass } = this.card();
    const s = readHeater(hass, h);
    const fact = (id: string | undefined, name: string) => {
      const v = numberOf(hass, id);
      return v == null ? '' : html`<div><small>${name}</small><b>${numberText(String(+v.toFixed(2)))} ${
        stateObj(hass, id)?.attributes?.unit_of_measurement ?? ''}</b></div>`;
    };
    const relay = stateOf(hass, h.entity);
    const [watts, unit] = s.power?.split(' ') ?? [];
    return html`<details class="meter ${s.check ? 'check' : s.hot ? 'heat' : ''}" id=${'meter-' + h.id} data-meter=${h.id}>
      <summary>${haIcon(heaterIcon(h))}${this.saysHtml(h, s)}${watts ? html`<span class="big">${watts}<small> ${unit}</small></span>` : ''}${
        haIcon('mdi:chevron-down')}</summary>
      ${this.history(h)}
      <div class="amounts">${fact(h.energy_today, say('Energy today'))}${fact(h.energy_yesterday, say('Energy yesterday'))}</div>
      <details class="each"><summary>${say('Plug readings')} · ${say('Read only')}</summary>
        <div class="amounts"><div><small>${h.name}</small><b>${
          relay === 'on' ? say('Plug on') : relay === 'off' ? say('Plug off') : say('Offline')}</b></div>
          ${fact(h.current, say('Current'))}${fact(h.voltage, say('Voltage'))}${fact(h.energy_month, say('Energy this month'))}</div>
      </details></details>`;
  }
}

export const meterCss = `
  .meter small{font-size:${TYPE.small};font-weight:400;color:${SOFT}}
  .meter b{font-size:${TYPE.words};font-weight:600}
  .meter>summary{display:flex;align-items:center;gap:${px(12)};min-height:${px(52)};cursor:pointer;list-style:none}
  .meter>summary::-webkit-details-marker{display:none}
  .meter>summary>ha-icon{flex:none;color:${SOFT};--mdc-icon-size:${px(24)}}
  .meter>summary>ha-icon:last-child{--mdc-icon-size:${px(20)};transition:transform .2s}
  .meter[open]>summary>ha-icon:last-child{transform:rotate(180deg)}
  .meter .says{flex:1;min-width:0;display:flex;flex-direction:column;gap:${px(2)};overflow-wrap:anywhere}
  .meter .st{font-size:${TYPE.small};color:${SOFT}}
  .meter .big{flex:none;font-size:${TYPE.page};font-weight:300;line-height:1;font-variant-numeric:tabular-nums}
  .meter.heat :is(.st,summary>ha-icon:first-child){color:${HEAT}}
  .meter.check :is(.st,summary>ha-icon:first-child){color:${WARN}}
  .meter .hours{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:${px(8)};margin-top:${px(14)}}
  .meter :is(.hours>div:first-child,.amounts>div){display:flex;flex-direction:column;gap:${px(2)};min-width:0}
  .meter .hours .pick{margin:0}
  .meter .track{position:relative;overflow:hidden;height:${px(16)};margin-top:${px(10)};border-radius:${px(8)};background:${WELL}}
  .meter .track i{position:absolute;inset-block:0;min-width:2px;border-radius:${px(3)}}
  .meter .high{background:${HEAT}}
  .meter .parts i{min-width:4px}
  .meter .parts i:not(:last-child){border-right:2px solid transparent;background-clip:padding-box}
  .meter .key{display:flex;flex-wrap:wrap;gap:${px(4)} ${px(14)};margin-top:${px(8)};font-size:${TYPE.small};color:${SOFT}}
  .meter .key b{font-size:inherit;color:var(--primary-text-color,#fff);font-variant-numeric:tabular-nums}
  .meter .key i{display:inline-block;width:${px(10)};height:${px(10)};margin-right:${px(6)};border-radius:${px(3)}}
  .meter .gap{background:repeating-linear-gradient(45deg,transparent 0 3px,#ffffff2e 3px 5px)}
  .meter .ends{display:flex;justify-content:space-between;margin-top:${px(4)};font-size:${TYPE.small};color:${SOFT};font-variant-numeric:tabular-nums}
  .meter .amounts{display:grid;grid-template-columns:repeat(auto-fit,minmax(${px(120)},1fr));gap:${px(8)};margin-top:${px(14)}}
  .meter .amounts:empty{display:none}
  .meter .amounts>div{padding:${px(10)} ${px(12)};border:1px solid ${EDGE};border-radius:${px(12)};background:${WELL}}
  .meter .each{margin-top:${px(6)}}
  .meter .each .amounts{margin-top:${px(2)}}
  .meter .each summary{font-size:${TYPE.small}}
  @media(prefers-reduced-motion:reduce){.meter ha-icon{transition:none!important}}`;
