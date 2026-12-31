// The forms for small changes to the settings: another entity in the place of one, the buttons, what Home health ignores, and the plan.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readSettings } from '../../config/load.mts';
import { ButtonsForm } from '../../src/features/setup/buttons-form.ts';
import type { SetupForm } from '../../src/features/setup/form.ts';
import { IgnoredForm } from '../../src/features/setup/ignored-form.ts';
import { PlanForm } from '../../src/features/setup/plan/plan-form.ts';
import { pathsOf, placeOf, placeHtml, replaceEntity, withReplaced } from '../../src/features/setup/places.ts';
import { ReplaceForm, candidates } from '../../src/features/setup/replace-form.ts';
import { readHome } from '../../src/home/home.ts';
import type { Settings } from '../../src/home/settings.ts';
import { textOf } from './text-of.mts';

const example = () => structuredClone(readSettings('example')) as Settings;
const fill = (form: SetupForm, name: string, value: string, checked = false) => form.input({ name, value, checked, dataset: {} } as unknown as HTMLInputElement);
/** A tick in a list of choices. */
const tick = (form: SetupForm, name: string, value: string, checked: boolean) => form.input({ name, value: 'on', checked, dataset: { value } } as unknown as HTMLInputElement);
const state = (name: string, is = 'on', attributes: Record<string, unknown> = {}) => ({ state: is, attributes: { friendly_name: name, ...attributes } });
const lamp = () => example().plan!.floors[0]!.rooms.living!.lamps![0]!;

test('a place in the settings has the words of the home: the room, the device or the button', () => {
  const set = example();
  const say = (path: string) => textOf(placeHtml(placeOf(set, path)));
  assert.match(say('rooms.living.light'), /^Living room · Light or switch$/i);
  assert.match(say('rooms.living.presence[0]'), /^Living room · <code>presence<\/code>$/i);
  assert.match(say('plan.floors[0].rooms.living.lamps[0].lights[1]'), new RegExp(`^Living room · ${lamp().name} on the plan$`, 'i'));
  assert.equal(say(`actions[0].run`), `Buttons · ${set.actions![0]!.name}`);
  assert.doesNotMatch(say('devices[0].entity'), /·|undefined/);
  assert.match(say('home.weather'), /^The home · <code>weather<\/code>$/);
});

test('another entity takes the place of one everywhere, and what is nothing without it goes when nothing does', () => {
  const set = example(), [light] = lamp().lights;
  const places = pathsOf(set, light!).length;
  const other = replaceEntity(set, light!, 'light.new');
  assert.equal(pathsOf(other, light!).length, 0);
  assert.equal(pathsOf(other, 'light.new').length, places);
  assert.deepEqual(set, example(), 'the settings themselves stay as they are');
  // A lamp of one light goes with it. One of several keeps the others.
  const single = structuredClone(set);
  single.plan!.floors[0]!.rooms.living!.lamps = [{ ...lamp(), lights: ['light.one'] }, { ...lamp(), lights: ['light.one', 'light.two'] }];
  assert.deepEqual(replaceEntity(single, 'light.one').plan!.floors[0]!.rooms.living!.lamps!.map(({ lights }) => lights), [['light.two']]);
  assert.deepEqual(replaceEntity(single, 'light.one', 'light.two').plan!.floors[0]!.rooms.living!.lamps!.map(({ lights }) => lights), [['light.two'], ['light.two']]);
  const robot = set.devices!.find(({ kind }) => kind === 'vacuum')! as { id: string; entity: string };
  const without = replaceEntity(set, robot.entity);
  assert.ok(!without.devices!.some(({ id }) => id === robot.id));
  assert.deepEqual(readHome(without).problems, [], 'and what is left can be saved');
});

/** A room with a wake-up alarm for weekdays and weekends. */
const wakeUp = () => {
  const set = example();
  const alarm = {
    time: 'input_datetime.up', active: 'input_boolean.up', weekend: { time: 'input_datetime.late', active: 'input_boolean.late' },
    covers: 'input_boolean.curtains', lights: 'input_boolean.lights',
  };
  set.rooms.living!.alarm = alarm;
  return { set, alarm };
};

