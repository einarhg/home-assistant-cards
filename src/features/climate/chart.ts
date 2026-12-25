// A sensor's day as a line, or as columns for a radiator's valve: small beside a room's name, or large with its numbers.

import type { HistoryResult } from '../../core/history.ts';
import type { Word } from '../../core/languages.ts';
import { oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { timeText } from '../../core/time.ts';
import { esc } from '../../core/text.ts';
import type { Home } from '../../home/home.ts';
import { HOUR } from './day.ts';

export const METRICS = { temperature: 'Temperature', valve: 'Valve opening', humidity: 'Humidity' } as const satisfies Record<string, Word>;
export type Metric = keyof typeof METRICS;
export const metricText = (metric: Metric, v: number | null | undefined) =>
  (v == null ? '—' : metric === 'temperature' ? oneDecimal(v) + '°' : Math.round(v) + '%');

type Values = readonly (number | null)[];
type Range = readonly [low: number, high: number];

const known = (values: Values) => values.filter((v): v is number => v != null);

/** The day between two values, with a dashed line at the target or at both ends of its range. */
function drawing(values: Values, targets: readonly number[], [low, high]: Range, columns: boolean, grid: readonly number[] = []) {
  const width = 100 / values.length;
  const x = (i: number) => (i + 0.5) * width;
  const y = (v: number) => 100 - (100 * (v - low)) / (high - low);
  const across = (v: number, look: string) => `<path class="${look}" d="M0 ${y(v).toFixed(1)}h100"/>`;
  const column = (v: number, i: number) =>
    `<rect x="${(x(i) - width / 3).toFixed(1)}" y="${y(v).toFixed(1)}" width="${(width / 1.5).toFixed(1)}" height="${Math.max(1, 100 - y(v)).toFixed(1)}"/>`;
  // A gap starts a new line.
  const point = (v: number, i: number) => `${values[i - 1] == null ? 'M' : 'L'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
  const parts = values.map((v, i) => (v == null ? '' : columns ? column(v, i) : point(v, i))).join('');
  return [
    '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">',
    ...grid.map((v) => across(v, 'grid')), ...targets.map((v) => across(v, 'aim')), columns ? parts : `<path class="line" d="${parts}"/>`, '</svg>',
  ].join('');
}

/** The day in little space. Every line fills its own height, columns start at nothing. */
export function smallChart(values: Values, targets: readonly number[], metric: Metric) {
  const numbers = [...known(values), ...targets];
  if (!known(values).length) return `<small>${say('No history')}</small>`;
  const columns = metric === 'valve';
  const range: Range = columns ? [0, Math.max(10, Math.ceil(Math.max(...numbers) / 10) * 10)] : [Math.min(...numbers) - 0.25, Math.max(...numbers) + 0.25];
  return drawing(values, targets, range, columns);
}

/** Round numbers around some values, three to six of them. */
export function scaleOf(numbers: readonly number[], metric: Metric) {
  const steps = metric === 'temperature' ? [1, 2, 5, 10] : [5, 10, 25];
  const [least, most] = [metric === 'valve' ? 0 : Math.min(...numbers), Math.max(...numbers)];
  const step = steps.find((s) => (most - least) / s <= 4) ?? steps[steps.length - 1]!;
  let low = Math.floor(least / step) * step;
  let high = Math.ceil(most / step) * step;
  while (high - low < 2 * step) {
    if (metric !== 'valve' && least - low < high - most) low -= step;
    else high += step;
  }
  return Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step);
}

/** The day with its numbers: round ones at the side, and below it the times that have room there. */
export function dayChart({ start, end }: HistoryResult, values: Values, targets: readonly number[], metric: Metric, home: Home) {
  const numbers = [...known(values), ...targets];
  const scale = scaleOf(numbers, metric);
  const [low, high] = [scale[0]!, scale[scale.length - 1]!];
  const share = (part: number) => (100 * part).toFixed(1);
  const unit = metric === 'temperature' ? '°' : '%';
  const first = Math.ceil(start / HOUR) * HOUR;
  const times = [0, 6, 12, 18].map((hours) => first + hours * HOUR);
  return [
    `<div class="day"><div class="day-y">${scale.map((v) => `<span style="bottom:${share((v - low) / (high - low))}%">${v}${unit}</span>`).join('')}</div>`,
    `<div class="day-in">${drawing(values, targets, [low, high], metric === 'valve', scale)}</div><div class="day-x">`,
    ...times.map((at) => `<span class="day-t" style="margin-left:${share((at - start) / (end - start))}cqw">${esc(timeText(at, home))}</span>`),
    `<b>${say('now')}</b></div></div>`,
  ].join('');
}

/** The lines and columns of both charts, and the room for the numbers of the large one. */
export const chartCss = `
  svg .line{fill:none;stroke:currentColor;stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
  svg :is(.line,.aim,.grid){vector-effect:non-scaling-stroke}
  svg .aim{stroke:#f2b98a;stroke-width:2;stroke-dasharray:5 5}
  svg .grid{stroke:#b1d7ff1f}
  svg rect{fill:#ffbb7c}
  .day{display:grid;grid-template:minmax(120px,1fr) 24px/auto minmax(0,1fr);column-gap:10px;font-size:13px;color:#b4c1da;font-variant-numeric:tabular-nums}
  .day-y{position:relative;min-width:max(30px,4ch);margin:8px 0}
  .day-y span{position:absolute;right:0;line-height:1;transform:translateY(50%)}
  .day-in{position:relative;margin:8px 0;color:var(--line,#7dd3fc)}
  .day-in svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .day-x{grid-column:2;container-type:inline-size;display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:1ch;align-content:end;line-height:1.6}
  /* A time has the room up to "now", the second one up to the third. What doesn't fit there wraps to a line that is cut off. */
  .day-t{grid-area:1/1;display:flex;flex-wrap:wrap;height:1.6em;overflow:hidden;white-space:nowrap}
  .day-t::before{content:'';height:100%}
  .day-t:nth-child(2){width:calc(25cqw - 2ch)}
  .day-x b{grid-area:1/2;font-weight:400}
`;
