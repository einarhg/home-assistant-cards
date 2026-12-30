// What the weather, the sun and the wind mean for the picture behind the plan (src/features/floorplan/outside/). The pictures
// themselves have behaviour checks.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ForecastEntry } from '../../src/devices/weather.ts';
import { DAYLIGHT } from '../../src/features/floorplan/daylight.ts';
import { cloudPace } from '../../src/features/floorplan/outside/clouds.ts';
import { beatsOf, haste, layersOf, slant } from '../../src/features/floorplan/outside/falling.ts';
import { floorOf, glassOf, lookOf } from '../../src/features/floorplan/outside/look.ts';
import { REMEMBERED, snowColours, snowLying, trimWeather } from '../../src/features/floorplan/outside/lying.ts';
import type { Spell } from '../../src/features/floorplan/outside/lying.ts';
import { gliding } from '../../src/features/floorplan/outside/motion.ts';
import { FIELD, field } from '../../src/features/floorplan/outside/noise.ts';
import { readOutside } from '../../src/features/floorplan/outside/outside.ts';
import { wayTo } from '../../src/features/floorplan/outside/place.ts';
import { BEAT } from '../../src/ui/beat.ts';
import type { Way } from '../../src/features/floorplan/outside/place.ts';
import { PLAIN, thrownBack } from '../../src/features/floorplan/flooring.ts';
import { blend } from '../../src/ui/blend.ts';
import type { Rgb } from '../../src/ui/blend.ts';
import { rgbOf } from '../../src/ui/colors.ts';
import { skyColours, sunHeight } from '../../src/ui/sky.ts';

const HOUR = 3600e3, NOW = Date.parse('2026-12-17T12:00:00Z');
const weather = (state: string, attributes: Record<string, unknown> = {}) => ({ state, attributes });
const read = (state: string, attributes?: Record<string, unknown>, forecast: ForecastEntry[] = []) =>
  readOutside(weather('above_horizon', { elevation: 20, azimuth: 180 }), weather(state, attributes), forecast, NOW);
const hour = (hours: number, condition: string, precipitation = 0): ForecastEntry =>
  ({ datetime: new Date(NOW + hours * HOUR).toISOString(), condition, precipitation });

/** The wind on the screen, blowing to each side, and from a corner. */
const SIDES: Way[] = [[1, 0], [-1, 0], [0, 1], [0, -1], [Math.SQRT1_2, -Math.SQRT1_2]];
const falling = (kind: 'rain' | 'snow', speed: number, along: Way = [1, 0]) =>
  layersOf({ rain: 0, snow: 0, [kind]: 1, wind: { speed, from: 0 } }, along);

test('the wind counts the same in every unit, and a weather entity that says nothing about it has a breeze, or a gale where it is windy', () => {
  for (const [speed, unit] of [[20, 'm/s'], [72, 'km/h'], [44.74, 'mph'], [38.9, 'kn']] as const) {
    assert.ok(Math.abs(read('snowy', { wind_speed: speed, wind_speed_unit: unit }).wind.speed - 20) < 0.1, unit);
  }
  assert.ok(read('snowy').wind.speed < 5);
  assert.ok(read('windy').wind.speed > 10);
  assert.equal(read('rainy', { wind_speed: 0 }).wind.speed, 0, 'calm is an answer too');
});

test('a storm is never calm: the stronger the wind, the faster everything falls, whichever side it blows to', () => {
  for (const kind of ['rain', 'snow'] as const) for (const along of SIDES) {
    let before = falling(kind, 0, along);
    assert.ok(before.every(({ angle, squalls }) => !angle && !squalls), 'straight down without wind');
    for (let speed = 1; speed <= 40; speed++) {
      const now = falling(kind, speed, along);
      now.forEach((layer, n) => {
        const was = before[n]!;
        assert.ok(layer.pace > was.pace && layer.long >= was.long && layer.count > was.count && layer.squalls >= was.squalls, `${kind} at ${speed} m/s`);
        assert.ok(Math.abs(layer.angle) >= Math.abs(was.angle) - 1e-9 && Math.abs(layer.angle) < 90, `${kind} at ${speed} m/s falls ${layer.angle}° aside`);
      });
      before = now;
    }
  }
});

