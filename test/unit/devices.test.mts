// The device modules: every brand answers the same questions, and what a robot or appliance says reads the same everywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { HassState } from '../../src/core/ha.ts';
import { applianceSvg, runningBadge, applianceModules, noteOf, readAppliance, statusWord, timeLeft } from '../../src/devices/appliance/index.ts';
import { general as anyAppliance } from '../../src/devices/appliance/general.ts';
import { programName } from '../../src/devices/appliance/home-connect.ts';
import type { Appliance } from '../../src/devices/appliance/index.ts';
import { buttonsOf, callOf, otherModules, readOther } from '../../src/devices/other/index.ts';
import type { Other } from '../../src/devices/other/index.ts';
import { climateProblem } from '../../src/devices/climate/problems.ts';
import { bestFit, findRoles } from '../../src/devices/facts.ts';
import type { DeviceFacts } from '../../src/devices/facts.ts';
import { cleanedWords, mapChange, moduleOf, readVacuum, vacuumModules } from '../../src/devices/vacuum/index.ts';
import type { Vacuum, VacuumCommand } from '../../src/devices/vacuum/index.ts';
import { general as anyVacuum } from '../../src/devices/vacuum/general.ts';
import { readPlace, xiaomiMiot } from '../../src/devices/vacuum/xiaomi-miot.ts';
import { robotMaps } from '../../src/features/setup/robot-maps.ts';
import { homeFacts } from '../../src/features/warnings/facts.ts';
import { warnings } from '../../src/features/warnings/warnings.ts';
import { device, exampleHome } from '../example.mts';

const home = exampleHome();
const robot = device(home, 'vacuum');
const washer = device(home, 'appliance');
const { status, battery, charging, area, time } = robot.entities as Record<string, string>;

/** The example's robot with a state for the vacuum and its other sensors. */
const robotStates = (state: string, others: Record<string, string>, attributes: Record<string, unknown> = {}) => ({
  states: { [robot.entity]: { state, attributes }, ...Object.fromEntries(Object.entries(others).map(([role, value]) => [robot.entities![role]!, { state: value }])) },
});

test('the robot says what it is doing in the same words on every screen', () => {
  const say = (status: string, kind = 3) => readVacuum(robotStates('cleaning', { status }, { 'vacuum.sweep_mop_type': kind }), robot).text;
  assert.deepEqual(['BuildingMap', 'GoChargeBuildingMap', 'stationworking', 'charged', 'sweeping'].map((s) => say(s)), ['Making a map', 'Going home', 'Dock busy', 'Charged', 'Vacuuming + mopping']);
  assert.equal(say('sweeping', 2), 'Mopping');
  assert.equal(readVacuum(robotStates('cleaning', {}), robot).text, 'Cleaning');
});

test('the robot is on the dock only once it is there, whatever its two sensors say first', () => {
  const read = (state: string, status: string) => {
    const v = readVacuum(robotStates(state, { status, battery: '60', charging: 'not charging' }), robot);
    return [v.docked, v.returning, v.charging];
  };
  const [driving, there] = [[false, true, false], [true, false, true]];
  // Pairs a robot reported.
  for (const state of ['cleaning', 'returning', 'docked']) {
    assert.deepEqual(read(state, 'go charging'), driving, state);
    assert.deepEqual(read(state, 'multitaskrecharge'), driving, state);
  }
  assert.deepEqual(read('idle', 'gochargebuildingmap'), driving);
  assert.deepEqual(read('returning', 'charging'), there);
  assert.deepEqual(read('docked', 'charged'), there);
  assert.deepEqual(read('docked', 'breakcharging'), there);
  assert.deepEqual(read('returning', 'unknown'), driving);
});

test('area and time cleaned come in square metres and minutes, whatever units the sensors have', () => {
  const read = (states: Record<string, HassState>) => cleanedWords(readVacuum({ states }, robot), home.units);
  assert.deepEqual(read({ [area!]: { state: '1830' }, [time!]: { state: '760', attributes: { unit_of_measurement: 'seconds' } } }), ['18.3 m²', '13 min']);
  assert.deepEqual(read({ [area!]: { state: '18', attributes: { unit_of_measurement: 'm²' } }, [time!]: { state: '12', attributes: { unit_of_measurement: 'min' } } }), ['18.0 m²', '12 min']);
  assert.deepEqual(read({ [area!]: { state: '0' } }), []);
  assert.ok(status && battery && charging);
});

