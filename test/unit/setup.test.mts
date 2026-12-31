// Setting up a home: finding what Home Assistant has, first settings from it, and how settings and home fit together.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Settings } from '../../config/load.mts';
import { readSettings } from '../../config/load.mts';
import { draft, idFrom } from '../../src/features/setup/draft.ts';
import { inventory } from '../../src/features/setup/inventory.ts';
import type { SetupHass } from '../../src/features/setup/inventory.ts';
import { report, reportLines } from '../../src/features/setup/report.ts';
import { readHome } from '../../src/home/home.ts';
import { usedEntities } from '../../src/home/used.ts';
import { homeWith } from './made-home.mts';
import type { Entity } from './made-home.mts';

/** Somebody hid an entity in Home Assistant. */
function withHidden(id: string, hass: SetupHass): SetupHass {
  Object.assign(hass.entities![id]!, { hidden: true });
  return hass;
}
const flat = () => withHidden('light.stue', homeWith({ stue: 'Stüe', bath: 'Bathroom' }, {
  'Ceiling group': [null, 'group', ['light.stue', 'on', { entity_id: ['light.a', 'light.c'] }], ['light.everything', 'on', { entity_id: ['light.a', 'light.c', 'light.bath'] }]],
  'Bath lamp': ['bath', 'zha', ['light.bath']],
  'Lamp A': ['stue', 'zha', ['light.a']],
  'Lamp C': ['stue', 'zha', ['light.c']],
  'Air sensor': ['stue', 'zha', ['sensor.stue_air', '21', { device_class: 'temperature' }], ['sensor.stue_damp', '40', { device_class: 'humidity' }]],
  'A radiator': ['stue', 'zha', ['climate.stue', 'heat'], ['sensor.a_radiator_temperature', '25', { device_class: 'temperature' }]],
  Robbie: ['stue', 'examplebot', ['vacuum.robbie', 'docked'], ['sensor.robbie_battery', '80']],
  'Dish machine': ['stue', 'smartthings', ['sensor.dish_machine_state', 'stop'], ['sensor.dish_completion_time', '2026-12-20T10:00:00Z']],
  Washer: ['bath', 'homeconnect_direct', ['sensor.w_operation_state', 'ready'], ['select.w_selected_program', 'unknown'], ['sensor.w_dry_level', '0'], ['button.w_start', 'unknown']],
  Smoke: ['bath', 'zha', ['binary_sensor.smoke', 'off', { device_class: 'smoke' }]],
  Mower: [null, 'husqvarna', ['lawn_mower.garden', 'docked']],
  Speaker: ['stue', 'sonos', ['media_player.speaker', 'idle', { device_class: 'speaker' }]],
  Plug: ['bath', 'zha', ['sensor.plug_battery', '50', { device_class: 'battery' }]],
}));

test('each device gets the kind and module that suit it, and how far the support goes', () => {
  const found = Object.fromEntries(inventory(flat()).map((d) => [d.name, [d.kind, d.support, d.module, d.type].filter(Boolean).join(' ')]));
  assert.deepEqual(found, {
    'A radiator': 'none', 'Air sensor': 'none', 'Bath lamp': 'none', 'Ceiling group': 'none', 'Dish machine': 'appliance basics dishwasher', 'Lamp A': 'none', 'Lamp C': 'none', Mower: 'other basics', Plug: 'none',
    Robbie: 'vacuum basics', Smoke: 'smoke full', Speaker: 'player basics', Washer: 'appliance full home-connect washer',
  });
});

test('first settings come from the areas and devices, have no mistakes, and say what to ask', () => {
  const hass = flat();
  const { settings, questions } = draft(hass);
  const { home, problems } = readHome(settings, { areas: hass.areas, timeZone: 'Europe/Oslo' });
  assert.deepEqual(problems, []);
  assert.deepEqual(settings.rooms.stue, { area: 'stue', light: 'light.stue', temperature: 'sensor.stue_air', humidity: 'sensor.stue_damp', climate: 'climate.stue' });
  assert.equal(home?.rooms[0]?.name, 'Stüe');
  const washer = settings.devices?.find((d) => d.id === 'washer');
  assert.deepEqual(washer, { id: 'washer', name: 'Washer', kind: 'appliance', type: 'washer', room: 'bathroom', entity: 'sensor.w_operation_state', module: 'home-connect', entities: { program: 'select.w_selected_program', start: 'button.w_start' } });
  assert.equal(settings.rooms.bathroom?.light, 'light.bath');
  assert.match(questions.join('\n'), /which temperature sensor counts\? Taken: sensor\.stue_air/);
  assert.match(questions.join('\n'), /Robbie: which rooms may it clean\?/);
});

