// What the panel for one lamp shows: its bulbs, and what they have in common.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { HassState } from '../../src/core/ha.ts';
import { adjusted, bulbsOf, hueGap, lookOf } from '../../src/features/lights/adjusted.ts';

const light = (friendly_name: string, attributes: Record<string, unknown> = {}, state = 'on'): HassState =>
  ({ state, attributes: { friendly_name, supported_color_modes: ['color_temp', 'xy'], ...attributes } });
const white = (kelvin: number) => ({ color_mode: 'color_temp', color_temp_kelvin: kelvin, hs_color: [28, 40] });
const colour = (hue: number, strength: number) => ({ color_mode: 'xy', hs_color: [hue, strength] });
const home = (...lights: HassState[]) => ({ states: Object.fromEntries(lights.map((one, n) => [`light.b${n}`, one])) });
const names = (...friendly: string[]) => {
  const hass = home(...friendly.map((name) => light(name)));
  return bulbsOf(hass, Object.keys(hass.states)).map(({ name }) => name);
};

test('the bulbs of a lamp are called what tells them apart, in order', () => {
  assert.deepEqual(names('Kitchen spot 10', 'Kitchen spot 2', 'kitchen Spot 1'), ['1', '2', '10']);
  assert.deepEqual(names('Sofa lamp left', 'Sofa lamp right'), ['Left', 'Right']);
  assert.deepEqual(names('Globe', 'Globe 2'), ['Globe', 'Globe 2'], 'none is left without a name');
  assert.deepEqual(names('Window', 'Reading corner'), ['Reading corner', 'Window']);
  assert.deepEqual(names('Bulb', 'Bulb', 'Bulb'), ['1', '2', '3']);
});

test('one light has no bulbs to choose from, a light group has its own, and what Home Assistant doesn’t know is none', () => {
  const hass = home(light('Spot 1'), light('Spot 2'));
  assert.deepEqual(bulbsOf(hass, ['light.b0']), []);
  assert.deepEqual(bulbsOf(hass, ['light.b0', 'light.gone']), []);
  assert.deepEqual(bulbsOf(undefined, ['light.b0', 'light.b1']), []);
  const group = { states: { ...hass.states, 'light.group': light('Spots', { entity_id: ['light.b1', 'light.b0'] }) } };
  assert.deepEqual(bulbsOf(group, ['light.group']).map(({ id }) => id), ['light.b0', 'light.b1']);
});

test('lights have a white or a colour in common only while they agree on it', () => {
  const look = (...lights: HassState[]) => {
    const hass = home(...lights);
    return lookOf(hass, Object.keys(hass.states));
  };
  assert.deepEqual(look(light('a', white(2700)), light('b', white(2732))), { colour: false, kelvin: 2700 }, 'bulbs of two kinds round differently');
  assert.deepEqual(look(light('a', white(2700)), light('b', white(4000))), { colour: false, kelvin: undefined });
  assert.deepEqual(look(light('a', colour(358, 90)), light('b', colour(2, 86))), { colour: true, hue: 358, strength: 90 }, 'red is at both ends of the wheel');
  assert.deepEqual(look(light('a', colour(228, 85)), light('b', colour(5, 85))), { colour: true, hue: undefined, strength: 85 });
  assert.deepEqual(look(light('a', colour(228, 85)), light('b', white(2700))), { colour: true }, 'as the first one that is on');
  assert.deepEqual(look(light('a', colour(228, 85), 'off'), light('b', white(2700))), { colour: false, kelvin: 2700 }, 'one that is off has no say');
  assert.deepEqual(look(light('a', {}, 'off')), { colour: false });
  assert.deepEqual(look(light('a', { supported_color_modes: ['hs'] }, 'off')), { colour: true });
  assert.deepEqual([hueGap(350, 10), hueGap(10, 350), hueGap(90, 90)], [20, 20, 0]);
});

test('the panel is about all of a lamp until one of its bulbs is picked, and about a room as a whole', () => {
  const hass = home(light('Spot 1', { brightness: 51, ...white(2700), supported_features: 40 }), light('Spot 2', { brightness: 255, ...colour(228, 85) }),
    light('Spot 3', {}, 'unavailable'));
  const lamp = { name: 'Spots', lights: ['light.b0', 'light.b1', 'light.b2'] };
  const all = adjusted(hass, lamp)!;
  assert.deepEqual([all.pct, all.count, all.picked, all.bulbs.map(({ on, na }) => [on, !!na])], [60, 3, undefined, [[true, false], [true, false], [false, true]]]);
  const one = adjusted(hass, lamp, 'light.b0')!;
  assert.deepEqual([one.name, one.pct, one.count, one.look.kelvin], ['Spots', 20, 1, 2700]);
  assert.deepEqual(one.picked, { id: 'light.b0', name: '1', full: 'Spot 1', blinks: true });
  assert.equal(adjusted(hass, lamp, 'light.b1')!.picked!.blinks, false);
  assert.equal(adjusted(hass, lamp, 'light.elsewhere')!.picked, undefined);
  assert.deepEqual(adjusted(hass, { ...lamp, whole: true }, 'light.b0')!.bulbs, []);
  assert.equal(adjusted(hass, { name: 'Gone', lights: ['light.gone'] }), undefined);
});
