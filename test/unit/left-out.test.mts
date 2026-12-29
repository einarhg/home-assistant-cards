// Two made-up homes full of what the cards have no kind for, after the ones in a review: whatever somebody owns has a way to a screen, or a reason.

import assert from 'node:assert/strict';
import test from 'node:test';
import { requestAbout } from '../../src/features/setup/ask-device.ts';
import { DeviceFinder, offersOf } from '../../src/features/setup/device-finder.ts';
import { DevicesForm } from '../../src/features/setup/devices-form.ts';
import { draft } from '../../src/features/setup/draft.ts';
import type { FormField } from '../../src/features/setup/form.ts';
import { inventory } from '../../src/features/setup/inventory.ts';
import type { SetupHass } from '../../src/features/setup/inventory.ts';
import { asOther, isNowhere, QUIET, whyNot } from '../../src/features/setup/left-out.ts';
import { report, reportLines } from '../../src/features/setup/report.ts';
import { readHome } from '../../src/home/home.ts';
import type { Settings } from '../../src/home/settings.ts';
import { homeWith } from './made-home.mts';
import type { Entity } from './made-home.mts';
import { textOf } from './text-of.mts';

const being = (device_class: string, unit?: string) => ({ device_class, ...(unit && { unit_of_measurement: unit }) });
const DETAIL = { entity_category: 'diagnostic' };

/** One of everything. */
const mixed = () => homeWith({ hall: 'Hall', drive: 'Driveway' }, {
  Alarm: ['hall', 'examplealarm', ['alarm_control_panel.alarm', 'armed_home']],
  Garage: ['drive', 'examplegate', ['cover.garage', 'closed', being('garage')]],
  Purifier: ['hall', 'examplefan', ['fan.purifier', 'on']],
  Recorder: ['hall', 'examplecam', ['camera.front', 'recording'], ['camera.garden', 'idle'], ['camera.drive', 'idle'], ['siren.recorder', 'off']],
  Window: ['hall', 'zha', ['binary_sensor.window', 'off', being('window')], ['sensor.window_battery', '80', being('battery', '%'), DETAIL]],
  Charger: ['drive', 'examplecharger', ['switch.charger', 'on'], ['number.charger_limit', '16'], ['sensor.charger_power', '7.2', being('power', 'kW')],
    ['sensor.charger_done', '2026-12-20T10:00:00Z', being('timestamp')]],
  'Solar array': [null, 'examplesun', ['sensor.solar_array_power', '4.2', being('power', 'kW')], ['sensor.solar_array_today', '12', being('energy', 'kWh')]],
  'Grid meter': [null, 'examplegrid', ['sensor.grid_meter_import', '900', being('energy', 'kWh')], ['sensor.grid_meter_power', '1100', being('power', 'W')]],
  'Home battery': [null, 'examplestore', ['sensor.home_battery_status', 'charging'], ['sensor.home_battery_charge', '18', being('battery', '%')], ['sensor.home_battery_power', '-900', being('power', 'W')]],
  'Air monitor': ['hall', 'exampleair', ['sensor.air_monitor_co2', '700', being('carbon_dioxide', 'ppm')], ['sensor.air_monitor_dust', '4', being('pm25', 'µg/m³')]],
  Doorbell: ['hall', 'examplebell', ['event.doorbell_ding', '2026-12-20T10:00:00Z', being('doorbell')]],
  Beam: ['drive', 'zha', ['event.beam_passed', '2026-12-20T10:00:00Z', being('motion')]],
  Porch: ['drive', 'examplebell', ['camera.porch', 'idle'], ['event.porch_bell', '2026-12-20T10:00:00Z', being('doorbell')]],
  Session: [null, 'examplefilm', ['media_player.session', 'playing']],
  Dryer: ['hall', 'zha', ['sensor.dryer_power', '3', being('power', 'W')], ['switch.dryer_led', 'on', {}, { entity_category: 'config' }]],
  Phone: [null, 'mobile_app', ['device_tracker.phone', 'home'], ['sensor.phone_steps', '4000']],
  Remote: ['hall', 'zha', ['event.remote_button', '2026-12-20T10:00:00Z', being('button')]],
  Router: [null, 'examplenet', ['update.router', 'off']],
  Plug: ['hall', 'zha', ['switch.plug', 'on']],
});
/** 120 devices of a big house, each with sixteen details that say nothing about what it is. */
function big() {
  const areas = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`a${i}`, `Area ${i}`]));
  const sorts: [name: string, count: number, platform: string, (id: string) => Entity[]][] = [
    ['Camera', 16, 'examplecam', (id) => [[`camera.${id}`, 'idle']]], ['Fan', 8, 'examplefan', (id) => [[`fan.${id}`, 'off']]],
    ['Panel', 4, 'examplealarm', (id) => [[`alarm_control_panel.${id}`, 'disarmed']]], ['Contact', 24, 'zha', (id) => [[`binary_sensor.${id}`, 'off', being('window')]]],
    ['Outlet', 40, 'zha', (id) => [[`switch.${id}`, 'off']]], ['Inverter', 12, 'examplesun', (id) => [[`sensor.${id}_power`, '2', being('power', 'kW')]]],
    ['Air', 8, 'exampleair', (id) => [[`sensor.${id}_co2`, '600', being('carbon_dioxide', 'ppm')]]], ['Charging post', 8, 'examplecharger', (id) => [[`sensor.${id}_status`, 'ready']]],
  ];
  return homeWith(areas, Object.fromEntries(sorts.flatMap(([name, count, platform, make]) => Array.from({ length: count }, (_, i) => {
    const id = `${name.toLowerCase().replace(' ', '_')}_${i}`;
    const details = Array.from({ length: 16 }, (_, n): Entity => [`sensor.${id}_detail_${n}`, '1', {}, DETAIL]);
    return [`${name} ${i}`, [`a${i % 12}`, platform, ...make(id), ...details]];
  }))));
}
const said = (hass: SetupHass, settings: Settings) => reportLines(report(hass, settings, readHome(settings, { areas: hass.areas }).home!));

