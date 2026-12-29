// What the buttons of an appliance are taken for, and when they may be pressed: a button does what its name says, and only at a good moment.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { general } from '../../src/devices/appliance/general.ts';
import { homeConnect } from '../../src/devices/appliance/home-connect.ts';
import { offerOf } from '../../src/devices/appliance/index.ts';
import type { Appliance, Press } from '../../src/devices/appliance/index.ts';
import { rolesIn } from '../../src/devices/facts.ts';
import type { DeviceFacts, EntityFacts } from '../../src/devices/facts.ts';

type Named = string | [id: string, about: Partial<EntityFacts>];
const washer = (...ids: Named[]): DeviceFacts => ({
  name: 'Utility washer', entities: ids.map((one) => (typeof one === 'string' ? { id: one, platform: '' } : { id: one[0], platform: '', ...one[1] })),
});
const roles = (...ids: Named[]) => rolesIn(general.roles, washer(...ids));

test('Restart is never Start, whatever else there is', () => {
  const restart: Named = ['button.utility_washer_restart', { detail: true }];
  assert.deepEqual(roles(restart, 'button.utility_washer_program_start').found, { start: 'button.utility_washer_program_start' });
  assert.deepEqual(roles(restart), { found: {}, unsure: [] });
  assert.deepEqual(roles('button.utility_washer_restart').found, {}, 'also when Home Assistant doesn’t call it a detail');
  assert.deepEqual(roles(['button.utility_washer_start', { deviceClass: 'restart' }]), { found: {}, unsure: [] });
});

test('what only ends like a command isn’t taken for it, and somebody is asked', () => {
  for (const name of ['autostart', 'unpause', 'nonstop']) assert.deepEqual(roles(`button.utility_washer_${name}`), { found: {}, unsure: [] }, name);
  for (const id of ['button.utility_washer_delayed_start', 'button.utility_washer_child_lock_stop', 'switch.utility_washer_low_power']) assert.deepEqual(roles(id), { found: {}, unsure: [id] });
});

test('of two that fit equally well none is taken, and one that fits wins over one that nearly does', () => {
  const two = ['button.washer_start', 'button.dryer_start'];
  assert.deepEqual([roles(...two).found, roles(...two).unsure.sort()], [{}, two.sort()]);
  assert.deepEqual(roles('button.utility_washer_start', 'button.utility_washer_delayed_start'), { found: { start: 'button.utility_washer_start' }, unsure: [] });
});

test('the usual names are found, whatever the device is called in Home Assistant, in its language or by a module', () => {
  const usual = { start: 'button.w_start', pause: 'button.w_pause', stop: 'button.w_stop', power: 'switch.w_power', time_left: 'sensor.w_remaining_time' };
  assert.deepEqual(roles(...Object.values(usual)).found, usual);
  assert.deepEqual(roles('button.washer_remote_start', 'button.washer_cancel_program', 'sensor.energy').found, { start: 'button.washer_remote_start', stop: 'button.washer_cancel_program' });
  assert.deepEqual(roles(['button.maschine_starten', { key: 'start' }], 'sensor.maschine_x').found, { start: 'button.maschine_starten' });
  assert.deepEqual(rolesIn(homeConnect.roles, washer('button.w_start', 'button.w_pause', 'button.w_abort', 'switch.w_power')).found,
    { start: 'button.w_start', pause: 'button.w_pause', stop: 'button.w_abort', power: 'switch.w_power' });
});

const machine = (more: Partial<Appliance> = {}): Appliance => ({
  id: 'w', kind: 'appliance', type: 'washer', name: 'Washer', entity: 'sensor.w', entities: { start: 'button.start', pause: 'button.pause', stop: 'button.stop', power: 'switch.w' }, ...more,
});
const at = (state: string, others: Record<string, string> = {}, attributes = {}) => ({ states: Object.fromEntries(
  Object.entries({ 'sensor.w': state, 'button.start': 'unknown', 'button.pause': 'unknown', 'button.stop': 'unknown', 'button.both': 'unknown', 'switch.w': 'on', ...others })
    .map(([id, state]) => [id, { state, attributes: id === 'sensor.w' ? attributes : {} }])) });
/** What it offers: "start", or "start twice" when it takes a second tap. */
const offers = (hass: ReturnType<typeof at>, one = machine()) => (['power', 'start', 'pause', 'stop'] as const).flatMap((press) => {
  const offer = offerOf(hass, one, press);
  return offer ? [`${press}${offer.to ? ` ${offer.to}` : ''}${offer.twice ? ' twice' : ''}${offer.away ? ' away' : ''}`] : [];
}).join(', ');

test('an appliance is asked only for what is right now, and for nothing while nobody knows how it is', () => {
  const now = {
    ready: 'power off, start, stop twice', finished: 'power off, start, stop twice', running: 'pause, stop twice', paused: 'start, stop twice',
    delayed_start: 'pause, stop twice', attention_required: 'start twice, pause, stop twice', error: 'power off twice, stop twice',
    wrinkle_prevent: 'start twice, stop twice', unavailable: '', unknown: '',
  };
  assert.deepEqual(Object.fromEntries(Object.keys(now).map((state) => [state, offers(at(state))])), now);
  assert.equal(offers(at('off', { 'switch.w': 'off' })), 'power on');
  assert.equal(offers(at('unavailable', { 'switch.w': 'off' })), 'power on', 'its switch says that it is off');
  assert.equal(offers(at('running', { 'switch.w': 'off' })), '', 'it can’t be both');
  assert.equal(offers(at('ready', { 'button.start': 'unavailable' })), 'power off, start away, stop twice');
  assert.equal(offers(at('ready', { 'switch.w': 'unknown' })), 'start, stop twice', 'nobody knows what a tap on its switch would do');
});

test('the switch is told what its button says, and one that uses little power may still be at work', () => {
  const sends = (hass: ReturnType<typeof at>, press: Press, one = machine()) => offerOf(hass, one, press)?.call;
  assert.deepEqual(sends(at('ready'), 'power'), ['switch', 'turn_off', { entity_id: 'switch.w' }]);
  assert.deepEqual(sends(at('off', { 'switch.w': 'off' }), 'power'), ['switch', 'turn_on', { entity_id: 'switch.w' }]);
  assert.equal(offers(at('2', {}, { unit_of_measurement: 'W' }), machine({ entities: { power: 'switch.w' } })), 'power off twice');
});

test('one button for start and pause does what the state says, and nothing without a state', () => {
  const both = machine({ entities: { start_pause: 'button.both' } });
  assert.deepEqual(roles('button.utility_washer_start_pause').found, { start_pause: 'button.utility_washer_start_pause' });
  const now = { ready: 'start', finished: 'start', paused: 'start', running: 'pause', delayed_start: '', attention_required: '', error: '', wrinkle_prevent: '', unavailable: '' };
  assert.deepEqual(Object.fromEntries(Object.keys(now).map((state) => [state, offers(at(state, { 'switch.w': 'on' }), both)])), now);
  assert.deepEqual(offerOf(at('running'), both, 'pause')?.call, ['button', 'press', { entity_id: 'button.both' }]);
});
