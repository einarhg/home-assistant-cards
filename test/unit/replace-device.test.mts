// Another machine in the place of one: what stays, what the new one takes over, and that nothing is left that starts the old one.

import assert from 'node:assert/strict';
import test from 'node:test';
import { DevicesForm } from '../../src/features/setup/devices-form.ts';
import type { FormField } from '../../src/features/setup/form.ts';
import type { SetupHass } from '../../src/features/setup/inventory.ts';
import { alsoNamed, candidatesFor, mixedIn, replacedBy } from '../../src/features/setup/replace-device.ts';
import { ReplaceForm } from '../../src/features/setup/replace-form.ts';
import { inventory } from '../../src/features/setup/inventory.ts';
import { report, reportLines } from '../../src/features/setup/report.ts';
import { readHome } from '../../src/home/home.ts';
import type { Settings } from '../../src/home/settings.ts';
import { mentions } from '../../src/home/used.ts';
import { homeWith } from './made-home.mts';
import { textOf } from './text-of.mts';

type Device = NonNullable<Settings['devices']>[number];

/** The old washer knows its integration, the new one only the basics. Both are on, and a plug measures what is in the socket. */
const laundry = () => homeWith({ bath: 'Bathroom', hall: 'Hall' }, {
  'Old washer': ['bath', 'homeconnect_direct', ['sensor.old_washer_operation_state', 'ready'], ['select.old_washer_selected_program', 'cotton'],
    ['button.old_washer_start', 'unknown'], ['button.old_washer_pause', 'unknown'], ['sensor.old_washer_remaining_program_time', '0'],
    ['binary_sensor.old_washer_salt_low', 'off'], ['sensor.old_washer_dry_level', '0'], ['sensor.old_washer_drum_weight', '3']],
  'New washer': ['bath', 'smartthings', ['sensor.new_washer_machine_state', 'stop'], ['button.new_washer_start', 'unknown'], ['button.new_washer_stop', 'unknown'],
    ['sensor.new_washer_completion_time', '2026-12-20T10:00:00Z'], ['sensor.new_washer_drum_weight', '4']],
  Dishwasher: ['bath', 'smartthings', ['sensor.dishwasher_machine_state', 'stop'], ['button.dishwasher_start', 'unknown']],
  'Coffee corner': ['hall', 'home_connect', ['sensor.coffee_corner_operation_state', 'ready']],
  Plug: ['bath', 'zha', ['sensor.plug_power', '3', { unit_of_measurement: 'W' }]],
  Fridge: ['hall', 'smartthings', ['sensor.fridge_machine_state', 'run']],
});
const washer = {
  id: 'washer', kind: 'appliance', type: 'washer', name: 'Laundry', room: 'bath', at: [10, 20], icon: 'mdi:tshirt-crew', entity: 'sensor.old_washer_operation_state',
  module: 'home-connect', entities: {
    start: 'button.old_washer_start', pause: 'button.old_washer_pause', time_left: 'sensor.old_washer_remaining_program_time',
    weight: 'sensor.old_washer_drum_weight', watts: 'sensor.plug_power',
  },
  problems: ['binary_sensor.old_washer_salt_low'], waiting: 'input_boolean.washer_waiting', config_entry: 'abc',
} as unknown as Device;
const home = (...devices: unknown[]) => ({
  version: 2, rooms: { bath: { area: 'bath' }, hall: { area: 'hall' } }, devices: [...devices],
}) as unknown as Settings;
const named = (hass: SetupHass, name: string) => inventory(hass).find((one) => one.name === name)!;
/** What it says of each entity: before → after. */
const told = (exchanges: ReturnType<typeof replacedBy>['exchanges']) => exchanges.map(({ what, before, after }) => `${what}: ${before ?? '–'} → ${after ?? '–'}`);

test('a new machine takes the place of the old one: what is the home’s stays, and no entity of the old one is left', () => {
  const hass = laundry(), { device, exchanges, drops, old, unsure } = replacedBy(hass, home(washer), 0, named(hass, 'New washer'));
  assert.deepEqual(device, {
    id: 'washer', kind: 'appliance', type: 'washer', name: 'Laundry', room: 'bath', at: [10, 20], icon: 'mdi:tshirt-crew', entity: 'sensor.new_washer_machine_state',
    entities: {
      start: 'button.new_washer_start', time_left: 'sensor.new_washer_completion_time', weight: 'sensor.new_washer_drum_weight',
      watts: 'sensor.plug_power', stop: 'button.new_washer_stop',
    },
    waiting: 'input_boolean.washer_waiting',
  });
  assert.deepEqual(told(exchanges), [
    'entity: sensor.old_washer_operation_state → sensor.new_washer_machine_state',
    'entities/start: button.old_washer_start → button.new_washer_start',
    'entities/pause: button.old_washer_pause → –',
    'entities/time_left: sensor.old_washer_remaining_program_time → sensor.new_washer_completion_time',
    'entities/weight: sensor.old_washer_drum_weight → sensor.new_washer_drum_weight',
    'entities/watts: sensor.plug_power → sensor.plug_power',
    'entities/stop: – → button.new_washer_stop',
    'problems: binary_sensor.old_washer_salt_low → –',
    'waiting: input_boolean.washer_waiting → input_boolean.washer_waiting',
  ]);
  assert.deepEqual([drops, old, unsure], [[{ what: 'config_entry', value: 'abc' }], ['Old washer'], []]);
  assert.deepEqual(readHome(home(device), { areas: hass.areas }).problems, [], 'and it can be saved');
});