for (const [name, home] of [['small', mixed], ['big', big]] as const) {
  test(`in a ${name} home of the unusual, every device has a way to a screen, or a reason that somebody hears`, () => {
    const hass = home(), { settings, questions } = draft(hass), all = inventory(hass);
    assert.deepEqual(readHome(settings, { areas: hass.areas }).problems, [], 'the first draft can be saved');
    const offers = offersOf(hass, settings), heard = [...questions, ...said(hass, settings).flatMap(({ lines }) => lines)].join('\n');
    const inSettings = new Set(settings.devices!.map(({ entity }) => entity));
    for (const device of all) {
      const has = device.entities.some(({ id }) => inSettings.has(id)), offer = offers.find((one) => one.device.id === device.id);
      assert.ok(has || offer?.as || offer?.why, `${device.name} just isn’t there`);
      // What nobody would put on a screen has its reason in the search, and doesn't make the report longer.
      if (!has && !QUIET.includes(whyNot(device)!)) {
        assert.ok(heard.includes(device.name) || device.entities.some(({ id }) => heard.includes(id)), `nobody hears of ${device.name}`);
      }
    }
    // Whatever can be added makes settings that can be saved.
    for (const { as } of offers) if (as) {
      const form = new DevicesForm(settings, hass, as.entity);
      assert.equal(form.changed, true, as.entity);
      assert.deepEqual(readHome(form.settings(), { areas: hass.areas }).problems, [], as.entity);
    }
  });
}