test('only a device that says what it is becomes an appliance, and one that might be is asked about', () => {
  const hass = homeWith({ cellar: 'Cellar' }, {
    Printer: ['cellar', 'ipp', ['sensor.printer_status', 'idle']],
    'Laundry machine': ['cellar', 'lg_thinq', ['sensor.lm_current_status', 'running']],
    'Tumble dryer': ['cellar', 'smartthings', ['sensor.td_machine_state', 'stop']],
    'Coffee corner': ['cellar', 'home_connect', ['sensor.cc_operation_state', 'ready']],
  });
  const types = Object.fromEntries(inventory(hass).map((d) => [d.name, d.type]));
  assert.deepEqual(types, { Printer: undefined, 'Laundry machine': 'washer', 'Tumble dryer': 'dryer', 'Coffee corner': undefined });
  const { settings, questions } = draft(hass);
  assert.deepEqual(settings.devices?.map((d) => d.id), ['laundry-machine', 'tumble-dryer']);
  assert.match(questions.join('\n'), /Is one of these a washer, dryer or dishwasher: Coffee corner\?/);
});

test('IDs are made of plain letters, whatever the name, and never twice', () => {
  assert.equal(idFrom('Þvottahús & bað'), 'thvottahus-bad');
  assert.deepEqual(['1. Etage', '2nd bedroom', '2.'].map((name) => idFrom(name)), ['etage-1', 'bedroom-2nd', 'item']);
  assert.deepEqual([idFrom('厨房'), idFrom('厨房', new Set(), 'chu_fang')], ['item', 'chu-fang']);
  assert.equal(idFrom('Kitchen', new Set(['kitchen', 'kitchen-2'])), 'kitchen-3');
});

test('the report names what is gone, what could be added, and what no card has anything for', () => {
  const hass = flat();
  const { settings } = draft(hass);
  settings.rooms.stue!.humidity = 'sensor.renamed';
  settings.devices = settings.devices!.filter((d) => d.kind !== 'smoke').map((d) => {
    if (d.id !== 'washer') return d;
    const { module: _, ...basics } = d as typeof d & { module?: string };
    return basics;
  }) as NonNullable<Settings['devices']>;
  const { home } = readHome(settings, { areas: hass.areas });
  const text = reportLines(report(hass, settings, home!)).map(({ title, lines }) => `${title}: ${lines.join(' | ')}`);
  assert.deepEqual(text, [
    'Not in Home Assistant: sensor.renamed (rooms.stue.humidity)',
    'Can do more with a module: Washer (Example One): "module": "home-connect"',
    'Works with the basics. A module would bring the rest: Dish machine (Example One) | Robbie (Example One)',
    'Could be added: Smoke (Example One): {"kind":"smoke","room":"bathroom","entity":"binary_sensor.smoke"}',
  ]);
});

const seen = (hass: SetupHass) => inventory(hass).map((d) => [d.name, d.kind ?? (d.unclear ? 'unclear' : 'none'), d.entity ?? d.switches?.join() ?? ''].join(': '));
const say = (hass: SetupHass, settings: unknown) => reportLines(report(hass, settings, readHome(settings, { areas: hass.areas }).home!)).map(({ title, lines }) => `${title}: ${lines.join(' | ')}`);
const being = (device_class: string, friendly_name?: string) => ({ device_class, ...(friendly_name && { friendly_name }) });

test('an area may have any ID that Home Assistant gives one', () => {
  const hass = homeWith({ '2nd_bedroom': '2nd bedroom', '5d3c2b1a0f': 'Office' }, { Lamp: ['2nd_bedroom', 'hue', ['light.lamp']] });
  const { settings } = draft(hass);
  const { home, problems } = readHome(settings, { areas: hass.areas });
  assert.deepEqual(problems, []);
  assert.deepEqual(home?.rooms.map(({ id, name }) => `${id} ${name}`), ['office Office', 'bedroom-2nd 2nd bedroom'].sort((a) => (a.startsWith('bedroom') ? -1 : 1)));
});