test('a place on the robot’s map is read from every form it comes in, and missing data is never zero', () => {
  assert.deepEqual(readPlace({ state: '{"position":{"x":0,"y":-5,"yaw":1571}}' }), { x: 0, y: -5, heading: 1.571 });
  assert.deepEqual(readPlace({ state: '{"x":"20","y":0}' }), { x: 20, y: 0 });
  assert.deepEqual(readPlace({ state: 'live', attributes: { x: 5, y: 0 } }), { x: 5, y: 0 });
  for (const state of ['unknown', 'unavailable', 'bad', 'null', '{"x":null,"y":1}', '{"position":{"x":0,"y":""}}']) assert.equal(readPlace({ state }), null);
  assert.equal(readPlace({ state: 'unavailable', attributes: { x: 5, y: 0 } }), null);
});

const plain: Vacuum = { id: 'any', kind: 'vacuum', name: 'Robot', entity: 'vacuum.any' };
const plainStates = (features: number, more = {}) => ({ states: { 'vacuum.any': { state: 'docked', attributes: { supported_features: features, ...more } } } });

test('any robot works through Home Assistant’s own actions, and gets no button for what it can’t do', () => {
  const rooms = exampleHome((s) => { s.rooms.kitchen!.area = 'kitchen'; }).rooms;
  const everything = plainStates(4 + 16 + 32 + 512 + 8192 + 16384, { fan_speed_list: ['quiet', 'max'], fan_speed: 'max' });
  assert.equal(moduleOf(plain), anyVacuum);
  assert.deepEqual(anyVacuum.zones(everything, plain, rooms), { kitchen: 'kitchen' });
  assert.deepEqual(anyVacuum.zones(everything, { ...plain, rooms: { bathroom: 1 } }, rooms), {}, 'a room its map doesn’t have');
  assert.deepEqual(anyVacuum.zones(everything, { ...plain, rooms: { kitchen: 1 } }, rooms), { kitchen: 'kitchen' });
  assert.deepEqual(anyVacuum.call(everything, plain, { do: 'rooms', zones: ['kitchen'] }), ['vacuum', 'clean_area', { entity_id: 'vacuum.any', cleaning_area_id: ['kitchen'] }]);
  assert.deepEqual(anyVacuum.choices(everything, plain).map(({ value, options }) => [value, options.map(({ label }) => label)]), [['max', ['Quiet', 'Max']]]);
  const simple = plainStates(8192);
  assert.deepEqual(anyVacuum.zones(simple, plain, rooms), {});
  const wanted: VacuumCommand[] = [{ do: 'pause' }, { do: 'home' }, { do: 'locate' }, { do: 'rooms', zones: ['kitchen'] }];
  for (const command of wanted) assert.equal(anyVacuum.call(simple, plain, command), undefined);
  assert.deepEqual(anyVacuum.call(simple, plain, { do: 'start' }), ['vacuum', 'start', { entity_id: 'vacuum.any' }]);
});

test('a robot’s map that no longer fits the settings is noticed, and rooms it doesn’t have aren’t offered', () => {
  // As a robot reported it, with other numbers.
  const now = (ids: number[], uid?: number) => robotStates('docked', {}, { 'vacuum.room_information': JSON.stringify({ rooms: ids.map((id) => ({ id, name: '' })), map_uid: uid }) });
  const all = Object.values(robot.rooms!);
  const made = Number(robot.map_id);
  assert.equal(mapChange(now(all, made), robot), undefined);
  assert.equal(mapChange(now([...all, 99], made), robot), undefined, 'a room more is no harm');
  for (const quiet of [now([], made), robotStates('docked', {}), robotStates('docked', {}, { 'vacuum.room_information': 'odd' }), undefined]) {
    assert.equal(mapChange(quiet, robot), undefined, 'it doesn’t say, or is making one');
    assert.equal(Object.keys(xiaomiMiot.zones(quiet, robot, home.rooms)).length, 7);
  }
  assert.deepEqual(mapChange(now(all, made + 1), robot), { now: { zones: all.map(String), id: String(made + 1) }, gone: [], another: true });
  const { map_id: _, ...unmarked } = robot;
  assert.equal(mapChange(now(all, made + 1), unmarked), undefined);

  const split = now(all.filter((id) => id !== robot.rooms!.bedroom), made);
  assert.deepEqual(mapChange(split, robot)?.gone, ['bedroom']);
  assert.ok(!('bedroom' in xiaomiMiot.zones(split, robot, home.rooms)) && 'kitchen' in xiaomiMiot.zones(split, robot, home.rooms));

  assert.deepEqual(warnings(split, { ...home, devices: [robot], rooms: [], outside: undefined }), [{ level: 1, text: 'Vacuum’s map has changed', settings: true }]);
  const says = (hass: ReturnType<typeof now>, vacuum: Vacuum = robot) => robotMaps(hass, { ...home, devices: [vacuum] });
  assert.deepEqual(says(now([...all.filter((id) => id !== 17), 99], made + 1)), {
    changed: ['Robot vacuum: its map has no Bedroom (17). It has 11, 12, 13, 14, 15, 16, 99',
      `Robot vacuum: it has made another map. Match its rooms and its place on the plan again, then set "map_id": "${made + 1}"`],
    spare: ['Robot vacuum: 99'], unmarked: [],
  });
  assert.deepEqual(says(now(all, made), unmarked), { changed: [], spare: [], unmarked: [`Robot vacuum: "map_id": "${made}"`] });
});