test('what could take its place is of the same kind and nowhere in the settings, with the likeliest first', () => {
  const hass = laundry(), names = (...devices: unknown[]) => candidatesFor(hass, home(...devices), 0).map(({ name }) => name);
  assert.deepEqual(names(washer), ['New washer', 'Dishwasher', 'Coffee corner', 'Fridge'], 'one that doesn’t say what it is may be a washer too');
  assert.deepEqual(names(washer, { id: 'dishes', kind: 'appliance', type: 'dishwasher', entity: 'sensor.dishwasher_machine_state' }), ['New washer', 'Coffee corner', 'Fridge']);
  assert.deepEqual(names({ id: 'door', kind: 'lock', entity: 'lock.door' }), []);
});

test('of what has no kind of its own, the same sort of thing comes first', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Alarm: ['hall', 'one', ['alarm_control_panel.alarm', 'disarmed']], Mower: [null, 'grass', ['lawn_mower.mower', 'docked']], Pond: [null, 'grass', ['lawn_mower.pond', 'docked']],
  });
  assert.deepEqual(candidatesFor(hass, home({ id: 'mower', kind: 'other', entity: 'lawn_mower.mower' }), 0).map(({ name }) => name), ['Pond', 'Alarm']);
});

test('a machine of parts of two is made whole again, with either of them', () => {
  const hass = laundry(), mixed = { ...washer, entities: { ...(washer as { entities: object }).entities, start: 'button.new_washer_start' } } as unknown as Device;
  const settings = home(mixed);
  assert.deepEqual(mixedIn(hass, settings.devices!).map(({ entity, other }) => [entity, other]), [['button.new_washer_start', 'New washer']]);
  assert.deepEqual(candidatesFor(hass, settings, 0).slice(0, 2).map(({ name }) => name), ['New washer', 'Old washer']);
  const whole = (name: string) => replacedBy(hass, settings, 0, named(hass, name));
  for (const [name, other] of [['New washer', 'old_washer'], ['Old washer', 'new_washer']] as const) {
    const { device, old } = whole(name);
    assert.doesNotMatch(JSON.stringify(device), new RegExp(other));
    assert.deepEqual(old, [name === 'New washer' ? 'Old washer' : 'New washer']);
    assert.deepEqual(mixedIn(hass, [device]), []);
  }
  assert.equal((whole('Old washer').device as { module?: string }).module, 'home-connect');
});

test('one that is gone from Home Assistant is replaced too, and its entities are what to ask about', () => {
  const hass = laundry();
  for (const all of [hass.states!, hass.entities!] as Record<string, unknown>[]) for (const id of Object.keys(all)) if (id.includes('old_washer')) delete all[id];
  delete (hass.devices as Record<string, unknown>)['Old washer'];
  const { device, old } = replacedBy(hass, home(washer), 0, named(hass, 'New washer'));
  assert.doesNotMatch(JSON.stringify(device), /old_washer/);
  assert.equal((device as { entities: Record<string, string> }).entities.weight, 'sensor.new_washer_drum_weight', 'the end of its ID says what it was');
  assert.deepEqual(old, mentions(washer).map(({ entity }) => entity).filter((id) => id.includes('old_washer')), 'without the plug and the reminder, which are there or the home’s');
});

test('a robot’s numbers and map are only its own, and which rooms it may clean stays for one that cleans areas', () => {
  const hass = homeWith({ bath: 'Bathroom', hall: 'Hall' }, {
    Robbie: ['hall', 'examplebot', ['vacuum.robbie', 'docked'], ['sensor.robbie_battery', '80', { device_class: 'battery' }]],
    Dusty: ['hall', 'otherbot', ['vacuum.dusty', 'docked'], ['sensor.dusty_battery', '90', { device_class: 'battery' }]],
  });
  const robot = { id: 'robot', kind: 'vacuum', name: 'Robbie', at: [1, 2], entity: 'vacuum.robbie', rooms: { bath: 3 }, map_id: 'one', map: { matrix: [1, 0, 0, 0, 1, 0] } };
  const { device, drops, exchanges } = replacedBy(hass, home(robot), 0, named(hass, 'Dusty'));
  assert.deepEqual(drops.map(({ what }) => what), ['map_id', 'map']);
  assert.deepEqual([(device as { rooms?: unknown }).rooms, device.name, device.at], [{ bath: 3 }, 'Robbie', [1, 2]]);
  assert.match(told(exchanges).join('\n'), /vacuum\.robbie → vacuum\.dusty/);
  assert.deepEqual(replacedBy(hass, home(robot), 0, { ...named(hass, 'Dusty'), module: 'xiaomi-miot' }).drops.map(({ what }) => what), ['rooms', 'map_id', 'map']);
});

