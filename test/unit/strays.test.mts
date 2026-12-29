// Buttons of another machine, or that start the device itself anew: left out on every card, whatever the settings from before say.

import assert from 'node:assert/strict';
import test from 'node:test';
import { choicesOf, commandOf, offerOf, readAppliance } from '../../src/devices/appliance/index.ts';
import type { Appliance, Press } from '../../src/devices/appliance/index.ts';
import type { VacuumCommand } from '../../src/devices/vacuum/types.ts';
import { VacuumControl } from '../../src/devices/vacuum/index.ts';
import { inventory } from '../../src/features/setup/inventory.ts';
import type { SetupHass } from '../../src/features/setup/inventory.ts';
import { mixedIn, replacedBy } from '../../src/features/setup/replace-device.ts';
import { readHome } from '../../src/home/home.ts';
import type { Settings } from '../../src/home/settings.ts';
import { homeWith } from './made-home.mts';
import type { Entity } from './made-home.mts';

const cellar = (...buttons: Entity[]) => homeWith({ cellar: 'Cellar' }, {
  'Old washer': ['cellar', 'x', ['sensor.old_washer_machine_state', 'ready'], ['button.old_washer_start', 'unknown'], ['switch.old_washer_power', 'off']],
  'New washer': ['cellar', 'x', ['sensor.new_washer_machine_state', 'ready'], ...buttons],
  Plug: ['cellar', 'zha', ['switch.plug', 'on'], ['sensor.plug_power', '3', { unit_of_measurement: 'W' }]], Finger: ['cellar', 'ble', ['button.finger_press', 'unknown']],
});
const washer = (entities: Record<string, string>, entity = 'sensor.new_washer_machine_state') => ({ id: 'w', kind: 'appliance', type: 'washer', name: 'Washer', entity, entities }) as unknown as Appliance;
/** The buttons that it has, and what each is sent to. */
const offered = (hass: SetupHass, one: Appliance) => Object.fromEntries((['power', 'start', 'pause', 'stop'] as Press[]).flatMap((press) => {
  const offer = offerOf(hass as never, one, press);
  return offer ? [[press, offer.call[2].entity_id]] : [];
}));

test('a new washer’s state never comes with the old one’s buttons, and stays', () => {
  const hass = cellar(['button.new_washer_stop', 'unknown']), one = washer({ start: 'button.old_washer_start', power: 'switch.old_washer_power', stop: 'button.new_washer_stop' });
  assert.deepEqual(offered(hass, one), { stop: 'button.new_washer_stop' });
  assert.equal(readAppliance(hass as never, one).off, false, 'the old one is off, and that says nothing about this one');
  assert.equal(commandOf(hass as never, one, { do: 'start' }), undefined);
  assert.deepEqual(choicesOf(hass as never, one), []);
});

test('a plug, a finger robot and a helper serve any machine, and so does everything where Home Assistant knows no devices', () => {
  const hass = cellar(), helped = washer({ start: 'button.finger_press', power: 'switch.plug' });
  assert.deepEqual(offered(hass, helped), { power: 'switch.plug', start: 'button.finger_press' });
  const byPlug = commandOf(hass as never, washer({ start: 'button.old_washer_start' }, 'sensor.plug_power'), { do: 'start' });
  assert.deepEqual(byPlug?.[2], { entity_id: 'button.old_washer_start' }, 'known by its plug, and the only machine here');
  assert.deepEqual(offered({ states: hass.states } as SetupHass, washer({ start: 'button.old_washer_start' })), { start: 'button.old_washer_start' });
});

test('another machine is known by the settings and by what it has, whatever it is called and in any language', () => {
  const parts = (id: string, state: string): [string, string, ...Entity[]] => ['cellar', 'x', [`sensor.${id}_status`, state], [`switch.${id}_power`, 'on'], [`button.${id}_start`, 'unknown'], [`button.${id}_stop`, 'unknown']];
  for (const [a, b] of [['washer_a', 'washer_b'], ['alpha', 'beta'], ['waschmaschine_alt', 'waschmaschine_neu']] as const) {
    const hass = homeWith({ cellar: 'Cellar' }, { [a]: parts(a, 'running'), [b]: parts(b, 'ready') });
    const mixed = { start: `button.${a}_start`, power: `switch.${a}_power`, stop: `button.${b}_stop` }, two = washer(mixed, `sensor.${b}_status`), one = { ...washer({}, `sensor.${a}_status`), id: 'a' };
    for (const devices of [[one, two], [two]]) {
      const home = readHome({ version: 2, rooms: {}, devices } as never).home!, here = home.devices.find(({ id }) => id === 'w') as Appliance;
      assert.deepEqual(offered(hass, here), { stop: `button.${b}_stop` }, `${a}, ${devices.length} in the settings`);
      assert.deepEqual(mixedIn(hass, home.devices).map(({ entity, other }) => [entity, other]), [[mixed.start, a], [mixed.power, a]], 'and the page says so');
    }
  }
});