test('a device can be several things, and one without a device counts too', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Shutters: ['hall', 'shelly', ['cover.left', 'open', being('shutter', 'Left shutter')], ['cover.right', 'open', being('shutter', 'Right shutter')]],
    Alarm: ['hall', 'nest_protect', ['binary_sensor.a_smoke', 'off', being('smoke')], ['binary_sensor.a_co', 'on', being('carbon_monoxide')]],
    Bell: ['hall', 'ring', ['camera.bell', 'idle'], ['switch.bell_chime', 'on', {}, { entity_category: 'config' }]],
    Washer: ['hall', 'examplewash', ['sensor.washer_machine_state', 'run'], ['binary_sensor.washer_door', 'off', being('door')]],
  });
  hass.states = { ...hass.states, 'cover.template': { state: 'open', attributes: being('blind', 'Made of a template') }, 'cover.all': { state: 'open', attributes: { entity_id: ['cover.left', 'cover.right'] } } };
  assert.deepEqual(seen(hass), [
    'Alarm: smoke: binary_sensor.a_smoke', 'Alarm: carbon-monoxide: binary_sensor.a_co', 'Bell: camera: camera.bell', 'Left shutter: cover: cover.left',
    'Made of a template: cover: cover.template', 'Right shutter: cover: cover.right', 'Washer: appliance: sensor.washer_machine_state',
  ]);
  const { settings } = draft(hass);
  settings.devices = settings.devices!.filter(({ entity }) => !['cover.right', 'binary_sensor.a_co'].includes(entity));
  assert.match(say(hass, settings).join('\n'), /Could be added: Alarm.*binary_sensor\.a_co.* \| Right shutter.*cover\.right/);
});

test('a device of no kind of its own is offered once, whatever else it brings, and counts as used by any of its entities', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Purifier: ['hall', 'examplefan', ['fan.purifier', 'on'], ['humidifier.purifier', 'on'], ['sensor.purifier_dust', '4']],
    'Fan with a lamp': ['hall', 'examplefan', ['fan.ceiling', 'off'], ['light.ceiling', 'on']],
    Garage: ['hall', 'examplegate', ['cover.garage', 'closed', being('garage')]],
  });
  assert.deepEqual(seen(hass), ['Fan with a lamp: other: fan.ceiling', 'Garage: other: cover.garage', 'Purifier: other: humidifier.purifier']);
  const { settings, questions } = draft(hass);
  assert.match(questions.join('\n'), /Which of these should be on the screens: Fan with a lamp, Garage, Purifier\?/);
  settings.devices = [{ id: 'purifier', kind: 'other', entity: 'sensor.purifier_dust' }];
  assert.deepEqual(say(hass, settings), [
    'Could be added: Fan with a lamp (Example One): {"kind":"other","room":"hall","entity":"fan.ceiling"} | Garage (Example One): {"kind":"other","room":"hall","tab":"security","entity":"cover.garage"}',
  ], 'the lamp is in use, its fan isn’t');
});

test('whatever is on no screen is named: detectors, windows, plugs, lights and thermostats without an area', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Lamp: ['hall', 'hue', ['light.hall']], Lost: [null, 'hue', ['light.lost']], Heat: [null, 'ecobee', ['climate.lost', 'heat']],
    Led: ['hall', 'zha', ['light.led', 'on', {}, { entity_category: 'config' }]], Leak: ['hall', 'zha', ['binary_sensor.leak', 'on', being('moisture')]],
    Window: ['hall', 'zha', ['binary_sensor.window', 'on', being('window')]], Plug: ['hall', 'zha', ['switch.plug']],
  });
  const { settings, questions } = draft(hass);
  assert.deepEqual(settings.rooms, { hall: { area: 'hall', light: 'light.hall' } });
  assert.deepEqual(settings.devices?.map(({ kind, entity, tab }) => [kind, entity, tab]), [['leak', 'binary_sensor.leak', undefined], ['other', 'binary_sensor.window', 'security']]);
  assert.match(questions.join('\n'), /Which rooms are these in: climate\.lost, light\.lost\?/);
  assert.match(questions.join('\n'), /Do these all notice a leak: Leak\?/);
  assert.deepEqual(say(hass, settings), [
    'Lights and thermostats in no room: climate.lost | light.lost',
    'Switches on no screen. One can be a button in actions, or a light of a room: switch.plug',
  ]);
  delete settings.devices;
  assert.match(say(hass, settings).join('\n'), /Could be added: Leak/);
});

