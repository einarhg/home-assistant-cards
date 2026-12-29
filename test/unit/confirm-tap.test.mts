// Two taps: the second one only confirms what the first one meant. Whoever armed "off" must not switch something on, because somebody else was faster.

import assert from 'node:assert/strict';
import test from 'node:test';
import { offerOf } from '../../src/devices/appliance/index.ts';
import type { Appliance } from '../../src/devices/appliance/index.ts';
import { VacuumControl } from '../../src/devices/vacuum/index.ts';
import { runAction } from '../../src/features/actions/actions.ts';
import { DeviceControls } from '../../src/features/device-list/actions.ts';
import { deviceSections } from '../../src/features/device-list/rows.ts';
import { Laundry } from '../../src/features/laundry/controller.ts';
import { readHome } from '../../src/home/home.ts';
import { armedKey, ConfirmTap } from '../../src/ui/confirm-tap.ts';

const is = (state: string, attributes: object = {}) => ({ state, attributes });
type States = Record<string, ReturnType<typeof is>>;
/** A card with these devices, and what it sends. */
function cardWith(states: States, ...devices: object[]) {
  const sent: string[] = [], home = readHome({ version: 2, rooms: {}, devices } as never).home!;
  const card = Object.assign(new EventTarget(), {
    home, hass: { states }, shadowRoot: new EventTarget(), isConnected: true, redraw() {}, toast() {}, report: () => Promise.resolve(),
    call: (domain: string, service: string, data: { entity_id: string }) => { sent.push(`${domain}.${service} ${data.entity_id}`); return Promise.resolve(true); },
  });
  return { card: card as never, home, sent };
}

test('a button that was armed for something else sends nothing, also when one tap would do by now, and then starts anew', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const confirm = new ConfirmTap(() => {});
  assert.deepEqual([confirm.go('pump', 'off', true), confirm.armed], [false, armedKey('pump', 'off')]);
  assert.deepEqual([confirm.go('pump', 'on', true), confirm.armed], [false, null], 'not even armed for the opposite');
  assert.deepEqual([confirm.go('pump', 'on', true), confirm.go('pump', 'on', true)], [false, true]);
  confirm.go('night', 'start', true);
  assert.deepEqual([confirm.go('night', 'stop', false), confirm.go('night', 'stop', false)], [false, true]);
  confirm.go('night', 'start', true);
  t.mock.timers.tick(3001);
  assert.equal(confirm.go('night', 'stop', false), true, 'later it is a tap of its own');
  confirm.go('night', 'start', true);
  assert.equal(confirm.go('other', 'stop', false), true, 'another button is none of its business');
});

test('a switch that somebody else turned over between two taps isn’t turned back, and one that went away waits for nothing', () => {
  const states: States = { 'sensor.c': is('charging'), 'switch.c': is('on') };
  const { card, home, sent } = cardWith(states, { id: 'c', kind: 'other', entity: 'sensor.c', controls: { charging: 'switch.c' } });
  const controls = new DeviceControls(card, new ConfirmTap(() => {}));
  /** Taps on it as it is drawn now, and says how that was. */
  const tap = () => {
    const drawn = JSON.stringify(deviceSections({ states } as never, home.devices, controls.look)), to = /"data-to":"(\w+)"/.exec(drawn)?.[1];
    if (to) controls.tap({ act: 'set', id: 'c', set: 'charging', to });
    return `${to ?? 'nothing'}${drawn.includes('Tap again:') ? ' waits' : ''}`;
  };
  assert.equal(tap(), 'off');
  states['switch.c'] = is('off');
  assert.deepEqual([tap(), sent], ['on', []], 'it no longer waits, and this was the second tap for “off”');
  assert.deepEqual([tap(), tap(), sent.splice(0)], ['on', 'on waits', ['switch.turn_on switch.c']]);
  states['switch.c'] = is('on');
  tap();
  states['switch.c'] = is('unavailable');
  assert.equal(tap(), 'nothing');
  states['switch.c'] = is('on');
  assert.deepEqual([tap(), sent], ['off', []], 'the first tap was long ago for whoever sees it come back');
  assert.deepEqual([tap(), tap(), sent.splice(0)], ['off', 'off waits', ['switch.turn_off switch.c']]);
  states['switch.c'] = is('on');
  tap();
  for (const now of ['off', 'on']) {
    states['switch.c'] = is(now);
    void controls.look;
  }
  assert.deepEqual([tap(), sent], ['off', []], 'off and on again in between: it no longer waits');
});

