import assert from 'node:assert/strict';
import test from 'node:test';
import { DEFAULTS } from '../../src/cards/floorplan-panel/config.ts';
import { PlanModel } from '../../src/cards/floorplan-panel/model.js';
import { RobotPart } from '../../src/cards/floorplan-panel/robot-part.js';
import { roomItems } from '../../src/cards/lights-panel/model.ts';
import { HistoryRequest } from '../../src/shared/history.ts';
import { ForecastFeed } from '../../src/shared/weather.ts';

const state = (attributes) => ({ state: 'on', attributes });

test('the map and Lights stop targeting a group when its members change', () => {
  const ids = ['light.a', 'light.b'];
  const hass = { states: {
    'light.room': state({ entity_id: ids }),
    'light.a': state({ friendly_name: 'Lamp 1' }),
    'light.b': state({ friendly_name: 'Lamp 2' }),
    'light.pair': state({ entity_id: [...ids].reverse() }),
  } };
  const target = () => new PlanModel(hass, DEFAULTS).lightTarget({ ids });
  const tile = () => roomItems(hass, { name: 'Room', group: 'light.room' })[0].id;
  // The room itself is also a valid map target only while it matches exactly.
  hass.states['light.room'].attributes.entity_id = [...ids, 'light.other'];
  assert.deepEqual(target(), ['light.pair']);
  assert.equal(tile(), 'light.pair');
  hass.states['light.pair'] = state({ entity_id: [...ids, 'light.c'] });
  assert.deepEqual(target(), ids);
  assert.equal(tile(), 'fx:light.a,light.b');
});

test('map invalidation includes attribute-only changes and ignores unrelated states', () => {
  const hass = { states: {} };
  const signature = () => new PlanModel(hass, DEFAULTS).signature([]);
  const first = signature();
  hass.states['sensor.unrelated'] = state({ x: 1 });
  assert.equal(signature(), first);
  for (const [id, key] of [[DEFAULTS.sun, 'azimuth'], [DEFAULTS.charger_pos, 'x'], [DEFAULTS.vacuum_pos, 'y']]) {
    hass.states[id] = state({ [key]: 1 });
    const before = signature();
    hass.states[id] = state({ [key]: 2 });
    assert.notEqual(signature(), before, id);
  }
});

test('only the latest history request can publish, including after disposal', async () => {
  const request = new HistoryRequest();
  const results = [];
  const load = (p) => request.load({ callWS: () => p }, ['sensor.test'], 60000, ({ r }) => results.push(r));
  const old = Promise.withResolvers();
  const pending = load(old.promise);
  const current = { 'sensor.test': [{ s: '21', lu: 2 }] };
  await load(Promise.resolve(current));
  old.resolve({ 'sensor.test': [{ s: '20', lu: 1 }] });
  await pending;
  const late = load(Promise.reject(new Error('offline')));
  request.cancel();
  await late;
  assert.deepEqual(results, [current]);
});

test('a replaced forecast subscription ignores late events and releases late handles', async () => {
  const events = [];
  const stopped = [];
  const feed = new ForecastFeed(['daily'], () => events.push(feed.data.daily));
  const hass = { states: { a: {}, b: {} }, connection: { subscribeMessage(send, { entity_id: id }) {
    callbacks[id] = send;
    return Promise.resolve(() => stopped.push(id));
  } } };
  const callbacks = {};
  feed.connect(hass, 'a');
  feed.connect(hass, 'b');
  feed.connect(hass, 'b');
  const current = [{ datetime: '2026-12-17T12:00:00Z', temperature: 2 }];
  callbacks.a({ forecast: [{ datetime: '2026-12-17T12:00:00Z', temperature: 1 }] });
  callbacks.b({ forecast: current });
  await Promise.resolve();
  feed.close();
  callbacks.b({ forecast: [{ datetime: '2026-12-17T12:00:00Z', temperature: 3 }] });
  assert.deepEqual(events, [current]);
  assert.deepEqual(stopped, ['a', 'b']);
});

test('vacuum samples survive a pending track fetch without requesting history per move', async () => {
  let calls = 0;
  const deferred = Promise.withResolvers();
  const robot = new RobotPart({ config: DEFAULTS, hass: { callWS() { calls++; return deferred.promise; } } });
  let drawn;
  robot.drawTrack = (pt) => { drawn = pt; };
  for (const x of [1, 2]) {
    robot.loadTrack({ last_updated: new Date(Date.now() - 10000 + x).toISOString(), attributes: { x, y: 10 } }, 0, 0, [x, 10]);
  }
  deferred.resolve({});
  await deferred.promise;
  assert.equal(calls, 1);
  assert.deepEqual(robot.track.map(([, pt]) => pt), [[1, 10], [2, 10]]);
  assert.deepEqual(drawn, [2, 10]);
});
