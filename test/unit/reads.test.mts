import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { HassStates } from '../../src/core/ha.ts';
import { Reads } from '../../src/core/reads.ts';

const states = { 'light.a': { state: 'on' }, 'sensor.b': { state: '3' }, 'sensor.c': { state: '4' } };
type Hass = HassStates & { locale?: object };
const hass: Hass = { states, locale: { language: 'en' } };

test('only what was read counts, by which object it is', () => {
  const reads = new Reads(hass);
  assert.equal(reads.noted.states!['light.a'], states['light.a']);
  assert.equal(reads.noted.states!['light.gone'], undefined);
  assert.ok(reads.same({ ...hass, states: { ...states, 'sensor.b': { state: '5' } } }), 'nobody read it');
  assert.ok(!reads.same({ ...hass, states: { ...states, 'light.a': { state: 'on' } } }), 'it was written anew');
  assert.ok(!reads.same({ ...hass, states: { ...states, 'light.gone': { state: 'off' } } }), 'it is there now');
  assert.ok(!reads.same({ ...hass, states: { 'sensor.b': states['sensor.b'] } }), 'it is gone');
  assert.ok(!reads.same({ ...hass, locale: { language: 'is' } }), 'something else is different');
  assert.ok(!reads.same({ states }), 'something else is gone');
  assert.ok(!reads.same({}), 'there are no states');
});

test('whoever asks whether an entity is there, or goes through all of them, has read that', () => {
  const asked = new Reads(hass), listed = new Reads(hass), through = new Reads(hass);
  assert.ok('light.a' in asked.noted.states!);
  assert.ok(!asked.same({ ...hass, states: { ...states, 'light.a': { state: 'off' } } }));
  assert.equal(Object.keys(listed.noted.states!).length, 3);
  assert.ok(listed.same({ ...hass, states: { ...states, 'light.a': { state: 'off' } } }), 'it only read which there are');
  assert.ok(!listed.same({ ...hass, states: { ...states, 'light.new': { state: 'on' } } }), 'there is one more');
  assert.ok(!listed.same({ ...hass, states: { 'light.a': states['light.a'], 'sensor.b': states['sensor.b'], 'sensor.d': { state: '4' } } }), 'another one');
  assert.equal(Object.values(through.noted.states!).filter((state) => state?.state === 'on').length, 1);
  assert.ok(!through.same({ ...hass, states: { ...states, 'light.a': { state: 'off' } } }), 'it read each of them');
});