test('in a storm snow races sideways as streaks, where a breeze leaves flakes that sink', () => {
  const [calm, storm] = [falling('snow', 2), falling('snow', 22)];
  for (const [n, layer] of storm.entries()) {
    assert.ok(layer.pace > 7 * calm[n]!.pace, `${layer.pace} px/s after ${calm[n]!.pace}`);
    assert.ok(layer.angle > 75 && calm[n]!.angle < 35, `${layer.angle}° after ${calm[n]!.angle}°`);
    assert.ok(layer.long > 3 * layer.size && calm[n]!.long === calm[n]!.size, 'a streak, not a dot');
  }
  assert.ok(slant('rain', 22, [1, 0]) > 70 && slant('rain', 22, [1, 0]) < slant('snow', 22, [1, 0]), 'rain is heavier');
  assert.ok(haste('rain', 25) > 2);
  assert.ok(cloudPace(22) > 5 * cloudPace(5), 'clouds race too');
});

test('abstract weather keeps the wind and depth but separates the marks, even in sleet', () => {
  const outside = read('snowy-rainy', { wind_speed: 21, wind_speed_unit: 'm/s' });
  const classic = layersOf(outside, [1, 0]);
  const abstract = layersOf(outside, [1, 0], 'abstract');
  assert.deepEqual(abstract.map(({ kind }) => kind), ['rain', 'rain', 'snow', 'snow', 'snow']);
  for (const [n, layer] of abstract.entries()) {
    const old = classic[n]!;
    assert.equal(layer.angle, old.angle);
    assert.ok(layer.count < old.count && layer.pace > 0 && layer.pace < old.pace);
    assert.ok(layer.kind === 'snow' ? layer.long <= layer.size : layer.long > layer.size);
  }
  assert.deepEqual(layersOf(read('sunny'), [1, 0], 'abstract'), []);
});

test('subtle weather limits the speed and amount of rain and snow even in a storm', () => {
  const storm = read('snowy-rainy', { wind_speed: 24, wind_speed_unit: 'm/s' });
  const layers = layersOf(storm, [-1, 0], 'subtle');
  const normal = layersOf(storm, [-1, 0]);
  assert.equal(layers.length, 5);
  for (const [i, layer] of layers.entries()) {
    assert.equal(layer.angle, normal[i]!.angle);
    assert.ok(layer.pace > 0 && layer.pace < normal[i]!.pace && layer.count < normal[i]!.count);
    assert.ok(layer.kind === 'rain' ? layer.long > layer.size : layer.long === layer.size);
  }
});

test('it follows the wind to its side, and never climbs the screen', () => {
  assert.ok(slant('snow', 15, [1, 0]) > 0 && slant('snow', 15, [-1, 0]) < 0);
  assert.equal(slant('snow', 30, [0, 1]), 0, 'the wind blows down the screen, and so does the snow');
  for (const along of SIDES) assert.ok(Math.abs(slant('snow', 60, along)) <= 84);
  assert.ok(Math.abs(slant('snow', 20, [0, -1])) > 75, 'against the fall it is driven aside');
});

test('a compass bearing is a way on the screen, for a plan with its own north and for one that is turned', () => {
  const at = (bearing: number, north = 0, turned = false) => wayTo(bearing, { north, turned }).map((v) => Math.round(v) || 0);
  assert.deepEqual([at(0), at(90), at(180), at(270)], [[0, -1], [1, 0], [0, 1], [-1, 0]]);
  assert.deepEqual(at(0, 90), [1, 0]);
  assert.deepEqual([at(0, 0, true), at(90, 0, true)], [[-1, 0], [0, -1]], 'turned a quarter against the clock');
});