test('the options of a device and the radiators of a room’s thermostat are not what is missing', () => {
  const modes = (...hvac_modes: string[]) => ({ hvac_modes });
  const named = (friendly_name: string) => ({ friendly_name });
  const hass = homeWith({ hall: 'Hall', den: 'Den' }, {
    // One hidden radiator, one that isn't, and a cooler: only the cooler can do more than the room's thermostat.
    Thermostat: ['hall', 'example_thermostat', ['climate.hall', 'heat', modes('heat', 'off')], ['binary_sensor.hall_window', 'off', being('window')]],
    'Hidden radiator': ['hall', 'zha', ['climate.hidden', 'heat', modes('heat', 'off'), { hidden: true }], ['switch.hidden_smart_control', 'off', named('Hidden radiator Smart control')]],
    Radiator: ['hall', 'zha', ['climate.radiator', 'heat', modes('off', 'auto', 'heat')]],
    Cooler: ['hall', 'zha', ['climate.cooler', 'off', modes('off', 'heat_cool')]],
    // A room without a thermostat of its own.
    'Den radiator': ['den', 'zha', ['climate.den_radiator', 'heat', modes('heat', 'off')]],
    Eye: ['hall', 'zha', ['binary_sensor.eye', 'on', being('occupancy')], ['switch.eye_adaptive', 'on', named('Eye Adaptive')]],
    'Wall switch': ['hall', 'zha', ['binary_sensor.wall', 'on', being('motion')], ['switch.wall', 'on', named('Wall switch')], ['switch.wall_led', 'on', named('Wall switch Led')]],
    Plug: ['hall', 'zha', ['switch.plug', 'on', named('Plug')], ['light.plug_led', 'on', {}, { entity_category: 'config' }]],
    Bridge: [null, 'mqtt', ['switch.bridge_permit_join', 'off', named('Bridge Permit join')]],
    'Two outputs': ['hall', 'zha', ['switch.output_1', 'on', named('Two outputs Left')], ['switch.output_2', 'on', named('Two outputs Right')]],
  });
  Object.assign(hass.devices!['Two outputs']!, { via_device_id: 'Bridge' });
  const settings = { version: 2, rooms: { hall: { area: 'hall', climate: 'climate.hall' }, den: { area: 'den' } } };
  const switches = 'Switches on no screen. One can be a button in actions, or a light of a room: switch.plug | switch.output_1 | switch.output_2 | switch.wall';
  assert.deepEqual(say(hass, settings), [
    'Lights and thermostats in no room: climate.cooler | climate.den_radiator', 'Only readings, on no screen yet: Eye (Example One): Eye', switches,
  ]);

  // A thermostat that is gone covers nothing.
  delete (hass.states as Record<string, unknown>)['climate.hall'];
  assert.match(say(hass, settings).join('\n'), /in no room: climate\.cooler \| climate\.den_radiator \| climate\.radiator/);
});

test('a room with two thermostats is asked about, because it shows one', () => {
  const { settings, questions } = draft(homeWith({ hall: 'Hall' }, { A: ['hall', 'zha', ['climate.a', 'heat']], B: ['hall', 'zha', ['climate.b', 'heat']] }));
  assert.equal(settings.rooms.hall?.climate, 'climate.a');
  assert.match(questions.join('\n'), /Hall: which thermostat counts\? Taken: climate\.a, not climate\.b/);
});

test('a home without areas is told why it has no rooms', () => {
  const { settings, questions } = draft(homeWith({}, { Lamp: [null, 'hue', ['light.lamp']] }));
  assert.deepEqual(settings.rooms, {});
  assert.match(questions.join('\n'), /Home Assistant has no areas/);
  assert.match(questions.join('\n'), /Which rooms are these in: light\.lamp\?/);
});