test('any device at all says what it is doing, with its other entities as facts and buttons', () => {
  const mower: Other = { id: 'mower', kind: 'other', name: 'Mower', entity: 'lawn_mower.any', entities: {
    battery: 'sensor.battery', drawn_power: 'sensor.power', mode: 'select.mode', ready_at: 'sensor.ready', gone: 'sensor.gone', edges: 'button.edges', home: 'script.home',
  } };
  const hass = (state: string) => ({ states: {
    'lawn_mower.any': { state }, 'sensor.battery': { state: '81.44', attributes: { unit_of_measurement: '%' } }, 'sensor.power': { state: '7.36', attributes: { unit_of_measurement: 'kW' } },
    'select.mode': { state: 'very_short' }, 'sensor.ready': { state: '2026-12-20T10:00:00Z', attributes: { device_class: 'timestamp' } }, 'button.edges': { state: 'unknown' }, 'script.home': { state: 'unavailable' },
  } });
  assert.deepEqual(readOther(hass('mowing'), mower), { offline: false, says: 'Mowing', tone: 'active', icon: 'mdi:robot-mower', facts: ['Battery 81.4%', 'Drawn power 7.4 kW', 'Mode very short'] });
  assert.deepEqual(['docked', 'error', 'unavailable'].map((state) => readOther(hass(state), mower)).map(({ says, tone, offline }) => [says, tone, offline]),
    [['Docked', '', false], ['Error', 'problem', false], ['Offline', '', true]]);
  assert.deepEqual(buttonsOf(hass('docked'), mower), [{ id: 'edges', name: 'Edges', confirm: true }], 'the script is away');
  assert.deepEqual(callOf(hass('docked'), mower, 'edges'), ['button', 'press', { entity_id: 'button.edges' }]);

  // Only trouble is news for the whole home.
  const yard = { ...home, devices: [mower], rooms: [], outside: undefined };
  const news = (state: string) => [warnings(hass(state), yard).map(({ level, text }) => [level, text]), homeFacts(hass(state), yard).slice(1).map(({ text }) => text)];
  assert.deepEqual(news('error'), [[[2, 'Mower · Error']], ['Mower · Error']]);
  for (const state of ['mowing', 'unavailable']) assert.deepEqual(news(state), [[], []], state);
});

test('every module answers for a device that has nothing but its main entity', () => {
  for (const module of vacuumModules) {
    const alone = { ...plain, module: module.id };
    assert.equal(module.read(undefined, alone).offline, true, module.id);
    for (const list of [module.choices, module.switches, module.dockJobs, module.parts]) assert.ok(Array.isArray(list(undefined, alone)));
    assert.deepEqual(module.zones(undefined, alone, home.rooms), {});
    assert.equal(module.track(alone), undefined);
    assert.equal(module.layout(undefined, alone), undefined);
    assert.deepEqual(module.watches(alone), ['vacuum.any']);
  }
  for (const module of applianceModules) {
    const alone: Appliance = { id: 'any', kind: 'appliance', type: 'dryer', name: 'Dryer', entity: 'sensor.any', module: module.id };
    assert.equal(module.read(undefined, alone).offline, true, module.id);
    assert.equal(module.call(undefined, alone, { do: 'start' }), undefined);
    assert.ok(Array.isArray(module.choices(undefined, alone)));
  }
  for (const module of otherModules) {
    const alone: Other = { id: 'any', kind: 'other', name: 'Any', entity: 'sensor.any', module: module.id };
    assert.equal(module.read(undefined, alone).offline, true, module.id);
    assert.deepEqual(module.buttons(undefined, alone), []);
  }
});

