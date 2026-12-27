// The page of the room's alarm: a clock for every day, or one for the weekdays and one for the weekend, and what it does then.

import { say } from '../../core/say.ts';
import { durationText } from '../../core/time.ts';
import type { AlarmControl, Amount, Does } from '../../features/alarm/alarm.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { levelBarHtml } from '../../ui/level-bar.ts';

export type AlarmNow = ReturnType<AlarmControl['read']>;
type Clock = AlarmNow['clocks'][number];

/** So many minutes a tap moves the alarm. */
const STEPS = [60, 5];

function stepsHtml({ offline }: Clock, index: number) {
  const step = (by: number) => {
    const much = durationText(by * 60000);
    const button = (way: 1 | -1, icon: string, label: string) => html`<button class="btn round${offline ? ' dis' : ''}" data-act="alarm-move" data-k=${index}
      data-by=${way * by} aria-label=${label}>${haIcon(icon)}</button>`;
    return html`<div class="al-step">${button(-1, 'mdi:minus', say('{time} earlier', { time: much }))}<span>${much}</span>${
      button(1, 'mdi:plus', say('{time} later', { time: much }))}</div>`;
  };
  return html`<div class="al-steps">${STEPS.map(step)}</div>`;
}

/** One clock: its time, its steps, and its switch, which says which days it is for when there are two. */
function clockCard(clock: Clock, index: number, days: string, timeHtml: (time: string) => Html) {
  const { on, offline, time } = clock;
  const now = say(offline ? 'Offline' : on ? 'On' : 'Off');
  const says = days ? html`${days}<small>${now}</small>` : offline ? now : say(on ? 'Alarm on' : 'Alarm off');
  return html`<div class="al-c${on ? ' on' : ''}${days ? ' card' : ''}"><div class="al-t">${timeHtml(time)}</div>${stepsHtml(clock, index)}
    <button class="btn al-on${on ? ' on' : ''}${offline ? ' dis' : ''}" data-act="alarm" data-k=${index} aria-pressed=${on}>${
      haIcon(on ? 'mdi:alarm' : 'mdi:alarm-off')}<span>${says}</span></button></div>`;
}

/** What an amount says: "80%" or "10 min". */
export const amountText = (what: Amount, value: number) => (what === 'brightness' ? `${Math.round(value)}%` : durationText(value * 60000));

/** What it does when it rings. `covers`: what the room's curtains are called and look like. */
function doesHtml(alarm: AlarmNow, covers: { name: string; icon: string } | null) {
  const tile = (what: Does, icon: string, name: string) => {
    const now = alarm[what];
    return now && html`<button class="btn tile${now.on ? ' on' : ''}${now.offline ? ' dis' : ''}" data-act="alarm-does" data-k=${what} aria-pressed=${now.on}>${
      haIcon(icon)}<span>${name}</span><small>${say(now.offline ? 'Offline' : now.on ? 'On' : 'Off')}</small></button>`;
  };
  // Without the lights there is nothing to make brighter.
  const idle = alarm.lights && !alarm.lights.on;
  const bar = (what: Amount, icon: string, name: string) => {
    const now = alarm[what];
    return now && levelBarHtml({
      disabled: now.offline || !!idle, range: now.offline ? undefined : now,
      level: now.offline ? 0 : (100 * (now.value - now.lo)) / (now.hi - now.lo || 1), on: !now.offline && !idle, icon, name,
      value: now.offline ? say('Offline') : amountText(what, now.value), cls: now.offline || idle ? 'dis' : '', attrs: { 'data-alarm': what },
    });
  };
  const { name, icon } = covers ?? { name: say('Curtains'), icon: 'mdi:curtains' };
  const tiles = [tile('covers', icon, name), tile('lights', 'mdi:lightbulb-on-outline', say('Lights'))].filter(Boolean);
  const bars = [bar('brightness', 'mdi:brightness-6', say('Brightness')), bar('minutes', 'mdi:timer-sand', say('Duration'))].filter(Boolean);
  return tiles.length || bars.length ? html`<div class="al-does">${tiles.length ? html`<div class="al-tiles">${tiles}</div>` : ''}${bars}</div>` : '';
}

export function alarmPage(name: string, alarm: AlarmNow, covers: { name: string; icon: string } | null, timeHtml: (time: string) => Html) {
  const days = alarm.clocks.length > 1 ? [say('Weekdays'), say('Weekend')] : [''];
  const does = doesHtml(alarm, covers);
  // Moving the time of one that is off turns it on.
  const hint = alarm.clocks.some(({ on, offline }) => !on && !offline) ? say('Changing the time turns it on') : name;
  return html`<div class="alarm${does ? ' more' : ''}${alarm.clocks.length > 1 ? ' both' : ''}"><div class="lh"><b>${say('Alarm')}</b><span>${hint}</span></div>
    <div class="al-cs">${alarm.clocks.map((clock, index) => clockCard(clock, index, days[index] ?? '', timeHtml))}</div>${does}</div>`;
}