test('only what can’t be without an entity goes with it, and each of those is named', () => {
  const { set, alarm } = wakeUp();
  const without = (entity: string) => {
    const { settings, gone } = withReplaced(set, entity);
    assert.deepEqual(readHome(settings).problems, [], 'what is left can be saved');
    return [settings.rooms.living!.alarm, gone];
  };
  const { lights: _, ...dark } = alarm, { weekend: __, ...daily } = alarm;
  assert.deepEqual(without('input_boolean.lights'), [dark, []]);
  assert.deepEqual(without('input_datetime.late'), [daily, ['rooms.living.alarm.weekend']]);
  assert.deepEqual(without('input_datetime.up'), [undefined, ['rooms.living.alarm']]);
  const form = new ReplaceForm(set, {}, 'input_datetime.up');
  fill(form, 'by', '-');
  assert.match(textOf(form.html()), /This goes from the cards too.*Living room · Wake-up alarm/is);
  // The last group of lamps of the films, and with it the films.
  const films = { lamps: [{ id: 'sofa', name: 'Sofa', lights: ['light.sofa'], film: 5, intermission: 30 }], script: 'script.film', saved: 'scene.film' };
  assert.deepEqual(withReplaced({ ...set, films }, 'script.film').gone, ['films']);
  assert.deepEqual(withReplaced({ ...set, films }, 'light.sofa').gone, ['films']);
  // With a player the menu stays, and only the lights go.
  const played = { ...films, player: 'media_player.film', mode: 'input_select.film' };
  for (const entity of ['script.film', 'light.sofa']) {
    const { settings, gone } = withReplaced({ ...set, films: played }, entity);
    assert.deepEqual([settings.films, gone, readHome(settings).problems], [{ player: 'media_player.film' }, ['films.lamps'], []], entity);
  }
  assert.deepEqual(withReplaced({ ...set, films: played }, 'media_player.film').settings.films, { ...films, mode: 'input_select.film' });
  assert.deepEqual(withReplaced({ ...set, films: { player: 'media_player.film' } }, 'media_player.film').gone, ['films']);
});

test('what is ignored of an old device stays with it, unless somebody takes it over, and a name is never replaced', () => {
  const set = example(), [light] = lamp().lights;
  set.home = { ...set.home, ignored_findings: [light!, `${light}#offline`, 'sensor.cell'] };
  set.rooms.living!.name = light!;
  const form = new ReplaceForm(set, { states: { 'light.new': state('New lamp') } }, light!);
  fill(form, 'by', 'light.new');
  const ignored = () => form.settings().home!.ignored_findings;
  assert.deepEqual(ignored(), set.home.ignored_findings);
  assert.equal(form.settings().rooms.living!.name, light);
  assert.match(textOf(form.html()), /Every kind of problem.*While it is offline/s);
  fill(form, `ignored ${light}`, 'drop');
  fill(form, `ignored ${light}#offline`, 'move');
  assert.deepEqual(ignored(), ['light.new#offline', 'sensor.cell']);
});

test('what could replace a sensor measures the same, and the most likely ones are first', () => {
  const set = example();
  set.rooms.living!.area = 'den';
  const old = set.rooms.living!.temperature!;
  const hass = {
    states: {
      'sensor.hall_temperature': state('Hall temperature', '20', { device_class: 'temperature' }), 'sensor.den_heat': state('Den heat', '21', { device_class: 'temperature' }),
      'sensor.den_humidity': state('Den humidity', '40', { device_class: 'humidity' }), 'light.den': state('Den'),
    },
    entities: { 'sensor.den_heat': { area_id: 'den' }, 'sensor.den_humidity': { area_id: 'den' } },
  };
  const { likely, all } = candidates(hass, set, old);
  assert.equal(likely[0], 'sensor.den_heat');
  assert.deepEqual(all, ['sensor.den_heat', 'sensor.hall_temperature']);
});

test('the form to replace says where an entity is, finds others by name, and keeps what somebody else saved', () => {
  const set = example(), [light] = lamp().lights;
  const hass = { states: { 'light.new': state('New lamp'), 'light.other': state('Other lamp') } };
  const form = new ReplaceForm(set, hass, light!);
  assert.ok(!form.changed);
  assert.match(textOf(form.html()), new RegExp(`It is in \\d places?.*${lamp().name} · Lights`, 's'));
  fill(form, 'by', 'light.new');
  assert.ok(form.changed);
  const theirs = example();
  theirs.rooms.kitchen!.name = 'Galley';
  form.startFrom(theirs);
  assert.equal(form.settings().rooms.kitchen!.name, 'Galley');
  assert.equal(pathsOf(form.settings(), light!).length, 0);
  fill(form, 'by', '');
  assert.ok(!form.changed);
});

test('a button gets a name, a script and a place among the others, without touching the rest of it', () => {
  const set = example();
  set.actions = [{ name: 'Goodnight', run: 'script.night', message: 'Sleep well', rooms: ['living'] }, { name: 'Gate', run: 'script.gate' }];
  const form = new ButtonsForm(set, { states: { 'script.new': state('New', 'off') } });
  form.act({ do: 'open', n: '0' });
  fill(form, 'actions/0/name', 'Night');
  fill(form, 'actions/0/confirm', 'on', true);
  tick(form, 'actions/0/show', 'map', false);
  assert.deepEqual(form.settings().actions![0], { name: 'Night', run: 'script.night', message: 'Sleep well', rooms: ['living'], confirm: true, show: ['room-panel'] });
  tick(form, 'actions/0/show', 'map', true);
  assert.ok(!('show' in form.settings().actions![0]!), 'on every screen is what it is without saying so');
  form.act({ do: 'sort', at: 'actions', n: '0', to: '1' });
  assert.deepEqual(form.settings().actions!.map(({ name }) => name), ['Gate', 'Night']);
  form.act({ do: 'add' });
  assert.ok(form.lacks);
  fill(form, 'actions/2/name', 'New');
  form.act({ do: 'f-choose', at: 'actions/2/run', value: 'script.new' });
  assert.ok(!form.lacks);
  assert.deepEqual(readHome(form.settings()).problems, []);
  for (const n of ['2', '1', '0']) form.act({ do: 'delete', n });
  assert.ok(!('actions' in form.settings()));
});