test('the report says what only has readings and where it could go, and what else a device has', () => {
  const hass = mixed(), { settings, questions } = draft(hass);
  const lines = Object.fromEntries(said(hass, settings).map((one) => [one.title, one.lines]));
  assert.deepEqual(lines['Only readings, on no screen yet'], [
    'Air monitor (Example One): Co2, Dust', 'Dryer (Example One): Power. For the tab Energy', 'Grid meter (Example One): Power, Import. For the tab Energy',
    'Home battery (Example One): Status, Power, Charge. For the tab Energy', 'Solar array (Example One): Power, Today. For the tab Energy',
  ]);
  assert.deepEqual(lines['More of a device that is here already'],
    ['camera.garden (Example One): camera.garden', 'camera.drive (Example One): camera.drive', 'siren.recorder (Example One): siren.recorder']);
  assert.deepEqual(lines['Tells only when something happens, like a doorbell'],
    ['Beam (Example One): event.beam_passed', 'Doorbell (Example One): event.doorbell_ding', 'Porch (Example One): event.porch_bell'], 'also the bell of a camera');
  assert.deepEqual(lines['Players of no type. Many are only a window into another one'], ['Session (Example One)']);
  assert.match(questions.join('\n'), /These only have readings, so none was taken: Air monitor, Dryer, Grid meter, Home battery, Solar array\./);
  assert.match(questions.join('\n'), /like a doorbell: Beam, Doorbell\./);
  assert.equal(settings.actions, undefined, 'no button for the lights in a home without one');
});

test('what a device without a kind is added as only shows what it says: the best reading first, its facts, and nothing that switches', () => {
  const as = Object.fromEntries(inventory(mixed()).map((device) => [device.name, asOther(device)]));
  const { entity, roles, tab, kind } = as['Home battery']!;
  assert.deepEqual([kind, entity, roles, tab], ['other', 'sensor.home_battery_status', { power: 'sensor.home_battery_power', charge: 'sensor.home_battery_charge' }, 'energy']);
  assert.deepEqual([as.Charger!.entity, as.Charger!.roles, as.Charger!.tab], ['sensor.charger_power', {}, 'energy'], 'its switch and its limit stay out');
  assert.equal(whyNot(inventory(mixed()).find(({ name }) => name === 'Remote')!), 'remote', 'nobody is asked about a remote control');
  assert.deepEqual([as.Plug!.entity, as.Session!.kind, as.Phone, as.Router], ['switch.plug', 'player', undefined, undefined]);
  assert.deepEqual([as.Doorbell!.entity, as.Doorbell!.tab], ['event.doorbell_ding', 'security'], 'it says when somebody rang last');
});

test('a radiator whose heating somebody hid is the room’s, and a thermometer that an area names is on a screen', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Valve: ['hall', 'zha', ['climate.valve', 'heat', {}, { hidden: true }], ['sensor.valve_local', '20', being('temperature', '°C')]],
    Air: ['hall', 'zha', ['sensor.air_warmth', '21', being('temperature', '°C')]], Weather: [null, 'exampleweather', ['sensor.weather_wind', '4']],
  });
  Object.assign(hass.areas!.hall!, { temperature_entity_id: 'sensor.air_warmth' });
  Object.assign(hass.devices!.Weather!, { entry_type: 'service' });
  assert.equal(whyNot(inventory(hass).find(({ name }) => name === 'Valve')!), 'room');
  const settings = { version: 2, rooms: { hall: { area: 'hall' } } } as Settings;
  assert.deepEqual(said(hass, settings), [], 'and the weather is no device');
});