test('a button waits for its very command: when the settings put another one behind the same name, it starts anew', () => {
  const states: States = { 'sensor.s': is('ready'), 'button.a': is('unknown'), 'button.b': is('unknown') }, about = { id: 's', kind: 'other', entity: 'sensor.s' };
  const { card, sent } = cardWith(states, { ...about, entities: { start: 'button.a' } }), confirm = new ConfirmTap(() => {}), controls = new DeviceControls(card, confirm);
  const press = () => controls.tap({ act: 'press', id: 's', button: 'start' }), says = () => {
    const { home, hass } = card as { home: ReturnType<typeof cardWith>['home']; hass: never };
    return JSON.stringify(deviceSections(hass, home.devices, controls.look)).includes('Tap again:');
  };
  press();
  assert.equal(says(), true);
  (card as { home: unknown }).home = cardWith(states, { ...about, entities: { start: 'button.b' } }).home;
  assert.equal(says(), false);
  press();
  assert.deepEqual(sent, []);
  press();
  press();
  assert.deepEqual(sent, ['button.press button.b']);
});

test('the power button of a washer never turns it on with the second tap that was to turn it off', () => {
  const states: States = { 'sensor.w': is('error'), 'switch.w': is('on') };
  const { card, home, sent } = cardWith(states, { id: 'w', kind: 'appliance', type: 'washer', entity: 'sensor.w', entities: { power: 'switch.w' } });
  const washer = home.devices[0] as Appliance, laundry = new Laundry(card, washer);
  const tap = () => { const to = offerOf({ states } as never, washer, 'power')?.to; laundry.action({ a: 'wpower', w: 'w', to }); return to; };
  assert.equal(tap(), 'off');
  states['switch.w'] = is('off');
  assert.deepEqual([tap(), sent], ['on', []]);
  tap();
  states['switch.w'] = is('on');
  sent.length = 0;
  assert.deepEqual([tap(), tap(), sent], ['off', 'off', ['switch.turn_off switch.w']]);
});

test('a script or a robot that somebody else started between two taps isn’t stopped, and a switch isn’t turned back', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const can = { supported_features: 0x201F | 0x2000 }, states: States = { 'script.night': is('off'), 'switch.pump': is('on'), 'vacuum.v': is('docked', can) };
  const { card, home, sent } = cardWith(states, { id: 'v', kind: 'vacuum', name: 'Dusty', entity: 'vacuum.v' }), confirm = new ConfirmTap(() => {});
  const press = (run: string) => { runAction(card, { key: run, run, name: 'One', confirm: true, show: [] } as never, confirm); return sent.splice(0); };
  assert.deepEqual(press('script.night'), []);
  states['script.night'] = is('on');
  assert.deepEqual([press('script.night'), press('script.night')], [[], ['script.turn_off script.night']]);
  assert.deepEqual(press('switch.pump'), []);
  states['switch.pump'] = is('off');
  assert.deepEqual([press('switch.pump'), press('switch.pump'), press('switch.pump')], [[], [], ['switch.turn_on switch.pump']]);
  const control = new VacuumControl(card), robot = home.devices[0] as never;
  void control.toggle(robot, [], confirm);
  states['vacuum.v'] = is('cleaning', can);
  void control.toggle(robot, [], confirm);
  assert.deepEqual(sent, [], 'and not sent home');
  void control.toggle(robot, [], confirm);
  assert.deepEqual(sent, ['vacuum.return_to_base vacuum.v']);
});
