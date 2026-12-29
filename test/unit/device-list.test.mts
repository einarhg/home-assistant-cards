// Every device of a home in one list: by room, what needs a look first, and also what is nowhere else.

import assert from 'node:assert/strict';
import test from 'node:test';
import { readSettings } from '../../config/load.mts';
import type { Settings } from '../../config/load.mts';
import { planDashboard } from '../../src/features/setup/dashboards.ts';
import { DeviceControls } from '../../src/features/device-list/actions.ts';
import { devicesByRoom, devicesHtml } from '../../src/features/device-list/list.ts';
import { readHome } from '../../src/home/home.ts';
import type { Home } from '../../src/home/home.ts';
import { ConfirmTap } from '../../src/ui/confirm-tap.ts';
import { townhouse, townhouseStates } from '../townhouse.mts';
import { textOf } from './text-of.mts';

const home = () => readHome(readSettings('townhouse'), { areas: townhouse.areas as never }).home!;

test('every device but the people is there once, and the room with the worst warning comes first', () => {
  const all = home(), groups = devicesByRoom(all, []);
  assert.deepEqual(groups.flatMap(({ devices }) => devices.map(({ id }) => id)).sort(), all.devices.filter(({ kind }) => kind !== 'person').map(({ id }) => id).sort());
  assert.deepEqual(groups.map(({ name }) => name).slice(0, 2), all.rooms.filter(({ id }) => all.devices.some(({ room }) => room?.id === id)).map(({ name }) => name).slice(0, 2), 'else in the order of the home');
  assert.equal(groups.at(-1)!.name, 'The whole home', 'also what is in no room');
  const [first, second] = devicesByRoom(all, [{ entity: 'lock.garage_side' }, { appliance: 'dishwasher' }]);
  assert.deepEqual([first!.name, first!.devices[0]!.entity, first!.warns], ['Garage', 'lock.garage_side', true]);
  assert.deepEqual([second!.name, second!.devices[0]!.id, second!.warns], ['Kitchen', 'dishwasher', true]);
  assert.deepEqual(devicesByRoom({ ...all, devices: [] }, []), []);
});

test('on the map an appliance leads to its own details, and on a dashboard to those of Home Assistant', () => {
  const look = { when: home(), armed: null, state: () => '' }, hass = { states: townhouseStates() } as never;
  const text = (alone: boolean) => textOf(devicesHtml(hass, home(), [], { ...look, alone }));
  assert.match(text(false), />Details</);
  assert.doesNotMatch(text(true), />Details</);
  assert.doesNotMatch(text(true), /No gas detected · Kitchen/, 'its room is above it');
});

test('a heater that is reset by hand never leads to the details of its switch', () => {
  const at = (heater: object) => readHome({ version: 2, rooms: {}, devices: [{ id: 'boiler', kind: 'heater', entity: 'switch.boiler', manual_reset: true, ...heater }] } as Settings).home!;
  const drawn = (made: Home) => JSON.stringify(devicesHtml({ states: { 'switch.boiler': { state: 'on', attributes: {} } } } as never, made, [], { when: made, armed: null, state: () => '', alone: true }));
  assert.doesNotMatch(drawn(at({})), /switch\.boiler|"more"/);
  assert.match(drawn(at({ power: 'sensor.boiler_power' })), /sensor\.boiler_power/);
});

test('a tap in the list only does what its row can: a curtain that is away gets no command, and nothing unlocks', () => {
  const calls: unknown[][] = [], states = { ...townhouseStates(), 'cover.study_blind': { state: 'unavailable', attributes: {} } };
  const card = Object.assign(new EventTarget(), { home: home(), hass: { states }, isConnected: true, redraw() {}, report: async () => {}, call: async (...call: unknown[]) => { calls.push(call); return true; } });
  const controls = new DeviceControls(card as never, new ConfirmTap(() => {}));
  controls.tap({ act: 'svc', s: 'cover.close_cover', e: 'cover.bedroom_blind,cover.study_blind' });
  controls.tap({ act: 'svc', s: 'cover.close_cover', e: 'cover.study_blind' });
  controls.tap({ act: 'lock', e: 'lock.garage_side' });
  controls.tap({ act: 'lock', e: 'lock.front' });
  assert.deepEqual(calls, [['cover', 'close_cover', { entity_id: 'cover.bedroom_blind' }], ['lock', 'lock', { entity_id: 'lock.garage_side' }]], 'the front door is locked already');
  let asked = '';
  card.addEventListener('hass-more-info', (ev) => { asked = (ev as CustomEvent<{ entityId: string }>).detail.entityId; });
  assert.deepEqual([controls.tap({ act: 'more', e: 'lock.front' }), asked, controls.tap({ act: 'cleanroom' })], [true, 'lock.front', false]);
});

test('a home without a floor plan gets the list on its ready-made dashboard, when it has something for it', () => {
  const cards = (devices: Settings['devices']) => {
    const made: Home = readHome({ version: 2, rooms: { hall: { name: 'Hall' } }, devices } as Settings).home!;
    return planDashboard(made).cards;
  };
  assert.deepEqual(cards([{ id: 'charger', kind: 'other', entity: 'sensor.charger' }]), ['Fancy hero banner', 'Fancy device list']);
  assert.deepEqual(cards([{ id: 'washer', kind: 'appliance', type: 'washer', entity: 'sensor.washer' }]), ['Fancy hero banner', 'Fancy washing machine'], 'the other cards show it');
});