test('a module of the home’s own stays for another machine of the same integration, and goes with the last of them', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Mower: [null, 'grass', ['lawn_mower.mower', 'docked'], ['sensor.mower_battery', '50']],
    'Second mower': [null, 'grass', ['lawn_mower.second_mower', 'docked'], ['sensor.second_mower_battery', '60']],
    'Third mower': [null, 'meadow', ['lawn_mower.third_mower', 'docked']],
  });
  const settings = { ...home({ id: 'mower', kind: 'other', entity: 'lawn_mower.mower', module: 'our-mower', entities: { battery: 'sensor.mower_battery' } }),
    modules: { 'our-mower': 'export default {}' } } as unknown as Settings;
  assert.deepEqual(replacedBy(hass, settings, 0, named(hass, 'Second mower')).device,
    { id: 'mower', kind: 'other', entity: 'lawn_mower.second_mower', module: 'our-mower', entities: { battery: 'sensor.second_mower_battery' } });
  assert.deepEqual(['Second mower', 'Third mower'].map((name) => replacedBy(hass, settings, 0, named(hass, name)).kept), ['our-mower', undefined]);
  assert.deepEqual(replacedBy(hass, settings, 0, named(hass, 'Third mower')).device, { id: 'mower', kind: 'other', entity: 'lawn_mower.third_mower' });
});

test('every number and name that a replacement takes away or leaves without a use is told', () => {
  const hass = laundry(), entities = { start: 'button.old_washer_start', drum: 'sensor.plug_power' };
  const old = { ...washer, module: 'ours', entities, running_watts: 12, parameters: [{ id: 'cool', value: 40 }, { id: 'rest', value: 5 }] } as unknown as Device;
  const settings = { ...home(old), modules: { ours: 'export default () => ({})' } } as unknown as Settings;
  const { device, drops, kept, unread } = replacedBy(hass, settings, 0, named(hass, 'New washer'));
  assert.deepEqual(drops, [{ what: 'config_entry', value: 'abc' }, { what: 'running_watts', value: 12 }, { what: 'parameters/cool', value: 40 }, { what: 'parameters/rest', value: 5 }]);
  assert.deepEqual([kept, unread], [undefined, ['drum']], 'the thermometer on the plug stays, and only the old module read it');
  for (const key of ['parameters', 'module', 'running_watts', 'config_entry']) assert.ok(!(key in device), key);
  const { form } = swapping(settings);
  form.input(field('swap', 'sensor.new_washer_machine_state'));
  assert.match(textOf(form.html()), /so it goes: [^<]*\(12\), cool \(40\), rest \(5\)/);
  assert.match(textOf(form.html()), /do nothing now: drum/);
});

test('of two things in one device each can take the other’s place, and what else the settings name of the old one is told', () => {
  const hass = homeWith({ hall: 'Hall' }, { Hub: ['hall', 'zha', ['cover.left', 'open', { device_class: 'curtain' }], ['cover.right', 'open', { device_class: 'curtain' }]] });
  const curtain = home({ id: 'curtain', kind: 'cover', entity: 'cover.left' }), [right] = candidatesFor(hass, curtain, 0);
  assert.equal(right?.entity, 'cover.right');
  assert.deepEqual(replacedBy(hass, curtain, 0, right!).old, ['cover.left'], 'what uses the other curtain doesn’t use this one');
  const third = homeWith({ hall: 'Hall' }, { Hub: ['hall', 'zha', ['cover.left', 'open', { device_class: 'curtain' }], ['cover.right', 'open', { device_class: 'curtain' }]],
    Motor: ['hall', 'zha', ['cover.motor', 'open', { device_class: 'curtain' }]] });
  assert.deepEqual(replacedBy(third, curtain, 0, named(third, 'Motor')).old, ['cover.left']);
  const settings = home(washer);
  Object.assign(settings.rooms.bath!, { temperature: 'sensor.old_washer_dry_level' });
  assert.deepEqual(alsoNamed(laundry(), { ...settings, devices: [] }, ['Old washer']), ['rooms.bath.temperature']);
});