test('rain or snow in sight is the first within six hours, while it is still dry', () => {
  const later = [hour(1, 'cloudy'), hour(3, 'snowy', 0.4), hour(4, 'rainy', 2)];
  assert.deepEqual(read('cloudy', {}, later).ahead, { hours: 3, snow: true });
  assert.equal(read('snowy', {}, later).ahead, undefined, 'it falls already');
  assert.equal(read('cloudy', {}, [hour(-0.5, 'rainy', 1), hour(7, 'rainy', 1)]).ahead, undefined, 'gone, and too far away');
  assert.equal(read('cloudy', {}, [hour(2, 'cloudy', 0.1)]).ahead, undefined, 'a tenth of a millimetre is no rain');
  assert.deepEqual(read('cloudy', {}, [hour(2, 'cloudy', 0.8)]).ahead, { hours: 2, snow: false });
});

test('clouds are as many as the weather entity says, but it never rains from a clear sky', () => {
  assert.equal(read('partlycloudy', { cloud_coverage: 66.4 }).cover, 0.664);
  assert.ok(read('partlycloudy').cover > 0.2);
  assert.ok(read('rainy', { cloud_coverage: 10 }).cover > 0.8);
  assert.deepEqual([read('sunny').cover, read('unavailable').cover, readOutside(undefined, undefined, [], NOW).cover], [0, 0, 0]);
  assert.ok(readOutside(undefined, undefined, [], NOW).sun.height < -20, 'no sun is night');
});

test('snow gathers while it snows in the cold, and goes when it is above zero', () => {
  /** The weather for so many hours each, up to now. */
  const after = (...spells: [hours: number, condition: string, warmth: number][]) => {
    let at = NOW - spells.reduce((sum, [hours]) => sum + hours, 0) * HOUR;
    return snowLying(spells.map(([hours, condition, warmth]): Spell => {
      const spell = { at, condition, warmth };
      at += hours * HOUR;
      return spell;
    }), NOW);
  };
  assert.equal(after([48, 'cloudy', -5]), 0, 'frost alone brings none');
  assert.ok(after([1, 'snowy', -2]) >= 0.3, 'the first flakes show');
  assert.equal(after([8, 'snowy', -2]), 1);
  assert.ok(after([8, 'snowy', -2], [48, 'sunny', -4]) > 0.7, 'it lies for days in frost');
  assert.equal(after([8, 'snowy', -2], [12, 'cloudy', 4]), 0);
  assert.ok(after([8, 'snowy', -2], [3, 'rainy', 3]) < after([8, 'snowy', -2], [3, 'cloudy', 3]), 'rain takes it sooner');
  assert.equal(after([6, 'snowy', 4]), 0, 'it melts as it lands');
  assert.equal(snowLying([], NOW), 0);
});

test('snow that lies is white at every hour, not blue', () => {
  for (const day of [0, 0.25, 0.5, 0.75, 1]) {
    const { light, dark } = snowColours(day);
    for (const [name, colour] of Object.entries({ light, dark })) {
      const most = Math.max(...colour), tint = (most - Math.min(...colour)) / most;
      assert.ok(tint < 0.14, `${name} at ${day}: ${tint.toFixed(2)} from grey`);
    }
    assert.ok(Math.min(...light) > Math.max(...dark), `the hollows are darker at ${day}`);
  }
});

test('the sky has no steps: a little sun more is a little lighter', () => {
  for (let height = -40; height < 60; height += 0.5) {
    const [a, b] = [skyColours(height).flat(), skyColours(height + 0.5).flat()];
    assert.ok(a.every((v, i) => Math.abs(v - b[i]!) < 9), `at ${height}°`);
  }
  assert.deepEqual([sunHeight(undefined), sunHeight('unknown'), sunHeight('12.5')], [-30, -30, 12.5]);
  assert.deepEqual(blend([10, 20, 30], [200, 100, 50], 0).map(Math.round), [10, 20, 30]);
  assert.deepEqual(blend([10, 20, 30], [200, 100, 50], 1).map(Math.round), [200, 100, 50]);
});