test('the search finds a device by any word about it, and all that has no kind when somebody asks', () => {
  const hass = mixed(), settings = { version: 2, rooms: {} } as Settings, finder = new DeviceFinder();
  const listed = () => [...textOf(finder.html(hass, settings)).matchAll(/<span>([^<]+)<small>/g)].map(([, name]) => name);
  finder.toggle();
  assert.ok(!listed().includes('Solar array'));
  const found = (words: string) => { finder.look(words); return listed(); };
  assert.deepEqual(found('examplesun'), ['Solar array']);
  assert.deepEqual(found('carbon_dioxide'), ['Air monitor']);
  assert.deepEqual(found('charger kw'), ['Charger']);
  assert.deepEqual(found('DRIVE garage'), ['Garage']);
  assert.deepEqual(found('update.router'), ['Router'], 'also what has nothing to show, with its reason');
  assert.match(textOf(finder.html(hass, settings)), /Router<small>Has nothing that a card could show/);
  assert.deepEqual(found('jacuzzi'), []);
  assert.match(textOf(finder.html(hass, settings)), /has to be connected there first/);
  finder.look('');
  finder.showEvery();
  assert.ok(['Solar array', 'Phone', 'Doorbell', 'camera.garden', 'Alarm'].every((name) => listed().includes(name)));
});

test('one camera of a big recorder is found by its own name, what is called just that comes first, and all that fits can be shown', () => {
  const recorder = homeWith({ hall: 'Hall' }, { Recorder: ['hall', 'examplecam', ...Array.from({ length: 18 }, (_, i): Entity => [`camera.channel_${i + 1}`, 'idle'])] });
  const settings = { version: 2, rooms: {} } as Settings, finder = new DeviceFinder();
  const listed = (hass: SetupHass) => [...textOf(finder.html(hass, settings)).matchAll(/data-entity=([\w.]+)/g)].map(([, id]) => id);
  finder.toggle();
  finder.look('camera.channel_17');
  assert.deepEqual(listed(recorder), ['camera.channel_17']);
  finder.look('camera.channel_1');
  assert.equal(listed(recorder)[0], 'camera.channel_1', 'before 10 to 18, which have it in their names');
  finder.look('recorder channel_12');
  assert.deepEqual(listed(recorder), ['camera.channel_12'], 'also by the device that it belongs to');
  finder.look('outlet');
  assert.equal(listed(big()).length, 12);
  assert.match(textOf(finder.html(big(), settings)), /data-do="whole">Show 28 more</);
  finder.showWhole();
  assert.equal(listed(big()).length, 40);
  finder.look('outlet_3');
  assert.equal(listed(big()).length, 11, 'another word starts from the beginning');
});

test('what a device in use still has is offered: the other readings of a room’s thermometer, and the windows of an alarm system', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Air: ['hall', 'zha', ['sensor.air_temperature', '21', being('temperature', '°C')], ['sensor.air_co', '3', being('carbon_monoxide', 'ppm')], ['sensor.air_co2', '600', being('carbon_dioxide', 'ppm')]],
    Plain: ['hall', 'zha', ['sensor.plain_temperature', '21', being('temperature', '°C')], ['sensor.plain_humidity', '40', being('humidity', '%')]],
    House: ['hall', 'examplealarm', ['alarm_control_panel.house', 'disarmed'], ...['door', 'window', 'garage_door', 'opening'].map((sort): Entity => [`binary_sensor.zone_${sort}`, 'off', being(sort)])],
  });
  const settings = { version: 2, rooms: { hall: { area: 'hall', temperature: 'sensor.air_temperature' }, den: { name: 'Den', temperature: 'sensor.plain_temperature' } } } as Settings;
  const offered = (set: Settings) => offersOf(hass, set).flatMap(({ as }) => (as ? [`${as.kind} ${as.entity} ${as.tab ?? ''}`.trim()] : []));
  assert.deepEqual(offered(settings).sort(), [
    'door binary_sensor.zone_door', 'other alarm_control_panel.house security', 'other binary_sensor.zone_garage_door security', 'other binary_sensor.zone_opening security',
    'other binary_sensor.zone_window security', 'other sensor.air_co',
  ]);
  const taken = { ...settings, devices: [{ id: 'air', kind: 'other', entity: 'sensor.air_co2' }] } as unknown as Settings;
  assert.ok(!offered(taken).includes('other sensor.air_co'), 'one that is a device already has the rest in its fields');
});

