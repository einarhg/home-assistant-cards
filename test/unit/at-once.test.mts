// What a command changes shows before the device says so (features/at-once), and only as long as nobody knows better.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Pending } from '../../src/core/pending.ts';
import { modeAfter, modeCall } from '../../src/devices/climate/thermostat.ts';
import { lightCall, lightsAfter, switchLights } from '../../src/devices/light/lights.ts';
import { sceneCall, sceneOf } from '../../src/devices/light/scenes.ts';
import { AtOnce } from '../../src/features/at-once/at-once.ts';

const home = () => ({ states: {
  'light.room': { state: 'on', attributes: { entity_id: ['light.a', 'light.b'], brightness: 128 } },
  'light.a': { state: 'on', attributes: { brightness: 100 } },
  'light.b': { state: 'on', attributes: { brightness: 156 } },
  'light.gone': { state: 'unavailable', attributes: {} },
  'switch.tree': { state: 'off', attributes: {} },
  'climate.room': { state: 'heat', attributes: { hvac_action: 'heating' } },
} as Record<string, { state: string; attributes: Record<string, unknown> }> });
/** A card that counts how often it was drawn, with something that takes or refuses commands. */
const card = () => ({ isConnected: true, drawn: 0, redraw() { this.drawn++; } });
const taken = Promise.resolve(true);

test('a command says itself what will be different', () => {
  const hass = home(), ids = (changes: { id: string }[]) => changes.map(({ id }) => id).sort();
  assert.deepEqual(ids(lightsAfter(hass, switchLights('off', ['light.room', 'switch.tree']))), ['light.a', 'light.b', 'light.room', 'switch.tree']);
  assert.deepEqual(lightsAfter(hass, lightCall('light.a', { brightness: 40 })), [{ id: 'light.a', state: 'on', attributes: { brightness: 102 } }]);
  assert.deepEqual(lightsAfter(hass, switchLights('toggle', 'light.a')), []);
  assert.deepEqual(lightsAfter(hass, ['homeassistant', 'turn_on', { entity_id: 'cover.blind' }]), []);
  assert.deepEqual(modeAfter(modeCall('climate.room', 'off')), [{ id: 'climate.room', state: 'off', attributes: { hvac_action: 'off' } }]);
  assert.equal(sceneOf(sceneCall('scene.evening')), 'scene.evening');
  assert.equal(sceneOf(switchLights('on', 'light.a')), undefined);
});

test('a device is as it was told to be until it says something new', () => {
  const hass = home(), pending = new Pending();
  assert.equal(pending.over(hass), hass); // nothing is on its way
  pending.expect(hass, 'light.a', 'on', { brightness: 255 });
  assert.equal(pending.over(hass)!.states!['light.a']!.attributes!.brightness, 255);
  assert.equal(pending.over(hass)!.states!['light.b'], hass.states['light.b']);
  // It is on already, so only a new word from it counts.
  const later = { states: { ...hass.states, 'light.a': { state: 'on', attributes: { brightness: 250 } } } };
  assert.equal(pending.over(later), later);
});

test('a lamp that was turned off here comes back as bright as it was, and one that is offline stays so', () => {
  const at = new AtOnce(card()), hass = home();
  at.sent(hass, switchLights('off', ['light.a', 'light.gone']), taken);
  assert.equal(at.over(hass)!.states!['light.a']!.state, 'off');
  assert.equal(at.over(hass)!.states!['light.gone']!.state, 'unavailable');
  const off = { states: { ...hass.states, 'light.a': { state: 'off', attributes: { brightness: null } } } };
  assert.equal(at.over(off), off);
  at.sent(off, switchLights('on', 'light.a'), taken);
  assert.deepEqual(at.over(off)!.states!['light.a'], { state: 'on', attributes: { brightness: 100 } });
  assert.ok(at.fresh('light.a') && !at.fresh('light.b'));
  at.forget();
});

test('a refused command is taken back, and leaves a later one alone', async () => {
  const drawn = card(), at = new AtOnce(drawn), hass = home();
  at.sent(hass, switchLights('off', 'light.a'), Promise.resolve(false));
  await new Promise((done) => { setImmediate(done); });
  assert.equal(at.over(hass), hass);
  assert.equal(drawn.drawn, 2);
  let refuse = (_took: boolean) => {};
  at.sent(hass, switchLights('off', 'light.a'), new Promise((done) => { refuse = done; }));
  at.sent(hass, lightCall('light.a', { brightness: 80 }), taken);
  refuse(false);
  await new Promise((done) => { setImmediate(done); });
  assert.equal(at.over(hass)!.states!['light.a']!.attributes!.brightness, 204);
  at.forget();
});
