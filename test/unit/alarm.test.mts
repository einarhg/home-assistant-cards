// When the alarm rings next, and where the home is in its week.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { weekMoment } from '../../src/core/time.ts';
import { exampleHome } from '../example.mts';
import { AlarmControl, nextRing } from '../../src/features/alarm/alarm.ts';

const [FRIDAY, SATURDAY, SUNDAY] = [4, 5, 6];
const at = (hours: number, minutes = 0) => 60 * hours + minutes;
const clock = (time: number | null, on = true) => ({ at: time, on });

test('one time for every day: later today, or tomorrow once it has rung', () => {
  assert.deepEqual(nextRing([clock(at(7))], { day: SATURDAY, minutes: at(6, 59) }), { days: 0, at: at(7) });
  assert.deepEqual(nextRing([clock(at(7))], { day: SATURDAY, minutes: at(7) }), { days: 1, at: at(7) });
  assert.equal(nextRing([clock(at(7), false)], { day: SATURDAY, minutes: 0 }), null);
  assert.equal(nextRing([clock(null)], { day: SATURDAY, minutes: 0 }), null);
});

test('weekdays and the weekend each have their own time, and either can be off', () => {
  const both = [clock(at(6, 30)), clock(at(9))];
  assert.deepEqual(nextRing(both, { day: FRIDAY, minutes: at(5) }), { days: 0, at: at(6, 30) });
  assert.deepEqual(nextRing(both, { day: FRIDAY, minutes: at(22) }), { days: 1, at: at(9) });
  assert.deepEqual(nextRing(both, { day: SUNDAY, minutes: at(10) }), { days: 1, at: at(6, 30) });
  assert.deepEqual(nextRing([both[0]!, clock(at(9), false)], { day: FRIDAY, minutes: at(22) }), { days: 3, at: at(6, 30) });
  // Only at the weekend, and it has just rung on Sunday: six days.
  assert.deepEqual(nextRing([clock(at(6, 30), false), both[1]!], { day: SUNDAY, minutes: at(9) }), { days: 6, at: at(9) });
});

test('the day and the time are those where the home is', () => {
  const late = Date.parse('2026-12-20T23:30:00Z'); // a Sunday
  assert.deepEqual(weekMoment({ timeZone: 'UTC' }, late), { day: SUNDAY, minutes: at(23, 30) });
  assert.deepEqual(weekMoment({ timeZone: 'Europe/Paris' }, late), { day: 0, minutes: at(0, 30) });
  assert.deepEqual(weekMoment({ timeZone: 'America/New_York' }, late), { day: SUNDAY, minutes: at(18, 30) });
});

test('the last clock edit must succeed before arming, and switching off or leaving cancels it', async () => {
  const home = exampleHome(), alarm = home.rooms.find((room) => room.alarm)!.alarm!;
  for (const choice of ['arm', 'refuse', 'off', 'leave', 'refuse switch']) {
    const calls: unknown[] = [], notices: string[] = [];
    let reply!: (ok: boolean) => void;
    const control = new AlarmControl({
      home, hass: { states: { [alarm.time]: { state: '07:00:00' }, [alarm.active]: { state: 'off' } } },
      redraw() {}, toast(text) { notices.push(text); },
      async call(_, service, data) {
        calls.push(data.time ?? service);
        if (service === 'set_datetime') return new Promise<boolean>((done) => { reply = done; });
        return choice !== 'refuse switch';
      },
    });
    const first = control.move(alarm, 0, 5), next = control.move(alarm, 0, 5);
    assert.deepEqual(calls, ['07:05:00']);
    if (choice === 'leave') control.cancel();
    if (choice === 'off') control.toggle(alarm, 0);
    reply(false);
    await first;
    if (choice !== 'leave') {
      assert.deepEqual(calls, ['07:05:00', '07:10:00']);
      reply(choice !== 'refuse');
    }
    await next;
    assert.equal(calls.includes('turn_on'), choice === 'arm' || choice === 'refuse switch');
    assert.equal(control.read(alarm).clocks[0]?.on, choice === 'arm');
    assert.equal(notices.length, choice === 'refuse switch' ? 1 : 0);
    if (choice === 'leave') assert.equal(calls.length, 1);
  }
});