test('a device without a room, a place and a tab that the home has is only in the list of all devices', () => {
  const lamp = (device: object) => ({ kind: 'other', ...device });
  assert.deepEqual([{}, { room: 'hall' }, { at: [1, 2] }, { tab: 'energy' }, { tab: 'security' }].map((one) => isNowhere(['home', 'energy'], lamp(one))), [true, false, false, false, true]);
  assert.equal(isNowhere(undefined, { kind: 'vacuum' }), false, 'a robot has Chores');
});

test('what an LLM is told about a device has its states and what it lacks, and no texts of its own', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Router: ['hall', 'examplenet', ['sensor.router_network', 'Our Secret Wifi'], ['sensor.router_speed', '94.5', { unit_of_measurement: 'Mbit/s' }], ['sensor.router_state', 'connected', { options: ['connected', 'away'] }],
      ['sensor.router_guests', 'hiddenplace'], ['sensor.router_latitude', '64.1'], ['select.router_channel', 'myroom'], ['switch.router_guest_net', 'on'],
      ['button.router_ring', '2026-12-20T03:12:00Z'],
      ['device_tracker.router_phone', 'home'], ['sensor.router_address', '10.1.2.3', {}, DETAIL], ['camera.router', 'idle']],
    Washer: ['hall', 'smartthings', ['sensor.washer_machine_state', 'run'], ['button.washer_start', 'unknown']],
  });
  const [router, washer] = ['Router', 'Washer'].map((name) => inventory(hass).find((one) => one.name === name)!);
  const text = requestAbout(hass, router);
  assert.match(text, /docs\/devices\.md/);
  assert.match(text, /It is about this device:\n- Router, Example One\n- Integration: examplenet\n- Area: Hall\n/);
  assert.match(text, /sensor\.router_speed · 94\.5 Mbit\/s\n/);
  assert.match(text, /sensor\.router_state · connected\n/);
  assert.match(text, /switch\.router_guest_net · on\n/);
  assert.match(text, /sensor\.router_network · \(a text\)\n/, 'it is there, and what it says isn’t');
  assert.doesNotMatch(text, /Secret|10\.1\.2\.3|hiddenplace|myroom|64\.1|03:12|router_phone · |camera\.router · /);
  const about = requestAbout(hass, washer, { id: 'washer', kind: 'appliance', type: 'washer', entity: 'sensor.washer_machine_state', at: [1, 2], entities: { pause: 'button.gone' } } as never);
  assert.match(about, /In the settings:\n- \{"id":"washer",(?!.*"at")/);
  assert.match(about, /What the cards lack for it:\n- Works with the basics.*\n- Not in Home Assistant: button\.gone\n- No entity for: .*Starts it/);
  assert.match(about, /What I want: $/);
  const connected = requestAbout({}, undefined, { id: 'washer', kind: 'appliance', type: 'washer', module: 'home-connect', entity: 'sensor.w_operation_state' } as never);
  assert.match(connected, /No entity for: (?!.*What it is doing).*Starts it/, 'what stands for it is there');
});

test('the form shows the request before it is copied, and Back leads to the device again', () => {
  const hass = mixed(), form = new DevicesForm({ version: 2, rooms: {}, devices: [{ id: 'garage', kind: 'other', entity: 'cover.garage' }] } as unknown as Settings, hass);
  form.act({ do: 'open', n: '0' });
  form.act({ do: 'ask', n: '0' });
  assert.match(textOf(form.html()), /Ask an LLM about .*<pre class="ask all">.*cover\.garage · garage · closed.*data-a="ask"/s);
  form.act({ do: 'asked' });
  assert.match(textOf(form.html()), /Replaced by another one/);
  form.act({ do: 'ask', device: 'Doorbell' });
  assert.match(textOf(form.html()), /Tells only when something happens/);
  assert.equal(form.changed, false);
  form.input({ name: 'wanted', value: 'x', dataset: {} } as unknown as FormField);
});
