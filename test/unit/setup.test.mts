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

/** Somebody hid an entity in Home Assistant. */
function withHidden(id: string, hass: SetupHass): SetupHass {
  Object.assign(hass.entities![id]!, { hidden: true });
  return hass;
}
/** A made-up flat: [device, area, integration, its entities with a state and attributes]. */
type Entity = [id: string, state?: string, attributes?: Record<string, unknown>];
function homeWith(areas: Record<string, string>, devices: Record<string, [area: string | null, platform: string, ...entities: Entity[]]>): SetupHass {
  const hass = { states: {} as Record<string, unknown>, entities: {} as Record<string, unknown>, devices: {} as Record<string, unknown>, areas: {} as Record<string, unknown> };
  for (const [id, name] of Object.entries(areas)) hass.areas[id] = { name, icon: null, temperature_entity_id: null, humidity_entity_id: null };
  for (const [name, [area, platform, ...entities]] of Object.entries(devices)) {
    hass.devices[name] = { name, area_id: area, manufacturer: 'Example', model: 'One' };
    for (const [id, state = 'on', attributes = {}] of entities) {
      hass.states[id] = { state, attributes };
      hass.entities[id] = { device_id: name, platform, area_id: null };
    }
  }
  return hass as SetupHass;
}
const flat = () => withHidden('light.stue', homeWith({ stue: 'Stüe', bath: 'Bathroom' }, {
  'Ceiling group': [null, 'group', ['light.stue', 'on', { entity_id: ['light.a', 'light.c'] }], ['light.everything', 'on', { entity_id: ['light.a', 'light.c', 'light.bath'] }]],
  'Bath lamp': ['bath', 'zha', ['light.bath']],
  'Lamp A': ['stue', 'zha', ['light.a']],
  'Lamp C': ['stue', 'zha', ['light.c']],
  'Air sensor': ['stue', 'zha', ['sensor.stue_air', '21', { device_class: 'temperature' }], ['sensor.stue_damp', '40', { device_class: 'humidity' }]],
  'A radiator': ['stue', 'zha', ['climate.stue', 'heat'], ['sensor.a_radiator_temperature', '25', { device_class: 'temperature' }]],
  Robbie: ['stue', 'roborock', ['vacuum.robbie', 'docked'], ['sensor.robbie_battery', '80']],
  'Dish machine': ['stue', 'smartthings', ['sensor.dish_machine_state', 'stop'], ['sensor.dish_completion_time', '2026-12-20T10:00:00Z']],
  Washer: ['bath', 'home_connect', ['sensor.w_operation_state', 'ready'], ['select.w_selected_program', 'unknown'], ['sensor.w_dry_level', '0'], ['button.w_start', 'unknown']],
  Smoke: ['bath', 'zha', ['binary_sensor.smoke', 'off', { device_class: 'smoke' }]],
  Mower: [null, 'husqvarna', ['lawn_mower.garden', 'docked']],
  Speaker: ['stue', 'sonos', ['media_player.speaker', 'idle', { device_class: 'speaker' }]],
  Plug: ['bath', 'zha', ['sensor.plug_battery', '50', { device_class: 'battery' }]],
}));

test('each device gets the kind and module that suit it, and how far the support goes', () => {
  const found = Object.fromEntries(inventory(flat()).map((d) => [d.name, [d.kind, d.support, d.module, d.type].filter(Boolean).join(' ')]));
  assert.deepEqual(found, {
    'A radiator': 'none', 'Air sensor': 'none', 'Bath lamp': 'none', 'Ceiling group': 'none', 'Dish machine': 'appliance basics dishwasher', 'Lamp A': 'none', 'Lamp C': 'none', Mower: 'none', Plug: 'none', 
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
  assert.equal(idFrom('1. Etage'), 'etage');
  assert.equal(idFrom('厨房'), 'item');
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
    'No card for these yet. Offer to build one: Mower (Example One): a lawn mower',
  ]);
});

test('every entity of the settings is checked, and nothing that only looks like one', () => {
  const used = usedEntities(readSettings('example'));
  for (const id of ['light.demo_bedroom_ceiling', 'binary_sensor.demo_ikea_motion_sensor_occupancy', 'script.demo_goodnight', 'sensor.demo_hot_tub_power', 'weather.demo_forecast_home']) assert.ok(used.has(id), id);
  assert.equal(used.get('light.demo_kitchen'), 'rooms.kitchen.light');
  assert.deepEqual([...usedEntities({ name: 'sensor.like', films: { saved: 'scene.only_during_a_film' }, plan: { artwork: 'a.b' } })], []);
});