test('a wash at 1 % is not shown as done, and a sensor of fractions still works', () => {
  const progress = (state: string, unit?: string) => readAppliance({ states: {
    [washer.entity]: { state: 'run' }, [washer.entities!.progress!]: { state, attributes: unit ? { unit_of_measurement: unit } : {} },
  } }, washer).progress;
  assert.deepEqual([progress('1', '%'), progress('0.8'), progress('42', '%')], [1, 80, 42]);
});

test('any appliance is understood from its words, from being on, or from its power alone', () => {
  const dishwasher = (entity: string, more = {}): Appliance => ({ id: 'd', kind: 'appliance', type: 'dishwasher', name: 'Dishwasher', entity, ...more });
  const word = (entity: string, state: string, attributes = {}, more = {}) => {
    const appliance = dishwasher(entity, more);
    return statusWord(appliance, readAppliance({ states: { [entity]: { state, attributes } } }, appliance));
  };
  const status = 'sensor.dishwasher_status';
  const said = (words: Record<string, string>) => assert.deepEqual(Object.fromEntries(Object.keys(words).map((s) => [s, word(status, s)])), words);
  said({
    in_use: 'Washing up', Pause: 'Paused', program_interrupted: 'Paused', finished: 'Finished', program_ended: 'Finished', End: 'Finished', standby: 'Off',
    delayed_start: 'Delayed start', waiting_to_start: 'Delayed start', reserved: 'Delayed start', ready: 'Ready', ready_to_start: 'Ready', 'Error 12': 'Error',
    unavailable: 'Offline', not_connected: 'Offline',
  });
  // A word nobody foresaw shows as it is: "Ready" could be wrong.
  said({ wrinkle_prevent: 'Wrinkle prevent', Vorbereiten: 'Vorbereiten' });
  assert.deepEqual([word('binary_sensor.running', 'on'), word('switch.running', 'off')], ['Washing up', 'Off']);
  const watts = { unit_of_measurement: 'W' };
  assert.deepEqual([word('sensor.power', '1.2', watts), word('sensor.power', '900', watts), word('sensor.power', '900', watts, { running_watts: 1000 })], ['Off', 'Washing up', 'Off']);
  const entities = { time_left: 'sensor.left', start: 'button.go' };
  const appliance = dishwasher(status, { entities });
  const s = readAppliance({ states: { [status]: { state: 'running' }, 'sensor.left': { state: '1:05' } } }, appliance);
  assert.equal(noteOf(appliance, s, false)?.text, 'Washing up · 1h 05m left');
  assert.equal(noteOf(appliance, readAppliance({ states: { [status]: { state: 'finished' } } }, appliance), true)?.text, 'Dishes waiting');
  assert.deepEqual(anyAppliance.call(undefined, appliance, { do: 'start' }), ['button', 'press', { entity_id: 'button.go' }]);
  assert.equal(anyAppliance.call(undefined, appliance, { do: 'stop' }), undefined);
  assert.equal(timeLeft(25 * 60), '25 min');
});

test('Home Connect through Home Assistant’s own integration: its programs have names, and its buttons work', () => {
  const programs = ['eco_50', 'auto_2', 'quick_45', 'intensiv_70'].map((name) => `dishcare_dishwasher_program_${name}`);
  const machine: Appliance = {
    id: 'd', kind: 'appliance', type: 'dishwasher', name: 'Dishwasher', entity: 'sensor.d_state', module: 'home-connect-cloud',
    entities: { active_program: 'select.active', program: 'select.selected', progress: 'sensor.progress', time_left: 'sensor.finish', pause: 'button.pause', resume: 'button.resume', stop: 'button.stop' },
  };
  const module = applianceModules.find(({ id }) => id === 'home-connect-cloud')!;
  const at = (state: string) => ({ states: {
    'sensor.d_state': { state }, 'select.active': { state: programs[0]! }, 'select.selected': { state: programs[1]!, attributes: { options: programs } },
    'sensor.progress': { state: '40', attributes: { unit_of_measurement: '%' } }, 'sensor.finish': { state: new Date(Date.now() + 30 * 60e3).toISOString() },
  } });
  const running = readAppliance(at('run'), machine);
  assert.deepEqual([running.running, running.program, running.progress, timeLeft(running.secondsLeft)], [true, 'Eco 50', 40, '30 min']);
  assert.deepEqual(module.choices(at('ready'), machine).map(({ name, options }) => [name, ...options.map(({ label }) => label)]), [['Program', 'Auto 2', 'Eco 50', 'Intensive 70', 'Quick 45']]);
  const press = (state: string, command: 'start' | 'pause' | 'stop') => module.call(at(state), machine, { do: command })?.[2].entity_id;
  assert.deepEqual([press('run', 'pause'), press('run', 'stop'), press('pause', 'start'), press('ready', 'start')], ['button.pause', 'button.stop', 'button.resume', undefined]);
  // Codes of Home Connect Direct name a group first.
  assert.deepEqual(['laundrycare_washer_program_new_new_towels60', 'laundry_care_washer_program_mix_night_wash', 'laundry_care_washer_program_cotton_eco_4060'].map(programName), ['Towels 60', 'Mix night wash', 'Cotton eco 40-60']);
});