test('glass is darker over a bright sky', () => {
  const at = (height: number) => glassOf(lookOf({ ...read('sunny'), sun: { height, from: 180 } }, 0));
  assert.ok(at(30) > at(0) && at(0) > at(-20));
});

test('a low sun makes the sky red, but not the floors', () => {
  const at = (height: number, weather = 'sunny') => lookOf({ ...read(weather), sun: { height, from: 180 } }, 0);
  const [, , horizon] = at(0).colours;
  assert.ok(horizon[0] > horizon[2], 'the horizon is red');
  for (const weather of ['sunny', 'cloudy', 'fog', 'snowy', 'lightning-rainy']) for (let height = -30; height <= 50; height += 1) {
    const [red, green, blue] = floorOf(at(height, weather), PLAIN);
    assert.ok(red <= green + 1 && green < blue, `${weather} at ${height}°: ${[red, green, blue].map(Math.round).join()}`);
  }
});

test('rooms get daylight from dawn on, the more the higher the sun is, and less of it through clouds, rain and fog', () => {
  const at = (height: number, weather = 'sunny') => lookOf({ ...read(weather), sun: { height, from: 180 } }, 0);
  const light = (height: number, weather?: string) => floorOf(at(height, weather), PLAIN).reduce((sum, v) => sum + v, 0);
  for (const height of [-30, -6]) assert.equal(at(height).daylight, 0, `${height}°`);
  assert.ok(at(-3).daylight > 0 && at(-3).daylight < at(2).daylight && at(2).daylight < 0.4, 'a little while the sun is low');
  assert.ok(at(2).daylight < at(15).daylight);
  assert.ok(at(15).daylight < at(25).daylight && at(25).daylight < at(45).daylight);
  assert.equal(at(50).daylight, 1);
  for (const weather of ['cloudy', 'rainy', 'fog']) assert.ok(at(45, weather).daylight < 0.8 * at(45).daylight, weather);
  assert.ok(light(45) > 0.9 * light(6), 'the floors themselves stay about as they are: the light lies on them');
});

test('daylight brings out the colour that a floor has, and in the dark it is like any other', () => {
  const at = (height: number) => lookOf({ ...read('sunny'), sun: { height, from: 180 } }, 0), walnut = rgbOf('#5a4636');
  assert.deepEqual(floorOf(at(3), walnut).map(Math.round), floorOf(at(3), PLAIN).map(Math.round));
  const [red, green, blue] = floorOf(at(50), walnut);
  assert.ok(red > green && green > blue, 'brown');
  const plain = floorOf(at(50), PLAIN);
  assert.ok(plain[0] < plain[2] && Math.max(...plain) < 130, 'a plain floor is slate, and no light grey');
  const [dark, light] = [thrownBack(walnut), thrownBack(rgbOf('#c4a27a'))];
  assert.ok(dark.every((v, n) => v > 0 && v < light[n]! && light[n]! <= 1), 'dark wood swallows more of the light');
});

test('less light outside is a darker room, whatever its floor: from sun to clouds to rain, and in the evening', () => {
  /** How light a floor is where so much of the sky's light gets: a sixth of it far from any window, and most of it beside one. */
  const lit = (share: number) => (weather: string, height: number, colour: Rgb) => {
    const look = lookOf({ ...read(weather), sun: { height, from: 180 } }, 0), back = thrownBack(colour);
    return floorOf(look, colour).reduce((sum, v, n) => sum + 255 - (255 - v) * (1 - share * look.daylight * (DAYLIGHT.shine + (1 - DAYLIGHT.shine) * back[n]!)), 0) / 3;
  };
  const far = lit(0.17), near = lit(0.8);
  for (const colour of [PLAIN, rgbOf('#44352a'), rgbOf('#d6d8d9')]) {
    for (const height of [3, 26, 49]) assert.ok(near('sunny', height, colour) > 1.15 * far('sunny', height, colour), `${colour} at ${height}°: the window shows`);
    const day = [-3, 3, 9, 20, 35, 49].map((height) => near('sunny', height, colour));
    assert.ok(day.every((v, n) => !n || v > day[n - 1]!), `${colour} beside a window, as the sun rises: ${day.map(Math.round).join()}`);
    for (const height of [26, 35, 49]) {
      const [sun, clouds, rain] = ['sunny', 'cloudy', 'rainy'].map((weather) => far(weather, height, colour)) as [number, number, number];
      assert.ok(clouds < 0.93 * sun && rain < 0.97 * clouds, `${colour} at ${height}°: ${[sun, clouds, rain].map(Math.round).join()}`);
    }
    assert.ok(far('sunny', 49, colour) > far('sunny', 20, colour) && far('sunny', 20, colour) > 0.9 * far('sunny', 9, colour), `${colour} through the day`);
  }
});