test('the buttons say where one doesn’t show, and take in what somebody else changed on another one', () => {
  const set = example();
  set.actions = [{ name: 'Night', run: 'script.night' }, { name: 'Read', run: 'script.read', rooms: ['living', 'kitchen'] }];
  const form = new ButtonsForm(set, {});
  assert.match(textOf(form.html()), /Only the panels of living room, kitchen/i);
  form.act({ do: 'open', n: '0' });
  fill(form, 'actions/0/name', 'Wind down');
  tick(form, 'actions/0/show', 'map', false);
  tick(form, 'actions/0/show', 'room-panel', false);
  assert.match(textOf(form.html()), /Hidden everywhere/);
  const theirs = structuredClone(set);
  theirs.actions![1]!.confirm = true;
  assert.deepEqual(form.startFrom(theirs), []);
  assert.deepEqual(form.settings().actions, [{ name: 'Wind down', run: 'script.night', show: [] }, { ...set.actions[1]!, confirm: true }]);
  const later = structuredClone(theirs);
  later.actions![0]!.name = 'Sleep';
  assert.deepEqual(form.startFrom(later).map(({ path }) => path), ['actions.script.night.name']);
  form.startFrom(later, 'theirs');
  assert.equal(form.settings().actions![0]!.name, 'Sleep');
});

test('what is ignored of an entity can be made less, or nothing', () => {
  const set = example();
  set.home = { ...set.home, ignored_findings: ['light.tree', 'sensor.cell#battery'] };
  const form = new IgnoredForm(set, {});
  assert.match(textOf(form.html()), /also hides what is new/);
  fill(form, '0', 'offline');
  assert.deepEqual(form.settings().home!.ignored_findings, ['light.tree#offline', 'sensor.cell#battery']);
  fill(form, '0', 'none');
  fill(form, '1', 'none');
  assert.ok(!('ignored_findings' in form.settings().home!));
  assert.match(textOf(form.html()), /light\.tree/, 'its row stays until it is saved');
});

test('the plan says what stands for a lamp, and another light for it moves nothing', () => {
  const set = example(), { name, lights, at } = lamp();
  const states = Object.fromEntries([...lights, 'light.new'].map((id) => [id, state(id)]));
  const form = new PlanForm(set, { states: { ...states, 'light.everything': state('Everything', 'on', { entity_id: lights }) } });
  form.act({ do: 'pick', room: 'living', lamp: '0' });
  const text = textOf(form.html());
  for (const word of ['Living room', 'Everything', 'power button', lights[0]!]) assert.match(text, new RegExp(word, 'i'));
  form.act({ do: 'change', entity: lights[0]! });
  fill(form, 'by', 'light.new');
  fill(form, 'plan/floors/0/rooms/living/lamps/0/name', 'Reading lamp');
  const after = form.settings().plan!.floors[0]!.rooms.living!.lamps![0]!;
  assert.deepEqual([after.name, after.lights[0], after.at], ['Reading lamp', 'light.new', at]);
  assert.notEqual(name, after.name);
  fill(form, 'plan/floors/0/rooms/living/lamps/0/name', ' ');
  assert.ok(form.lacks);
  assert.match(textOf(form.html()), /Living room/, 'a name that is still being typed takes nothing off the screen');
});

test('two marks in one place are both offered, and a list has every lamp and device of every floor', () => {
  const set = example(), { lamps } = set.plan!.floors[0]!.rooms.living!, tv = set.devices!.find(({ kind }) => kind === 'tv')!;
  Object.assign(tv, { room: 'living', at: lamps![0]!.at });
  const form = new PlanForm(set, { states: {} });
  form.act({ do: 'pick', device: tv.id });
  assert.match(textOf(form.html()), new RegExp(`Also in this place:.*${lamps![0]!.name}.*Lamp`, 's'));
  form.act({ do: 'pick', device: '', room: 'living', lamp: '0' });
  assert.equal((form.settings().plan!.floors[0]!.rooms.living!.lamps!)[0]!.name, lamps![0]!.name);
  fill(form, 'pick', `device ${tv.id}`);
  assert.match(textOf(form.html()), new RegExp(`<b>${tv.name ?? 'TV'}</b>`));
  // What somebody else saves meanwhile isn't undone by the next choice.
  form.act({ do: 'pick', device: '', room: 'living', lamp: '0' });
  form.act({ do: 'change', entity: lamps![0]!.lights[0]! });
  fill(form, 'by', 'light.new');
  const theirs = structuredClone(set);
  theirs.rooms.kitchen!.name = 'Galley';
  assert.deepEqual(form.startFrom(theirs), []);
  assert.equal(form.settings().rooms.kitchen!.name, 'Galley');
  assert.ok(JSON.stringify(form.settings()).includes('light.new'));
});