test('a device finds its module, and the module its entities', () => {
  const facts = (platform: string, ...ids: string[]): DeviceFacts => ({ name: 'Device', entities: ids.map((id) => ({ id, platform })) });
  const xiaomi = facts('xiaomi_miot', 'vacuum.r', 'sensor.r_status', 'sensor.r_battery_level', 'sensor.r_brush_life_level', 'sensor.r_brush_life_level_2', 'button.r_start_mop', 'button.r_start_mop_wash');
  assert.equal(bestFit(vacuumModules, xiaomi)?.id, 'xiaomi-miot');
  assert.deepEqual(findRoles(xiaomiMiot.roles, xiaomi), {
    status: 'sensor.r_status', battery: 'sensor.r_battery_level', brush: 'sensor.r_brush_life_level', side_brush: 'sensor.r_brush_life_level_2', wash: 'button.r_start_mop_wash',
  });
  assert.equal(bestFit(vacuumModules, facts('examplebot', 'vacuum.s8', 'sensor.s8_battery'))?.id, 'general');
  assert.equal(bestFit(vacuumModules, facts('hue', 'light.a')), undefined);
  assert.equal(bestFit(applianceModules, facts('homeconnect_direct', 'sensor.w_operation_state'))?.id, 'home-connect');
  assert.equal(bestFit(applianceModules, facts('home_connect', 'sensor.w_operation_state'))?.id, 'home-connect-cloud');
});

test('a thermostat says when its radiator or its sensor is gone, and any thermostat when it is offline itself', () => {
  const now = Date.parse('2026-12-20T12:00:00Z');
  const of = (state: string, attributes = {}) => climateProblem({ state, attributes }, now);
  assert.equal(of('heat'), undefined);
  assert.deepEqual(of('unavailable'), { kind: 'thermostat-offline' });
  assert.deepEqual(of('heat', { specific_states: { last_temperature_datetime: '2026-12-20T03:00:00Z' } }), { kind: 'silent', hours: 9 });
  assert.deepEqual(of('heat', { safety_manager: { safety_state: 'on' } }), { kind: 'safety' });
  assert.deepEqual(of('unavailable', { specific_states: { unavailable_underlying_entities: ['climate.trv'] } }), { kind: 'radiator-offline' });
});

test('a dishwasher is drawn with dishes behind a square door, a washer and a dryer with clothes, and an empty one with nothing', () => {
  const appliance = (type: Appliance['type']): Appliance => ({ id: 'any', kind: 'appliance', type, name: 'Any <one>', entity: 'sensor.any' });
  const draw = (type: Appliance['type'], state: string, look: 'glass' | 'white' = 'glass') => {
    const one = appliance(type);
    return String(applianceSvg(one, readAppliance({ states: { 'sensor.any': { state } } }, one), { colour: '#fff', waiting: false, look }));
  };
  for (const look of ['glass', 'white'] as const) {
    for (const type of ['washer', 'dryer'] as const) assert.match(draw(type, 'running', look), /class="drum on"/, type);
    assert.match(draw('dishwasher', 'running', look), /class="arm on"/);
    assert.doesNotMatch(draw('dishwasher', 'running', look), /class="(?:drum|wave)/);
    for (const type of ['washer', 'dryer', 'dishwasher'] as const) assert.doesNotMatch(draw(type, 'off', look), /class="(?:drum|arm|wave|bub)/, type);
  }
  assert.match(draw('washer', 'running', 'white'), /class="wave on"/, 'only a washer has water');
  assert.doesNotMatch(draw('dryer', 'running', 'white'), /class="wave/);
  assert.match(draw('washer', 'running'), /aria-label="Any &lt;one&gt;"/);
  assert.deepEqual([/arm on/.test(String(runningBadge('dishwasher'))), /drum on/.test(String(runningBadge('dryer')))], [true, true]);
});
