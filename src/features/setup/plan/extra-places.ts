// What something on the plan has besides its one place: the bulbs of a lamp that hangs in several places, the corners of a light strip, the
// two ends of a curtain rail, and where it goes when the plan is turned a quarter.

import { say } from '../../../core/say.ts';
import type { Word } from '../../../core/languages.ts';
import type { Point } from '../../../home/plan.ts';
import type { Settings } from '../../../home/settings.ts';
import { html, svg } from '../../../ui/html.ts';
import { valueAt, withValue } from '../fields/paths.ts';
import type { Handle } from './handle.ts';
import { gripSvg } from './mode.ts';
import type { PlanWork } from './mode.ts';

type Line = readonly [number, number, number, number];
interface Thing { at?: Point; at_portrait?: Point; line?: Line; spots?: Point[]; strip?: Point[]; string?: string; lights?: string[]; kind?: string }

/** How far from each other new bulbs and corners are, in plan units. */
const APART = 40;
const rounded = ([x, y]: Point): Point => [Math.round(x), Math.round(y)];

export class ExtraPlaces {
  private readonly plan: PlanWork;

  constructor(plan: PlanWork) {
    this.plan = plan;
  }

  private thing(path: string) { return (valueAt(this.plan.draft, path) ?? {}) as Thing; }

  handles(path: string): Handle[] {
    const { spots = [], strip = [], line, at_portrait: turned } = this.thing(path);
    const simple = (key: string, at: Point): Handle => ({ key, at, moved: (settings, to) => withValue(settings, `${path}/${key}`, rounded(to)) });
    const ends: Handle[] = line ? [
      { key: 'line/from', at: [line[0], line[1]], moved: (settings, to) => this.endMoved(settings, path, 0, to) },
      { key: 'line/to', at: [line[0] + line[2], line[1] + line[3]], moved: (settings, to) => this.endMoved(settings, path, 1, to) },
    ] : [];
    return [...spots.map((at, n) => simple(`spots/${n}`, at)), ...strip.map((at, n) => simple(`strip/${n}`, at)), ...ends,
      ...(turned ? [simple('at_portrait', turned)] : [])];
  }

  private endMoved(settings: Settings, path: string, end: 0 | 1, to: Point) {
    const [x, y, dx, dy] = valueAt(settings, `${path}/line`) as Line, [tx, ty] = rounded(to);
    // A rail that is nearly straight is straight.
    const straight = (value: number, other: number) => (Math.abs(value - other) < 6 ? other : value);
    const line = end ? [x, y, straight(tx, x) - x, straight(ty, y) - y] : [straight(tx, x + dx), straight(ty, y + dy), x + dx - straight(tx, x + dx),
      y + dy - straight(ty, y + dy)];
    return withValue(settings, `${path}/line`, line);
  }

  svg(path: string, size: number) {
    const { strip, at, at_portrait: turned, line } = this.thing(path);
    const names: Record<string, string> = {
      'line/from': say('Where it stays'), 'line/to': say('Where it ends when closed'), at_portrait: say('Its place when the plan is turned'),
    };
    return svg`${strip ? svg`<path class="run" d=${`M${strip.map((p) => p.join(' ')).join('L')}`}></path>` : ''}
      ${line ? svg`<path class="run" d=${`M${line[0]} ${line[1]}l${line[2]} ${line[3]}`}></path>` : ''}
      ${turned && at ? svg`<path class="run thin" d=${`M${at.join(' ')}L${turned.join(' ')}`}></path>` : ''}
      ${this.handles(path).map((handle) => gripSvg(handle, size, names[handle.key] ?? say('Bulb or corner {n}', { n: Number(handle.key.split('/')[1]) + 1 }),
        { tap: '' }))}`;
  }

  /** `path`: of what is picked. */
  act({ do: what, list }: DOMStringMap, path: string) {
    const { draft: settings } = this.plan, thing = this.thing(path), { at = [0, 0] } = thing;
    const set = (key: string, value: unknown) => this.plan.change(withValue(settings, `${path}/${key}`, value));
    const now = list === 'spots' || list === 'strip' ? thing[list] : undefined;
    const next = ([x, y]: Point): Point => [x + APART, y];
    switch (what) {
      // A strip has two ends at least.
      case 'more-places': set(list!, now ? [...now, next(now[now.length - 1]!)] : list === 'strip' ? [[at[0], at[1] + APART], [at[0] + 2 * APART,
        at[1] + APART]] : [at, next(at)]); break;
      case 'fewer-places': set(list!, now && now.length > (list === 'strip' ? 2 : 1) ? now.slice(0, -1) : undefined); break;
      case 'one-place': this.plan.change(withValue(withValue(settings, `${path}/${list!}`, undefined), `${path}/twinkle`, undefined)); break;
      case 'turned': set('at_portrait', thing.at_portrait ? undefined : next(at)); break;
      default: return false;
    }
    return true;
  }

  html(path: string) {
    const thing = this.thing(path), { spots, strip, string, at, at_portrait: turned } = thing;
    const button = (what: string, name: Word, list = '') => html`<button class="btn" data-do=${what} data-list=${list}>${say(name)}</button>`;
    const shape = () => {
      if (spots) return html`<p>${say('Drag each bulb to its place.')}</p><nav class="btns">${button('more-places', 'One bulb more', 'spots')}${
        button('fewer-places',
        'One bulb less', 'spots')}${
        button('one-place', 'In one place again', 'spots')}</nav>`;
      if (strip) return html`<p>${say('Drag the corners of the strip along where it runs, a little off the wall.')}</p><nav class="btns">${button('more-places',
        'One corner more', 'strip')}${
        button('fewer-places', 'One corner less', 'strip')}${button('one-place', 'In one place again', 'strip')}</nav>`;
      return string ? '' : html`<nav class="btns">${button('more-places', 'It has bulbs in several places', 'spots')}${button('more-places',
        'It is a light strip',
        'strip')}</nav>`;
    };
    const quarter = html`<div class="room"><button class="btn" data-do="turned" aria-pressed=${!!turned}>${say(turned ? 'The same place when the plan is turned'
      : 'Another place when the plan is turned')}</button></div>`;
    return html`${thing.lights ? shape() : ''}${thing.line ? html`<p>${
      say('Drag its two ends: from the wall where it stays to where it ends when closed.')}</p>` : ''}${
      at && !thing.lights ? quarter : ''}`;
  }
}