test('in the settings the other machine may be known by its plug: then its own switch is taken, and not the whole power strip', () => {
  const hass = homeWith({ cellar: 'Cellar' }, {
    Strip: ['cellar', 'x', ...[1, 2, 3].flatMap((n): Entity[] => [[`switch.strip_${n}`, 'on'], [`sensor.strip_${n}_power`, '3', { unit_of_measurement: 'W' }]])],
    Smart: ['cellar', 'x', ['sensor.smart_status', 'ready'], ['button.smart_start', 'unknown'], ['button.smart_stop', 'unknown']],
  });
  const dryer = { id: 'd', kind: 'appliance', type: 'dryer', entity: 'sensor.strip_1_power', entities: { power: 'switch.strip_1' } };
  const powerOf = (entity: string) => offered(hass, readHome({ version: 2, rooms: {}, devices: [dryer, washer({ power: entity }, 'sensor.smart_status')] } as never).home!.devices[1] as Appliance).power;
  assert.deepEqual([powerOf('switch.strip_1'), powerOf('switch.strip_2')], [undefined, 'switch.strip_2']);
  const both = readHome({ version: 2, rooms: {}, devices: [dryer, washer({ power: 'switch.strip_2' }, 'sensor.strip_2_power')] } as never).home!;
  assert.deepEqual(both.devices.map((one) => offered(hass, one as Appliance).power), ['switch.strip_1', 'switch.strip_2']);
});

test('what starts the device itself anew is no Start, by its class or by its name', () => {
  const hass = cellar(['button.new_washer_restart', 'unknown'], ['button.new_washer_begin', 'unknown', { device_class: 'restart' }], ['button.new_washer_program', 'unknown']);
  for (const id of ['button.new_washer_restart', 'button.new_washer_begin']) assert.deepEqual(offered(hass, washer({ start: id })), {}, id);
  assert.deepEqual(offered(hass, washer({ start: 'button.new_washer_program' })), { start: 'button.new_washer_program' }, 'somebody chose it');
});

test('a robot isn’t sent what is another robot’s', async () => {
  const hass = homeWith({ hall: 'Hall' }, { One: ['hall', 'xiaomi_miot', ['vacuum.one', 'docked']], Two: ['hall', 'xiaomi_miot', ['vacuum.two', 'docked'], ['button.two_reset_filter_life', 'unknown']] });
  const sent: unknown[] = [], card = { hass, isConnected: true, redraw() {}, toast() {}, call: (...call: unknown[]) => { sent.push(call); return Promise.resolve(true); } };
  const robot = (entity: string) => ({ id: 'r', kind: 'vacuum', name: 'Robot', module: 'xiaomi-miot', entity, entities: { filter_reset: 'button.two_reset_filter_life' } }) as never;
  const reset = { do: 'reset', id: 'filter' } as VacuumCommand;
  assert.deepEqual([await new VacuumControl(card as never).run(robot('vacuum.one'), reset), sent], [false, []]);
  assert.deepEqual([await new VacuumControl(card as never).run(robot('vacuum.two'), reset), sent.length], [true, 1]);
});

test('a replacement leaves a button empty where the search for devices isn’t sure, and says so', () => {
  const swap = (...buttons: Entity[]) => {
    const hass = cellar(...buttons), settings = { version: 2, rooms: {}, devices: [washer({ start: 'button.old_washer_start' }, 'sensor.old_washer_machine_state')] } as unknown as Settings;
    const { device, exchanges, unsure } = replacedBy(hass, settings, 0, inventory(hass).find(({ name }) => name === 'New washer')!);
    assert.deepEqual(readHome({ ...settings, devices: [device] }).problems, []);
    const { entities = {} } = device as { entities?: Record<string, string> };
    assert.equal(exchanges.find(({ what }) => what === 'entities/start')!.after, entities.start, 'the list says what is saved');
    return [entities.start, unsure];
  };
  const [start, program] = ['button.new_washer_start', 'button.new_washer_program_start'];
  assert.deepEqual(swap([start, 'unknown']), [start, []]);
  assert.deepEqual(swap([start, 'unknown'], [program, 'unknown']), [undefined, [start, program]]);
  assert.deepEqual(swap([start, 'unknown', {}, { entity_category: 'config' }]), [undefined, []], 'a setting of the machine');
  assert.deepEqual(swap([start, 'unknown', { device_class: 'restart' }]), [undefined, []]);
});

test('what can be set on a device follows to the new one by its name, but never to what starts it anew', () => {
  const hass = homeWith({ hall: 'Hall' }, {
    Old: ['hall', 'x', ['sensor.old_status', 'on'], ['switch.old_boost', 'on'], ['number.old_limit', '5', {}, { entity_category: 'config' }], ['switch.old_night', 'on']],
    New: ['hall', 'x', ['sensor.new_status', 'on'], ['switch.new_boost', 'on', { device_class: 'restart' }], ['number.new_limit', '5', {}, { entity_category: 'config' }],
      ['switch.new_night', 'on', {}, { entity_category: 'config' }]],
  });
  const settings = { version: 2, rooms: {}, devices: [{ id: 'c', kind: 'other', entity: 'sensor.old_status', controls: { boost: 'switch.old_boost', limit: 'number.old_limit', night: 'switch.old_night' } }] } as unknown as Settings;
  const { device } = replacedBy(hass, settings, 0, { ...inventory(hass).find(({ name }) => name === 'New')!, kind: 'other', entity: 'sensor.new_status' });
  assert.deepEqual((device as { controls?: object }).controls, { limit: 'number.new_limit' }, 'a setting for a setting, and not for a switch that was none');
});