const field = (name: string, value: string) => ({ name, value, checked: false, dataset: {} }) as unknown as FormField;
/** The form for devices with the first one open to be replaced. `asked`: what Home Assistant was asked, and `answer` what it says. */
function swapping(settings: Settings, answer: unknown = {}) {
  const asked: unknown[] = [], form = new DevicesForm(settings, laundry());
  let drawn = 0;
  form.ask = (message) => { asked.push(message); return Promise.resolve(answer); };
  form.refresh = () => { drawn++; };
  form.act({ do: 'swap', n: '0' });
  return { form, asked, drawn: () => drawn };
}

test('the form shows each entity before and after, and what still uses the old one, and only then somebody saves', async () => {
  const settings = home(washer), { form, asked, drawn } = swapping(settings, { automation: ['automation.done'], script: ['script.rinse'], area: ['bath'] });
  assert.match(textOf(form.html()), /Another one in the place of Laundry/);
  assert.equal(form.changed, false);
  form.input(field('swap', 'sensor.new_washer_machine_state'));
  assert.equal(form.changed, true);
  const text = textOf(form.html());
  assert.match(text, /nothing like these, so they go:.*?Pauses it <small>button\.old_washer_pause</s);
  assert.match(text, /sensor\.plug_power.*?Stays</s);
  assert.match(text, /Only true of the old one, so it goes: [^<]*Integration entry/);
  await new Promise((done) => { setTimeout(done); });
  assert.deepEqual(asked, [{ type: 'search/related', item_type: 'device', item_id: 'Old washer' }], 'one question, about the old machine');
  assert.equal(drawn(), 1);
  assert.match(textOf(form.html()), /These use the old one.*?automation\.done.*?\/config\/script\/edit\/rinse/s);
  form.act({ do: 'unswap' });
  assert.deepEqual([form.changed, form.settings()], [false, settings]);
  form.act({ do: 'swap', n: '0' });
  form.input(field('swap', 'sensor.new_washer_machine_state'));
  form.act({ do: 'swapped' });
  assert.equal(form.settings().devices![0]!.entity, 'sensor.new_washer_machine_state');
  assert.doesNotMatch(textOf(form.html()), /Another one in the place of/);
});

test('no answer about what uses the old one isn’t taken for “nothing uses it”', async () => {
  const says = async (answer: unknown) => {
    const { form } = swapping(home(washer), answer);
    if (answer === undefined) form.ask = () => Promise.reject(new Error('no'));
    form.input(field('swap', 'sensor.new_washer_machine_state'));
    await new Promise((done) => { setTimeout(done); });
    return textOf(form.html());
  };
  assert.match(await says({}), /names no automation, script or scene/);
  const silent = await says(undefined);
  assert.match(silent, /didn’t say what else uses the old one/);
  assert.doesNotMatch(silent, /names no automation/);
});

test('one part of another machine is warned of where a single entity is replaced, and in the report', () => {
  const hass = laundry(), settings = home(washer), form = new ReplaceForm(settings, hass, 'button.old_washer_start');
  assert.match(textOf(form.html()), /This is one part of Laundry\. Is the whole machine new\?.*?data-a="devices" data-n=0 data-swap="true"/s);
  form.input(field('by', 'button.new_washer_start'));
  assert.match(textOf(form.html()), /Laundry would have parts of two machines/);
  const mixed = form.settings(), found = reportLines(report(hass, mixed, readHome(mixed, { areas: hass.areas }).home!)).find(({ remedy }) => remedy && 'machines' in remedy);
  assert.deepEqual(found?.lines, ['Laundry: button.new_washer_start belongs to New washer']);
  const reminder = new ReplaceForm(settings, hass, 'input_boolean.washer_waiting');
  assert.doesNotMatch(textOf(reminder.html()), /one part of/, 'the reminder is the home’s own');
  // A plug is no machine, so nothing is said about one.
  const plug = new ReplaceForm(settings, hass, 'sensor.old_washer_drum_weight');
  plug.input(field('by', 'sensor.plug_power'));
  assert.doesNotMatch(textOf(plug.html()), /parts of two machines/);
});

test('a replacement heater keeps the home’s recording helpers even when its calendar is missing', () => {
  const hass = homeWith({ bath: 'Bath' }, {
    New: ['bath', 'demo', ['water_heater.new', 'on']],
    Helpers: ['bath', 'demo', ['input_select.tub', 'Ready'], ['input_datetime.since', 'unknown']],
  });
  const record = { state: 'input_select.tub', since: 'input_datetime.since', calendar: 'calendar.missing' };
  const settings = home({ kind: 'heater', id: 'tub', entity: 'water_heater.old', record });
  const { device, old } = replacedBy(hass, settings, 0, named(hass, 'New'));
  assert.deepEqual(device.kind === 'heater' && device.record, record);
  assert.ok(!old.includes(record.calendar));
  assert.ok(readHome(home(device)).home);
});