test('entities are found by what the integration calls them, in whatever language their IDs are', () => {
  const key = (translation_key: string) => ({ translation_key });
  const hass = homeWith({ kueche: 'Küche' }, {
    Dishwasher: ['kueche', 'home_connect', ['sensor.dishwasher_betriebszustand', 'run', {}, key('operation_state')], ['select.dishwasher_ausgewahltes_programm', 'x', {}, key('selected_program')]],
    Geschirrspüler: ['kueche', 'home_connect', ['sensor.geschirrspuler_betriebszustand', 'run', {}, key('operation_state')]],
    Trockner: ['kueche', 'smartthings', ['sensor.trockner_auftrag', 'none', {}, key('dryer_job_state')], ['sensor.trockner_zustand', 'run', {}, key('dryer_machine_state')]],
    Waschmaschine: ['kueche', 'miele', ['sensor.waschmaschine', 'in_use', {}, key('status')]], 'Washing machine': ['kueche', 'miele', ['sensor.washing_machine', 'in_use', {}, key('status')]],
    Robbie: ['kueche', 'examplebot', ['vacuum.robbie', 'docked'], ['sensor.robbie_batterie', '90', being('battery')]],
  });
  const found = Object.fromEntries(inventory(hass).map((d) => [d.name, d]));
  assert.deepEqual([found.Dishwasher?.entity, found.Dishwasher?.roles.program], ['sensor.dishwasher_betriebszustand', 'select.dishwasher_ausgewahltes_programm']);
  assert.deepEqual([found.Trockner?.type, found.Trockner?.entity], ['dryer', 'sensor.trockner_zustand'], 'the step of a job is none between two jobs');
  assert.equal(found['Washing machine']?.entity, 'sensor.washing_machine');
  assert.equal(found.Robbie?.roles.battery, 'sensor.robbie_batterie');
  // Nothing says in English what it is: then somebody has to.
  assert.ok(found['Geschirrspüler']?.unclear);
  assert.match(draft(hass).questions.join('\n'), /Is one of these a washer, dryer or dishwasher: Geschirrspüler\?/);
});

test('a car is one device of its own: none of its parts is the room’s, or the front door’s', () => {
  const gps = { source_type: 'gps' }, warm = being('temperature');
  const car: Entity[] = [['climate.car_cabin', 'off'], ['sensor.car_inside', '14', warm], ['lock.car_cable', 'unlocked'], ['cover.car_port', 'closed', being('door')], ['switch.car_charge'],
    ['binary_sensor.car_seat', 'off', being('occupancy')], ['sensor.car_battery', '15', being('battery')]];
  const hass = homeWith({ garage: 'Garage' }, { Car: ['garage', 'carmaker', ...car, ['device_tracker.car', 'home', gps]], Bike: ['garage', 'bikemaker', ['lock.bike'], ['sensor.bike_odometer', '812']] });
  assert.deepEqual(seen(hass), ['Bike: other: lock.bike', 'Car: other: sensor.car_battery']);
  const { settings } = draft(hass);
  assert.deepEqual(settings.rooms, { garage: { area: 'garage' } });
  assert.deepEqual(say(hass, settings), [], 'its climate isn’t missing in a room either');
  // A router says of a thermostat that it is connected, and a phone moves without being ridden.
  const others = homeWith({ hall: 'Hall' }, {
    Thermostat: ['hall', 'x', ['climate.hall', 'heat'], ['device_tracker.hall', 'home', { source_type: 'router' }]], Phone: ['hall', 'mobile', ['device_tracker.phone', 'home', gps], ['sensor.phone_battery', '9', being('battery')]],
  });
  assert.equal(draft(others).settings.rooms.hall?.climate, 'climate.hall');
  assert.deepEqual(seen(others), ['Phone: none: ', 'Thermostat: none: ']);
});

