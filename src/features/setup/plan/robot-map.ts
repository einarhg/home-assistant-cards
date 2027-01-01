// Lines the robot's own map up with the plan: somebody says where the robot stands now, in three places or more, and the numbers for the
// settings are worked out from that.

import { say, sayCount } from '../../../core/say.ts';
import { stateObj } from '../../../core/ha.ts';
import { fitMatrix } from '../../../devices/vacuum/fit.ts';
import type { Pair } from '../../../devices/vacuum/fit.ts';
import { moduleOf } from '../../../devices/vacuum/index.ts';
import type { Vacuum } from '../../../devices/vacuum/index.ts';
import type { Point } from '../../../home/plan.ts';
import { devicesOf } from '../../../home/home.ts';
import type { Settings } from '../../../home/settings.ts';
import { html, svg } from '../../../ui/html.ts';
import { valueAt, withValue } from '../fields/paths.ts';
import type { Handle } from './handle.ts';
import { gripSvg } from './mode.ts';
import type { PlanWork } from './mode.ts';

/** With three places the numbers can be worked out. One of more that is so far off, in metres, is probably wrong. */
const ENOUGH = 3, OFF = 0.5;
const KEY = 'robot stands';

export class RobotMap {
  private readonly plan: PlanWork;
  /** The robot that is lined up, by its path, and where somebody says it stands. */
  private path = '';
  private stands: Point | undefined;
  private pairs: Pair[] = [];

  constructor(plan: PlanWork) {
    this.plan = plan;
  }

  clear() {
    this.path = '';
    this.stands = undefined;
    this.pairs = [];
  }

  private get vacuum() { return valueAt(this.plan.draft, this.path) as Vacuum; }
  /** Where the robot says that it is on its own map. The home has its module, which the settings only name. */
  private placeOf({ id }: Vacuum): Point | undefined {
    const vacuum = devicesOf(this.plan.home, 'vacuum').find((one) => one.id === id);
    const track = vacuum && moduleOf(vacuum).track(vacuum), state = track && stateObj(this.plan.hass, track.entity);
    const place = state && track.read(state);
    return place ? [place.x, place.y] : undefined;
  }

  handles(): Handle[] {
    const { stands } = this;
    // Where it stands is no setting. It only leads to one.
    return stands ? [{ key: KEY, at: stands, moved: (settings: Settings, [x, y]) => {
      this.stands = [Math.round(x), Math.round(y)];
      return settings;
    } }] : [];
  }
  svg(size: number) {
    const { stands, pairs } = this;
    return svg`${pairs.map(([, [x, y]]) => svg`<circle class="known" cx=${x} cy=${y} r=${size * 0.2}></circle>`)}${
      stands ? gripSvg({ key: KEY, at: stands }, size, say('Where the robot stands now'), { look: 'robot', tap: '' }) : ''}`;
  }

  act({ do: what, at }: DOMStringMap) {
    if (what === 'robot-start' && at) {
      const { view: [x, y, w, h] } = this.plan.draft.plan!.floors[this.plan.floor]!;
      this.clear();
      this.path = at;
      this.stands = [Math.round(x + w / 2), Math.round(y + h / 2)];
    } else if (what === 'robot-here') {
      const place = this.placeOf(this.vacuum);
      if (!place || !this.stands) return true;
      this.pairs = [...this.pairs, [place, this.stands]];
      const { matrix } = fitMatrix(this.pairs) ?? {};
      if (matrix) this.plan.change(withValue(this.plan.draft, `${this.path}/map`, { ...this.vacuum.map, matrix }));
    } else if (what === 'robot-end') this.clear();
    else return false;
    return true;
  }

  html(device: NonNullable<Settings['devices']>[number], path: string) {
    const vacuum = device as unknown as Vacuum, place = this.placeOf(vacuum), { pairs, plan: { unitsPerMetre } } = this;
    if (!place) return '';
    if (this.path !== path) return html`<details><summary>${say('Where its own map lies on the plan')}</summary>
      <p>${say('The robot says where it is. Tell the plan where that is, in three places far from each other, and it draws the robot and its track.')}</p>
      <nav class="btns"><button class="btn" data-do="robot-start" data-at=${path}>${say('Line it up')}</button></nav></details>`;
    const off = Math.max(0, ...fitMatrix(pairs)?.off ?? []) / unitsPerMetre;
    return html`<section class="offer"><p>${say('Drag the green circle to where the robot stands now, and press the button.')}
        ${say('Then send it somewhere else, and do it again.')}</p>
      <p>${sayCount(pairs.length, '{n} place so far|{n} places so far')}${pairs.length < ENOUGH ? '' : `. ${say(this.vacuum.map && off < OFF ? 'That fits.'
        : 'These don’t fit together: one is wrong, or they are on one line.')}`}</p>
      <nav class="btns"><button class="btn" data-do="robot-here">${say('It stands here now')}</button><button class="btn" data-do="robot-end">${
        say('Done [button]')}</button></nav></section>`;
  }
}