test('everything moves on one beat, and what creeps takes only a few steps a second', () => {
  const steps = (pace: number, length = 600) => {
    const [, seconds, count] = /animation-duration:([\d.]+)s;animation-timing-function:steps\((\d+)\)/.exec(gliding({ from: 'none', to: 'none', length, pace }))!.map(Number);
    return { each: seconds! / count!, pace: length / seconds! };
  };
  for (const pace of [2, 5, 14, 30, 200, 900, 1700]) {
    const { each, pace: real } = steps(pace);
    const beats = each * BEAT;
    assert.ok(beats > 0.999 && Math.abs(beats - Math.round(beats)) < 1e-3, `${pace} px/s takes steps of ${beats} beats`);
    assert.ok(Math.abs(real / pace - 1) < 0.1, `${pace} px/s became ${real}`);
  }
  assert.ok(1 / steps(5).each <= 10, 'clouds in a breeze');
});

test('all snow of a light wind takes half the steps, never more than its own width each, and rain takes all', () => {
  for (const style of ['classic', 'abstract', 'subtle'] as const) for (const speed of [0, 1, 2]) {
    const snow = layersOf({ rain: 0, snow: 1, wind: { speed, from: 0 } }, [0, 1], style), rain = layersOf({ rain: 1, snow: 0, wind: { speed, from: 0 } }, [0, 1], style);
    assert.deepEqual([snow.map(beatsOf), rain.map(beatsOf)], [[2, 2, 2], [1, 1]], `${style} at ${speed} m/s`);
    for (const layer of snow) assert.ok((2 * layer.pace) / BEAT < layer.size, `${style} at ${speed} m/s: ${layer.pace} px/s, ${layer.size} px wide`);
  }
  assert.deepEqual(layersOf({ rain: 0, snow: 1, wind: { speed: 18, from: 0 } }, [0, 1]).map(beatsOf), [1, 1, 1], 'a storm');
});

test('the clouds’ shape repeats at its edges, and covers as much as is asked', () => {
  const { heights, ranks } = field();
  assert.equal(heights.length, FIELD * FIELD);
  assert.equal(ranks.filter((rank) => rank >= 0.6).length, Math.round(0.4 * ranks.length));
  let [seam, usual] = [0, 0];
  for (let y = 0; y < FIELD; y++) {
    seam += Math.abs(heights[y * FIELD]! - heights[y * FIELD + FIELD - 1]!);
    usual += Math.abs(heights[y * FIELD + 100]! - heights[y * FIELD + 101]!);
  }
  assert.ok(seam < 1.6 * usual, `${seam} at the seam, ${usual} elsewhere`);
});

test('a display with no recorder keeps only a week and the reading at its start', () => {
  const hour = 3600000;
  const spells: Spell[] = [];
  for (let i = 1; i <= 1000; i++) {
    spells.push({ at: i * hour, condition: 'snowy', warmth: -1 });
    trimWeather(spells, i * hour);
  }
  assert.equal(spells.length, REMEMBERED / hour + 1);
  assert.equal(spells[0]?.at, 1000 * hour - REMEMBERED);
});