test('a car stays a car when somebody hides where it is, or when it doesn’t say, and the lock of its cable is no door', () => {
  const parts: Entity[] = [['sensor.car_battery', '62', being('battery')], ['climate.car_cabin', 'off'], ['sensor.car_inside_temperature', '9', being('temperature')], ['lock.car_doors', 'locked']];
  const garage = (...entities: Entity[]) => homeWith({ garage: 'Garage' }, { Car: ['garage', 'x', ...entities] });
  for (const hass of [garage(...parts, ['device_tracker.car', 'home', { source_type: 'gps' }]),
    garage(...parts, ['device_tracker.car', 'home', { source_type: 'gps' }, { hidden: true }]), garage(...parts)]) {
    assert.deepEqual(seen(hass), ['Car: other: sensor.car_battery']);
    assert.deepEqual(draft(hass).settings.rooms, { garage: { area: 'garage' } }, 'nothing of it is the garage’s');
  }
  assert.deepEqual(seen(garage(['lock.ev_charge_cable', 'locked'], ['sensor.ev_charge_level', '40', being('battery')], ['binary_sensor.ev_plugged_in', 'on', being('plug')])), ['Car: other: sensor.ev_charge_level']);
  // A lock with a battery of its own and a thermostat with one are no cars.
  assert.deepEqual(seen(garage(['lock.front_door', 'locked'], ['sensor.front_door_battery', '80', being('battery')])), ['Car: lock: lock.front_door']);
  assert.equal(draft(garage(['climate.hall', 'heat'], ['sensor.hall_battery', '80', being('battery')])).settings.rooms.garage?.climate, 'climate.hall');
});

test('a washer that reads one machine and has the buttons of another needs repair, and one on a plug of its own doesn’t', () => {
  const machine = (id: string): [string, string, ...Entity[]] => ['cellar', 'x', [`sensor.${id}_machine_state`, 'ready'], [`button.${id}_start`, 'unknown'], [`sensor.${id}_remaining_time`, '4']];
  const hass = homeWith({ cellar: 'Cellar' }, { 'Old washer': machine('old_washer'), 'New washer': machine('new_washer'), Plug: ['cellar', 'zha', ['switch.plug']] });
  const washer = (entity: string, entities: object) => ({ version: 2, rooms: { cellar: { area: 'cellar' } }, devices: [{ id: 'washer', kind: 'appliance', type: 'washer', name: 'Washer', entity, entities }] });
  const repairs = (settings: unknown) => say(hass, settings).filter((line) => line.startsWith('Two machines'));
  assert.deepEqual(repairs(washer('sensor.new_washer_machine_state', { start: 'button.old_washer_start', time_left: 'sensor.new_washer_remaining_time' })),
    ['Two machines in one device. The buttons of the other one are left out until one is chosen: Washer: button.old_washer_start belongs to Old washer']);
  assert.deepEqual(repairs(washer('sensor.new_washer_machine_state', { start: 'button.new_washer_start', power: 'switch.plug' })), []);
  (hass.states as Record<string, unknown>)['button.new_washer_start'] = { state: 'unknown', attributes: { device_class: 'restart' } };
  const restarts = say(hass, washer('sensor.new_washer_machine_state', { start: 'button.new_washer_start' })).filter((line) => line.startsWith('A button that starts'));
  assert.match(restarts.join('\n'), /^[^\n]*: Washer: button\.new_washer_start$/);
});

test('the first draft asks about buttons whose names don’t say what they do', () => {
  const { settings, questions } = draft(homeWith({ cellar: 'Cellar' }, { Washer: ['cellar', 'x', ['sensor.washer_machine_state', 'ready'], ['button.washer_delayed_start', 'unknown'], ['button.washer_restart', 'unknown']] }));
  assert.equal(settings.devices?.[0] && 'entities' in settings.devices[0], false);
  assert.match(questions.join('\n'), /Washer: do any of these start, pause, stop or switch it: button\.washer_delayed_start\?/);
});

test('every entity of the settings is checked, and nothing that only looks like one', () => {
  const used = usedEntities(readSettings('example'));
  for (const id of ['light.demo_bedroom_ceiling', 'binary_sensor.demo_ikea_motion_sensor_occupancy', 'script.demo_goodnight', 'sensor.demo_hot_tub_power', 'weather.demo_forecast_home']) assert.ok(used.has(id), id);
  assert.equal(used.get('light.demo_kitchen'), 'rooms.kitchen.light');
  assert.deepEqual([...usedEntities({ name: 'sensor.like', films: { saved: 'scene.only_during_a_film' }, plan: { artwork: 'a.b' } })], []);
});

test('display field names can also be valid room IDs and device roles', () => {
  const ids = usedEntities({ rooms: { name: { name: 'sensor.skip', temperature: 'sensor.keep' }, rooms: { name: 'sensor.skip' } }, devices: [{ entities: { saved: 'sensor.other' } }] });
  assert.deepEqual([...ids.keys()], ['sensor.keep', 'sensor.other']);
});
