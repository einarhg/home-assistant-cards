// What a tap on one of the home's buttons does, the same on every card.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runAction } from '../../src/features/actions/actions.ts';
import { ConfirmTap } from '../../src/ui/confirm-tap.ts';
import { exampleHome } from '../example.mts';

/** Taps a button so many times while what it runs is in this state. What is sent and said. */
async function tap(run: string, state: string, { confirm = false, times = 1 } = {}) {
  const sent: string[] = [], said: string[] = [];
  const card = {
    home: exampleHome(), hass: { states: { [run]: { state } } }, toast(text: string) { said.push(text); }, redraw() {},
    async call(domain: string, service: string) { sent.push(`${domain}.${service}`); return true; },
    async report(request: PromiseLike<boolean>, message: string) { if (await request) said.push(message); },
  };
  const armed = new ConfirmTap(() => {});
  for (let n = 0; n < times; n++) runAction(card, { run, key: run, name: 'Goodnight', message: 'Sleep well', show: [], confirm }, armed);
  armed.clear();
  await new Promise((done) => { setImmediate(done); });
  return [sent, said];
}

test('a button runs its script, and stops it while it runs', async () => {
  assert.deepEqual(await tap('script.demo_goodnight', 'off'), [['script.turn_on'], ['Sleep well']]);
  assert.deepEqual(await tap('script.demo_goodnight', 'on'), [['script.turn_off'], ['Stopped']]);
});

test('a button that needs a second tap waits for it, except to stop its script', async () => {
  assert.deepEqual(await tap('script.demo_goodnight', 'off', { confirm: true }), [[], ['Tap again: Goodnight']]);
  assert.deepEqual(await tap('script.demo_goodnight', 'off', { confirm: true, times: 2 }), [['script.turn_on'], ['Tap again: Goodnight', 'Sleep well']]);
  assert.deepEqual(await tap('script.demo_goodnight', 'on', { confirm: true }), [['script.turn_off'], ['Stopped']]);
});

test('a switch goes on and off, and what is only there to be pressed is pressed', async () => {
  assert.deepEqual(await tap('switch.fountain', 'off'), [['switch.turn_on'], ['Sleep well']]);
  assert.deepEqual(await tap('switch.fountain', 'on'), [['switch.turn_off'], ['Turned off']]);
  assert.deepEqual(await tap('button.gate', 'unknown'), [['button.press'], ['Sleep well']]);
  assert.deepEqual(await tap('scene.away', '2026-12-20T10:00:00Z'), [['scene.turn_on'], ['Sleep well']]);
});
