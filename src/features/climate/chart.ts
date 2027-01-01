// A sensor's day as a line in the colours of its values, or as columns for a radiator's valve: small beside a room's name,
// or large with its numbers. Behind the line is what the thermostat did: its target, step by step, and when it heated or cooled.

import type { Word } from '../../core/languages.ts';
import { clamp, oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { dateText, HOUR, midnights, timeText } from '../../core/time.ts';
import { celsius } from '../../core/units.ts';
import { targetEnds, targetText } from '../../devices/climate/thermostat.ts';
import type { Spell } from '../../devices/climate/spells.ts';
import type { Home } from '../../home/home.ts';
import { humidityColor, tempColor } from '../../ui/colors.ts';
import { html, svg } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { HEAT, PANEL, px, SKY, SOFT, TEXT, TYPE } from '../../ui/styles.ts';
import type { Period } from './history.ts';

export const METRICS = { temperature: 'Temperature', valve: 'Valve opening', humidity: 'Humidity' } as const satisfies Record<string, Word>;
export type Metric = keyof typeof METRICS;
export const metricText = (metric: Metric, v: number | null | undefined) =>
  (v == null ? '—' : metric === 'temperature' ? oneDecimal(v) + '°' : Math.round(v) + '%');

/** In how many parts each period is drawn: a line, or the columns of a valve. */
const PARTS: Readonly<Record<Period, readonly [line: number, columns: number]>> = { day: [96, 48], week: [168, 56], month: [180, 60] };
export const partsOf = (metric: Metric, period: Period) => PARTS[period][metric === 'valve' ? 1 : 0];

type Values = readonly (number | null)[];
/** What a chart draws. */
export interface Chart {
  period: Period;
  start: number;
  end: number;
  metric: Metric;
  /** The average of each part. */
  values: Values;
  now: number | null;
  /** What the thermostat did, where that explains the values. */
  spells: readonly Spell[];
  /** How far the radiator was open in each part, if it says so. */
  open: Values;
}
type Range = readonly [low: number, high: number];
type Look = Pick<Home, 'units' | 'timeZone'>;

const COLOURS: Readonly<Record<Metric, (v: number, units: Home['units']) => string>> = {
  temperature: (v, units) => tempColor(celsius(v, units)), humidity: humidityColor, valve: () => '#ffbb7c',
};
/** At least this much is shown, or the smallest change would fill the chart. */
const LEAST: Readonly<Record<Metric, number>> = { temperature: 1.5, humidity: 10, valve: 10 };

/** A target further than this from all that was measured doesn't make the chart any higher. It runs along the edge. */
const REACH = 5;

/** From where to where a chart goes: all its numbers, and room above and below for the words at the highest and the lowest. */
export function rangeOf({ values, now, spells, metric }: Pick<Chart, 'values' | 'now' | 'spells' | 'metric'>, units: Home['units']): Range {
  const degree = metric === 'temperature' && units.temperature === '°F' ? 1.8 : 1;
  const measured = [...values, now].filter((v): v is number => v != null);
  const [low, high] = [Math.min(...measured) - REACH * degree, Math.max(...measured) + REACH * degree];
  const numbers = [...measured, ...spells.flatMap(({ target }) => targetEnds(target)).map((t) => clamp(t, low, high))];
  const most = Math.max(...numbers);
  const least = metric === 'valve' ? 0 : Math.min(...numbers);
  const span = Math.max(LEAST[metric] * degree, most - least);
  if (metric === 'valve') return [0, 1.2 * span];
  const around = (1.4 * span - (most - least)) / 2;
  return [least - around, most + around];
}

/** The round numbers in a range, two to six of them, however far a broken sensor makes it go. */
export function scaleOf([from, to]: Range, metric: Metric) {
  const warmth = metric === 'temperature', [low, high] = warmth ? [from, to] : [clamp(from, 0, 100), clamp(to, 0, 100)];
  const fits = (step: number) => (high - low) / step <= 5;
  let step = (warmth ? [0.5, 1, 2, 5, 10] : [5, 10, 25]).find(fits) ?? 20;
  for (let n = 0; !fits(step) && Number.isFinite(high - low); n++) step *= n % 3 === 1 ? 2.5 : 2; // 20, 40, 100, 200, 400, 1000
  const first = Math.ceil(low / step);
  return Number.isFinite(high - low) ? Array.from({ length: Math.floor(high / step) - first + 1 }, (_, i) => (first + i) * step) : [];
}

/** Where a time and a value are, in percent from the left and from the bottom. */
function placesIn({ start, end, values }: Chart, [low, high]: Range) {
  return {
    at: (time: number) => (100 * (time - start)) / (end - start),
    part: (i: number) => (100 * (i + 0.5)) / values.length,
    up: (v: number) => (100 * (v - low)) / (high - low),
  };
}
const places = (n: number) => n.toFixed(1);
const down = (up: number) => places(100 - up);

/** The target, step by step: a line, or two for a range. It stops where the thermostat aimed for nothing. */
function targetPath(chart: Chart, { at, up }: ReturnType<typeof placesIn>) {
  return [0, 1].map((nth) => {
    let path = '', shown: number | undefined, until = 0;
    for (const { from, to, target } of chart.spells) {
      const v = targetEnds(target)[nth];
      if (v != null) {
        const y = down(clamp(up(v), 0, 100));
        if (shown == null || until !== from) path += `M${places(at(from))} ${y}`;
        else if (v !== shown) path += `V${y}`;
        path += `H${places(at(to))}`;
      }
      [shown, until] = [v, to];
    }
    return path ? svg`<path class="aim" d=${path}></path>` : '';
  });
}

/** The day between two values. `name` is the chart's own on its page: its colours go by it. */
function drawing(chart: Chart, range: Range, name: string, { units }: Look, lines: Html | '' = '') {
  const { values, now, metric, spells } = chart;
  const where = placesIn(chart, range), { at, part, up } = where;
  // The colours of the values from the bottom to the top, and the same again for what is below the line, fading downwards.
  const paint = (id: string, opacity: (share: number) => number) => {
    const stops = [0, 0.25, 0.5, 0.75, 1].map((share) => {
      const colour = COLOURS[metric](range[0] + share * (range[1] - range[0]), units);
      return svg`<stop offset=${share} stop-color=${colour} stop-opacity=${opacity(share).toFixed(2)}></stop>`;
    });
    return svg`<linearGradient id="${name}-${id}" gradientUnits="userSpaceOnUse" x1="0" y1="100" x2="0" y2="0">${stops}</linearGradient>`;
  };
  const columns = metric === 'valve';
  const width = 100 / values.length;
  const column = (v: number | null, i: number) => {
    if (v == null) return '';
    const height = Math.max(1, up(v));
    return svg`<rect x=${(part(i) - 0.36 * width).toFixed(2)} y=${down(height)} width=${(0.72 * width).toFixed(2)} height=${places(height)}></rect>`;
  };
  // A gap starts a new line. The last one goes on to what it is now.
  const runs: string[][] = [[]];
  values.forEach((v, i) => (v == null ? runs.push([]) : runs[runs.length - 1]!.push(`${places(part(i))} ${down(up(v))}`)));
  const last = runs[runs.length - 1]!;
  if (now != null && last.length) last.push(`100 ${down(up(now))}`);
  const drawn = runs.filter(({ length }) => length);
  const edge = (point: string) => point.split(' ')[0]!;
  const spell = ({ from, to, doing }: Spell) =>
    (doing ? html`<i class="spell ${doing}" style="left:${places(at(from))}%;width:${places(at(to) - at(from))}%"></i>` : '');
  return html`${spells.map(spell)}<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs>
    ${paint('line', () => 1)}${paint('area', (share) => (columns ? 0.45 + 0.55 * share : 0.04 + 0.36 * share))}</defs>${lines}
    ${columns ? svg`<g fill="url(#${name}-area)">${values.map(column)}</g>` : svg`
      <path fill="url(#${name}-area)" d=${drawn.map((run) => `M${edge(run[0]!)} 100L${run.join('L')}V100Z`).join('')}></path>
      ${targetPath(chart, where)}
      <path class="line" stroke="url(#${name}-line)" d=${drawn.map((run) => `M${run.join('L')}`).join('')}></path>`}</svg>`;
}

/** The day in little space, without numbers. */
export const smallChart = (chart: Chart, name: string, look: Look) => drawing(chart, rangeOf(chart, look.units), name, look);

const dot = (left: number, up: number, colour: string) => html`<i class="pt" style="left:${places(left)}%;bottom:${places(up)}%;background:${colour}"></i>`;

/** What the highest and the lowest of the day were, where they were. Nothing when both are the same. */
function peaks({ values, metric }: Chart, { part, up }: ReturnType<typeof placesIn>) {
  const known = values.flatMap((v, i) => (v == null ? [] : [{ v, i }]));
  const most = known.reduce((a, b) => (b.v > a.v ? b : a)), least = known.reduce((a, b) => (b.v < a.v ? b : a));
  if (metricText(metric, most.v) === metricText(metric, least.v)) return '';
  const words = ({ v, i }: typeof most, look: string) =>
    html`<span class="peak ${look}" style="left:clamp(2ch,${places(part(i))}%,100% - 2ch);bottom:${places(up(v))}%">${metricText(metric, v)}</span>`;
  return [words(most, 'most'), metric === 'valve' ? '' : words(least, 'least')];
}

/** The times that are named below a chart: four of a day, the days of a week, and the Mondays of a month. */
function timesOf({ start, end, period }: Chart, look: Look) {
  if (period === 'day') {
    const first = Math.ceil(start / HOUR) * HOUR;
    return [0, 6, 12, 18].map((hours) => first + hours * HOUR).map((at) => ({ at, text: timeText(at, look) }));
  }
  const days = midnights(start, end, look);
  if (period === 'week') return days.map((at) => ({ at, text: dateText(at, look, { weekday: 'short' }) }));
  const weekday = new Intl.DateTimeFormat('en-GB', { weekday: 'short', timeZone: look.timeZone });
  return days.filter((at) => weekday.format(at) === 'Mon').map((at) => ({ at, text: dateText(at, look, { weekday: 'short', day: 'numeric' }) }));
}

/** The chart with its numbers: round ones at the side, the highest, the lowest and the one of now, and below it the times that have room there. */
export function largeChart(chart: Chart, name: string, look: Look) {
  const { period, metric, now } = chart;
  const range = rangeOf(chart, look.units);
  const where = placesIn(chart, range), { at, up } = where;
  const scale = scaleOf(range, metric);
  const number = (v: number) => (metric !== 'temperature' ? `${v}%` : scale.every(Number.isInteger) ? `${v}°` : `${oneDecimal(v)}°`);
  const times = timesOf(chart, look);
  // A day has its room in the styles. Of a longer period each has what there is up to the next one.
  const room = period === 'day' || !times[1] ? '' : `;max-width:calc(${places(at(times[1].at) - at(times[0]!.at))}cqw - .5ch)`;
  const across = scale.map((v) => `M0 ${down(up(v))}H100`), upright = times.map((time) => `M${places(at(time.at))} 0V100`);
  const lines = svg`<path class="grid" d=${[...across, ...upright].join('')}></path>`;
  return html`<div class="day"><div class="day-y">${scale.map((v) => html`<span style="bottom:${places(up(v))}%">${number(v)}</span>`)}</div>
    <div class="day-in">${drawing(chart, range, name, look, lines)}${peaks(chart, where)}
      ${now == null || metric === 'valve' ? '' : dot(100, up(now), COLOURS[metric](now, look.units))}</div>
    <div class="day-x">${times.map((time) => html`<span class="day-t" style="margin-left:${places(at(time.at))}cqw${room}">${time.text}</span>`)}
      <b>${say('now')}</b></div></div>`;
}

/** When a part was: of longer periods the day and the hour, as each part is an average of some. */
function whenText(time: number, period: Period, look: Look) {
  if (period === 'day') return timeText(time, look);
  const hour = Math.round(time / HOUR) * HOUR;
  return `${dateText(hour, look, { weekday: 'short', ...(period === 'month' ? { day: 'numeric' } : {}) })} ${timeText(hour, look)}`;
}

/** What the chart says at a share of its width, 0 to 1, to lay over it. */
export function readingAt(chart: Chart, share: number, look: Look) {
  const { period, start, end, values, metric, spells, open } = chart;
  const { part, up } = placesIn(chart, rangeOf(chart, look.units));
  const i = clamp(Math.floor(share * values.length), 0, values.length - 1);
  const time = start + ((i + 0.5) * (end - start)) / values.length;
  const [v, valve] = [values[i], open[i]];
  const spell = spells.find(({ from, to }) => from <= time && time < to);
  const about = [
    spell?.target != null && say('Target {target}', { target: targetText(spell.target) }),
    spell?.doing && say(spell.doing === 'heating' ? 'Heating' : 'Cooling'),
    valve != null && valve >= 0.5 && say('{n}% open', { n: Math.round(valve) }),
  ].filter(Boolean).join(' · ');
  const left = places(part(i));
  return html`<i class="read-at" style="left:${left}%"></i>${v == null ? '' : dot(part(i), up(v), COLOURS[metric](v, look.units))}
    <div class="read" style="left:${left}%;transform:translateX(-${left}%)"><b>${metricText(metric, v)}</b> ${whenText(time, period, look)}${
      about ? html`<span>${about}</span>` : ''}</div>`;
}

/** The lines and columns of both charts, and the room for the numbers of the large one. */
export const chartCss = `
  svg .line{fill:none;stroke-width:2.5;stroke-linecap:round;stroke-linejoin:round}
  svg :is(.line,.aim,.grid){vector-effect:non-scaling-stroke}
  svg .aim{fill:none;stroke:#e8eefcc7;stroke-width:1.5;stroke-dasharray:5 4}
  svg .grid{fill:none;stroke:#b1d7ff1a}
  .spell{position:absolute;top:0;bottom:0;background:linear-gradient(to top,var(--did),transparent 75%);border-bottom:2px solid var(--does)}
  .heating{--does:${HEAT};--did:${HEAT}3d}
  .cooling{--does:#7dd3fc;--did:#7dd3fc33}
  .day{display:grid;grid-template:minmax(120px,1fr) 24px/auto minmax(0,1fr);column-gap:10px;font-size:${TYPE.small};color:${SOFT};
      font-variant-numeric:tabular-nums}
  .day-y{position:relative;min-width:max(30px,4.6ch);margin:8px 0}
  .day-y span{position:absolute;right:0;line-height:1;transform:translateY(50%)}
  /* A low chart has room for every other number. */
  [data-day]{container-type:size}
  [data-day]:focus-visible{outline:2px solid ${SKY};outline-offset:2px;border-radius:6px}
  @container(max-height:150px){.day-y span:nth-child(even){display:none}}
  .day-in{position:relative;margin:8px 0;touch-action:pan-y}
  .day-in svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .pt{position:absolute;width:9px;height:9px;margin:0 -4.5px -4.5px;border-radius:50%;box-shadow:0 0 0 2px ${PANEL}}
  .peak{position:absolute;font-size:12px;font-weight:600;line-height:1;color:${TEXT};text-shadow:0 0 3px ${PANEL},0 0 3px ${PANEL},0 0 6px ${PANEL}}
  .most{transform:translate(-50%,-6px)}
  .least{transform:translate(-50%,calc(100% + 6px))}
  .read-at{position:absolute;top:0;bottom:0;width:1px;background:#ffffff8c}
  .read{position:absolute;top:-6px;max-width:100%;padding:6px 10px;border-radius:${px(10)};font-size:${TYPE.small};line-height:1.3;color:${SOFT};
      background:${PANEL};
    box-shadow:0 0 0 1px #f0f7ff2e,0 6px 18px #0006;pointer-events:none;white-space:nowrap;z-index:1}
  .read b{font-size:${TYPE.words};color:${TEXT}}
  .read span{display:block;overflow:hidden;text-overflow:ellipsis}
  .day-x{grid-column:2;container-type:inline-size;display:grid;grid-template-columns:minmax(0,1fr) auto;column-gap:1ch;align-content:end;line-height:1.6}
  /* A time has the room up to "now", the second one up to the third. What doesn't fit there wraps to a line that is cut off. */
  .day-t{grid-area:1/1;display:flex;flex-wrap:wrap;height:1.6em;overflow:hidden;white-space:nowrap}
  .day-t::before{content:'';height:100%}
  .day-t:nth-child(2){width:calc(25cqw - 2ch)}
  .day-x b{grid-area:1/2;font-weight:400}
`;
