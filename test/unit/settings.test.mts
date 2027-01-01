// The settings of a home: what they may contain, what is said about a mistake, and the home the cards get from them.
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadHome, readSettings } from '../../config/load.mts';
import type { Settings } from '../../config/load.mts';
import { actionsOn, devicesIn, devicesOf, devicesOn, mainPlayer, readHome, unknownOption } from '../../src/home/home.ts';
import { readCamera } from '../../src/devices/camera.ts';
import { highSince, readHeater, restoreHeater } from '../../src/devices/heater/heater.ts';
import { readThermostat } from '../../src/devices/climate/thermostat.ts';
import { print } from '../../src/home/print.ts';
import { privateModule, useModules } from '../../src/home/modules.ts';
import { HomeStore, SETTINGS_KEY, SETTINGS_PAGE, saveSettings } from '../../src/home/store.ts';
import { reference, schema } from '../../tools/reference.mts';
import { differences } from '../../tools/settings.mts';
import { ALBUM, withFilms } from '../states.mts';
import { exampleHome } from '../example.mts';

test('a camera belongs to Security and only binary sensors can light it', () => {
  const camera = devicesOf(loadHome('townhouse'), 'camera')[0]!;
  const read = (state: string, motion: string, person: string) => readCamera({ states: {
    [camera.entity]: { state }, [camera.motion!]: { state: motion }, [camera.person!]: { state: person },
  } }, camera);
  assert.equal(read('recording', 'off', 'off').quiet, true);
  assert.equal(read('streaming', 'off', 'unknown').quiet, false);
  assert.equal(read('streaming', 'off', 'unknown').active, false);
  assert.equal(read('unavailable', 'off', 'off').available, false);
  const settings = (entity: string, motion?: string) => readHome({ version: 2, rooms: {}, devices: [{ id: 'cam', kind: 'camera', entity, motion }] });
  assert.equal(devicesOn(settings('camera.front').home!, 'security')[0]?.entity, 'camera.front');
  assert.ok(settings('sensor.front').problems.length);
  assert.ok(settings('camera.front', 'event.motion').problems.length);
  for (const angle of [0, 360, 361]) {
    const { problems } = readHome({ version: 2, rooms: {}, devices: [{ id: 'cam', kind: 'camera', entity: 'camera.front', direction: 0, angle }] });
    assert.ok(problems.some(({ path }) => path === 'devices[0].angle'));
  }
});

test('a manual-reset heater requires sustained readings and distinguishes interruptions from missing data', () => {
  const h = devicesOf(loadHome('townhouse'), 'heater')[0]!;
  const read = (minute: number, state: string, relay = 'on', report = minute) => readHeater({ states: {
    [h.entity]: { state: relay }, [h.power!]: { state, last_updated: new Date(report * 60000).toISOString() },
  } }, h, minute * 60000);
  assert.equal(read(1, '800').heating, false);
  assert.equal(read(2, '850').heating, true);
  assert.equal(read(3, '20').heating, false);
  assert.equal(read(4, 'unknown').attention, false);
  assert.equal(read(5, '0', 'off').on, false);
  assert.equal(read(6, '0').check, true);
  assert.equal(read(12, '1').attention, false);
  assert.equal(read(16, '1').attention, true);
  assert.equal(read(17, '25').check, true);
  assert.equal(read(19, '25').check, false);
  assert.equal(read(31, '850', 'on', 19).power, '');
  restoreHeater(h, [{ at: 1, state: 'on' }], [{ at: 32 * 60000, state: '850' }]);
  assert.equal(read(34, '900').heating, true);
  assert.equal(read(35, '0', 'unavailable').check, false);
});

test('how long a heater has been heating is only said when the readings show where it began', () => {
  const h = devicesOf(loadHome('townhouse'), 'heater')[0]!;
  const since = (...rows: [minute: number, state: string][]) => {
    const at = highSince(h, rows.map(([minute, state]) => ({ at: minute * 60000, state })));
    return at && at / 60000;
  };
  assert.equal(since([0, '20'], [5, '800'], [10, '820'], [15, '810']), 5);
  assert.equal(since([0, '800'], [5, '820']), undefined, 'it may have begun before');
  assert.equal(since([0, '20'], [1, '800'], [30, '810'], [35, '820']), 30, 'nobody knows what happened while contact was lost');
  assert.equal(since([0, '20'], [1, '800'], [2, 'unavailable'], [3, '810']), 3);
  assert.equal(since([0, '800'], [5, '20']), undefined);
});

test('a heater that draws nothing is noticed although a browser hears of the same number only once', () => {
  const read = (state: string, reported: number, now: number, relay = 'on', since = 0, h = devicesOf(loadHome('townhouse'), 'heater')[0]!) => readHeater({ states: {
    [h.entity]: { state: relay, last_changed: new Date(since * 60000).toISOString() },
    [h.power!]: { state, last_changed: new Date(reported * 60000).toISOString(), last_updated: new Date(reported * 60000).toISOString() },
  } }, h, now * 60000);
  assert.deepEqual([read('0', 100, 109).attention, read('0', 100, 109).power], [false, '0 W']);
  assert.equal(read('0', 100, 135).attention, true, 'also for a page that was opened only now');
  assert.equal(read('0', 100, 135, 'on', 130).attention, false, 'the time counts from when the plug came on');
  assert.equal(read('0', 100, 145, 'on', 130).attention, true, 'and needs no new number');
  assert.equal(read('unavailable', 100, 135).attention, false, 'lost contact is no power cut');
  assert.equal(read('40', 100, 135).power, '', 'a draw that stands still has lost contact');
  const h = devicesOf(loadHome('townhouse'), 'heater')[0]!;
  assert.equal(read('0', 100, 120, 'on', 0, h).attention, true);
  assert.deepEqual([read('1', 120, 121, 'on', 0, h).attention, read('40', 122, 122, 'on', 0, h).check], [true, true]);
  assert.equal(read('41', 124, 124, 'on', 0, h).check, false, 'two minutes of draw clear it');
});

const problemsOf = (change: (settings: Settings) => void, home = 'example') => {
  const settings = readSettings(home) as Settings;
  change(settings);
  return readHome(settings).problems.map(({ path, message }) => `${path}: ${message}`);
};

test('the examples have no mistakes, and the smallest home needs only a room with a name', () => {
  assert.deepEqual(readHome(readSettings('example')).problems, []);
  assert.deepEqual(readHome(readSettings('studio')).problems, []);
  const { home, problems } = readHome({ version: 2, rooms: { kitchen: { name: 'Kitchen' } } });
  assert.deepEqual(problems, []);
  assert.deepEqual([home?.main?.id, home?.devices, home?.floors, home?.actions], ['kitchen', [], [], []]);
});

test('the sky stays classic unless a home chooses abstract weather, subtle weather or ribbons', () => {
  assert.equal(loadHome('example').backgroundStyle, 'classic');
  assert.equal(loadHome('studio').backgroundStyle, 'subtle');
  assert.equal(loadHome('townhouse').backgroundStyle, 'abstract');
  assert.deepEqual(problemsOf((s) => { s.home!.background_style = 'classic'; }), []);
  assert.deepEqual(problemsOf((s) => { s.home!.background_style = 'ribbons'; }), []);
  const wrong = problemsOf((s) => { Object.assign(s.home!, { background_style: 'other' }); });
  assert.match(wrong.join('\n'), /^home\.background_style: .*classic.*abstract/);
});

test('a studio has none of the devices of a bigger home', () => {
  const studio = loadHome('studio');
  assert.deepEqual(studio.rooms.map(({ id }) => id), ['loft']);
  assert.deepEqual(studio.devices, []);
});

test('every mistake is named with its place, all at once', () => {
  const found = problemsOf((s) => {
    Object.assign(s, { note: 'private' });
    s.rooms.kitchen!.light = 'kitchen';
    s.home!.outside = 'garden';
    s.home!.time_zone = 'Mars/Olympus';
    s.devices![1]!.id = 'robot';
    s.plan!.floors[0]!.rooms.kitchen!.outline = [[0, 1]] as never;
  });
  assert.match(found[0]!, /^note: is not a setting\. Known here: version, home, rooms/);
  assert.ok(found.includes('rooms.kitchen.light: expected an entity ID that starts with light. or switch., got "kitchen"'), found.join('\n'));
  assert.match(found.join('\n'), /plan\.floors\[0\]\.rooms\.kitchen\.outline: expected a list of at least 3/);
  // What needs every value to be well-formed is looked at after that.
  const connected = problemsOf((s) => {
    s.home!.outside = 'garden';
    s.home!.time_zone = 'Mars/Olympus';
    s.devices![1]!.id = 'robot';
  });
  assert.deepEqual(connected, ['home.time_zone: "Mars/Olympus" is not a time zone', 'devices[1].id: "robot" is used twice', 'home.outside: there is no room "garden" in rooms']);
});

test('the alarm of a room needs a time and a switch, both helpers', () => {
  assert.deepEqual(exampleHome().rooms.find(({ id }) => id === 'bedroom')!.alarm?.weekend,
    { time: 'input_datetime.demo_wake_up_weekend', active: 'input_boolean.demo_wake_up_weekend' });
  const found = problemsOf((s) => { Object.assign(s.rooms.bedroom!, { alarm: { time: 'sensor.wake_up' } }); });
  assert.deepEqual(found.map((problem) => problem.split(':')[0]), ['rooms.bedroom.alarm.time', 'rooms.bedroom.alarm.active']);
});

test('names that lead nowhere are mistakes: rooms, openings, the TV of the film menu, other sites', () => {
  const each: [change: (s: Settings) => void, expected: RegExp][] = [
    [(s) => { s.devices![0]!.room = 'cellar'; }, /devices\[0\]\.room: there is no room "cellar"/],
    [(s) => { s.plan!.floors[0]!.rooms.cellar = s.plan!.floors[0]!.rooms.kitchen!; }, /rooms\.cellar: there is no room/],
    [(s) => { s.plan!.floors.push({ ...s.plan!.floors[0]!, id: 'attic' }); }, /is on the plan twice/],
    [(s) => { Object.assign(s.devices!.find((d) => d.kind === 'door')!, { opening: 'side' }); }, /there is no opening "side"/],
    [(s) => { s.plan!.floors.push({ id: s.plan!.floors[0]!.id, view: [0, 0, 100, 100], walls: { outer: [] }, rooms: {} }); }, /plan\.floors\[1\]\.id: "\w+" is used twice/],
    [(s) => { const all = s.plan!.floors[0]!.openings!; all.push(all.find(({ id }) => id)!); }, /openings\[\d+\]\.id: ".+" is used twice/],
    [(s) => { s.home!.pages = { panel_home: '//elsewhere/page' }; }, /expected a page like/],
    [(s) => { s.actions![1]!.rooms = ['kitchen', 'cellar']; }, /actions\[1\]\.rooms\[1\]: there is no room "cellar"/],
    [(s) => { s.actions![0]!.rooms = []; }, /actions\[0\]\.rooms: expected a list of at least 1/],
    [(s) => { Object.assign(s, { modules: ['/local/robot.js'] }); }, /modules: expected named entries/],
    [(s) => { s.modules = { robot: 'https://example.com/robot.js' }; }, /modules\.robot: expected the code of a device module/],
    [(s) => { s.modules = { robot: '// export default\nexport const a = 1;' }; }, /modules\.robot: expected the code of a device module/],
    [(s) => { s.modules = { robot: 'const a = 1;\nexport { a };' }; }, /modules\.robot: expected the code of a device module/],
    [(s) => { s.modules = { robot: "import { a } from './a.js';\nexport default () => a;" }; }, /modules\.robot: a device module can’t import anything/],
    [(s) => { s.plan!.floors[0]!.view = [0, 0, 0, 100]; }, /width and height must be above 0/],
    [(s) => { Object.assign(s.devices!.find((d) => d.kind === 'tv')!, { turn: 90, width: 0 }); }, /devices\[\d+\]\.width: expected a number above 0/],
    [(s) => { s.plan!.cell = 0.1; }, /too small for a plan of this size/],
    [(s) => { s.plan!.floors[0]!.rooms.kitchen!.lamps![0]!.strip = [[60, 300]]; }, /kitchen\.lamps\[0\]\.strip: expected a list of at least 2/],
    [(s) => { Object.assign(s.plan!.floors[0]!.rooms.kitchen!.lamps![0]!, { strip: [[60, 300], [60, 400]], string: 'M60 300V400' }); }, /kitchen\.lamps\[0\]: has string and strip\. It can only be one of them/],
    [(s) => { s.plan!.floors[0]!.rooms.kitchen!.lamps![0]!.spots = []; }, /kitchen\.lamps\[0\]\.spots: expected a list of at least 1/],
    [(s) => { s.plan!.floors[0]!.rooms.kitchen!.lamps![0]!.beams = [{ at: [60, 300], to: [60, 300] }]; }, /kitchen\.lamps\[0\]\.beams\[0\]\.to: is where the bulb hangs/],
    [(s) => { Object.assign(s.plan!.floors[0]!.rooms.kitchen!.lamps![0]!, { beams: [{ at: [60, 300], to: [60, 400] }], spots: [[60, 300]] }); }, /kitchen\.lamps\[0\]: has spots and beams/],
    [(s) => { s.plan!.floors[0]!.rooms.kitchen!.lamps![0]!.twinkle = true; }, /kitchen\.lamps\[0\]\.twinkle: needs spots/],
    [(s) => { s.plan!.floors[0]!.rooms.kitchen!.lamps![0]!.colours = ['red']; }, /kitchen\.lamps\[0\]\.colours\[0\]: expected a colour like/],
    [(s) => { Object.assign(s.plan!.floors[0]!, { flooring: { colour: '#c4a27a', boards: 'left' } }); }, /flooring\.boards: expected/],
    [(s) => { s.plan!.floors[0]!.rooms.bathroom!.tiles = 'white'; }, /bathroom\.tiles: expected a colour like/],
    [(s) => { s.plan!.floors[0]!.flooring = { colour: 'walnut' }; }, /flooring\.colour: expected a colour like/],
    [(s) => { Object.assign(s.devices!.find((d) => d.kind === 'cover')!, { colour: 'brown' }); }, /devices\[\d+\]\.colour: expected a colour like/],
  ];
  for (const [change, expected] of each) assert.match(problemsOf(change).join('\n'), expected);
});

test('a room can take its name, icon and sensors from its area in Home Assistant', () => {
  const settings = { version: 2, rooms: { kitchen: { area: 'kitchen', light: 'light.kitchen_all' }, hall: { area: 'gone' } } };
  const areas = { kitchen: { name: 'Eldhús', icon: 'mdi:stove', temperature_entity_id: 'sensor.kitchen', humidity_entity_id: null } };
  const { home, problems, missing } = readHome(settings, { areas, timeZone: 'Europe/Paris' });
  const [kitchen, hall] = home!.rooms;
  assert.deepEqual([kitchen?.name, kitchen?.icon, kitchen?.temperature, kitchen?.humidity, kitchen?.scenes], ['Eldhús', 'mdi:stove', 'sensor.kitchen', undefined, 'kitchen_all']);
  assert.equal(home?.timeZone, 'Europe/Paris');
  // Somebody deleted an area: the home works on, and it is named for whoever saves the settings next.
  assert.equal(hall?.name, 'Hall');
  assert.deepEqual([problems, missing], [[], [{ path: 'rooms.hall.name', code: 'unknown_area', message: 'is missing, and Home Assistant has no area gone' }]]);
  assert.deepEqual(readHome(settings).missing, [], 'without a connection nobody knows');
});

test('cards ask the home for devices, buttons and the main player', () => {
  const home = exampleHome();
  assert.deepEqual(devicesOf(home, 'cover').map(({ id }) => id), ['curtain-1', 'curtain-2']);
  assert.deepEqual(devicesIn(home, 'entry', 'lock').map(({ entity }) => entity), ['lock.demo_front']);
  assert.equal(mainPlayer(home)?.entity, 'media_player.demo_lounge_audio');
  assert.deepEqual(actionsOn(home, 'map').map(({ run }) => run), ['script.demo_goodnight', 'script.demo_open_downstairs_door']);
  assert.deepEqual(actionsOn(home, 'room-panel').map(({ message }) => message), ['Goodnight']);
});

test('the button of a floor has its symbol, or else its name', () => {
  const floor = { view: [0, 0, 100, 100], walls: { outer: [] }, rooms: {} };
  const { home, problems } = readHome({
    version: 2, rooms: { hall: { name: 'Hall' } }, plan: { floors: [{ ...floor, id: 'ground', name: 'Ground floor', short: 'G' }, { ...floor, id: 'first', name: 'First floor' }, { ...floor, id: 'attic' }] },
  });
  assert.deepEqual([problems, home?.floors.map(({ name, short }) => [name, short])], [[], [['Ground floor', 'G'], ['First floor', 'First floor'], ['attic', 'attic']]]);
});

test('a button can be on the panels of some rooms only, and stays on the map', () => {
  const { home } = readHome({
    version: 2, rooms: { hall: { name: 'Hall' }, bedroom: { name: 'Bedroom' }, office: { name: 'Office' } },
    actions: [
      { name: 'Out', run: 'script.out', rooms: ['hall', 'office'] }, { name: 'Goodnight', run: 'script.goodnight', rooms: ['bedroom'], show: ['room-panel'] },
      { name: 'Reading', run: 'script.reading' }, { name: 'Party', run: 'script.party', rooms: ['hall'], show: ['map'] },
    ],
  });
  const names = (screen: 'map' | 'room-panel', id?: string) => actionsOn(home!, screen, home!.rooms.find((room) => room.id === id)).map(({ name }) => name);
  assert.deepEqual(['hall', 'bedroom', 'office'].map((id) => names('room-panel', id)), [['Out', 'Reading'], ['Goodnight', 'Reading'], ['Out', 'Reading']]);
  assert.deepEqual(names('map'), ['Out', 'Reading', 'Party']);
});

test('a thermostat’s modes all have a button, apart from ones that only its brand has', () => {
  const { home } = readHome({ version: 2, rooms: { hall: { name: 'Hall', climate: 'climate.hall' } } });
  const modes = ['heat_cool', 'heat', 'cool', 'dry', 'fan_only', 'sleep', 'off'];
  const read = (climateModes: string[]) => readThermostat({ states: { 'climate.hall': { state: 'heat_cool', attributes: { hvac_modes: modes } } } }, 'climate.hall', { units: home!.units, climateModes });
  assert.deepEqual(read(home!.climateModes).modes, ['heat_cool', 'heat', 'cool', 'dry', 'fan_only', 'off']);
  assert.deepEqual(read(['heat', 'sleep']).modes, ['heat', 'sleep']);
});

test('a drawing runs no code and loads nothing', () => {
  const wrong = (artwork: string) => problemsOf((s) => { s.plan!.floors[0]!.artwork = artwork; }).map((text) => text.replace(/^.*anything: /, ''));
  assert.deepEqual(wrong('<svg><defs><linearGradient id="a"><stop offset="0"/></linearGradient></defs><g data-layer="tv" class="on"><path d="M0 0" fill="url(#a)"/><use href="#b"/></g></svg>'), []);
  const bad: [svg: string, found: RegExp][] = [
    ['<svg><script>go()</script></svg>', /<script>/], ['<svg><image href="data:image/png;base64,x" onerror="go()"/></svg>', /onerror=/], ['<svg/onload=go()>', /onload=/],
    ['<svg><path title=">" onclick = "go()"/></svg>', /onclick =/], ['<svg><image xlink:href="https://example.com/a.png"/></svg>', /href=/], ['<svg><a href="#x"><path/></a></svg>', /<a>/],
    ['<svg><rect fill="url(https://example.com/a)"/></svg>', /url\(/], ['<svg><style>@import "x"</style></svg>', /@import/], ['<svg><foreignObject><img src="x"/></foreignObject></svg>', /<foreignObject>/],
    ['<svg><use href="#a"><set attributeName="href" to="https://example.com"/></use></svg>', /attributeName/],
  ];
  for (const [svg, found] of bad) assert.match(wrong(svg).join(), found, svg);
});

test('an option of a card that leads nowhere is named, with what there is', () => {
  const home = exampleHome();
  assert.equal(unknownOption(home, { room: 'living', page: 'home' }), undefined);
  assert.equal(unknownOption(home, {}), undefined);
  assert.deepEqual(unknownOption(loadHome('studio'), { room: 'livng' }), { option: 'room', id: 'livng', known: ['loft'] });
  assert.equal(unknownOption(home, { vacuum: 'washer' })?.option, 'vacuum');
  assert.equal(unknownOption(home, { device: 'washer' }), undefined);
});

test('a device says which tab it is on, and what guards the home is on Security without saying so', () => {
  const settings = (tab?: string) => ({ version: 2, rooms: {}, devices: [
    { id: 'lock', kind: 'lock', entity: 'lock.a' }, { id: 'front', kind: 'door', entity: 'binary_sensor.a' }, { id: 'closet', kind: 'door', entity: 'binary_sensor.b', inside: true },
    { id: 'meter', kind: 'other', entity: 'sensor.a', ...(tab && { tab }) }, { id: 'boiler', kind: 'heater', entity: 'switch.a', tab: 'energy' }, { id: 'mower', kind: 'other', entity: 'lawn_mower.a' },
  ] });
  const on = (tab: 'security' | 'energy') => devicesOn(readHome(settings('energy')).home!, tab).map(({ id }) => id);
  assert.deepEqual([on('security'), on('energy')], [['lock', 'front'], ['meter', 'boiler']]);
  assert.match(readHome(settings('garden')).problems.map(({ path, message }) => `${path} ${message}`).join(), /devices\[3\]\.tab expected one of "security", "energy"/);
});

test('a home that still has Media among its tabs works, without it', () => {
  const settings = readSettings('studio') as Settings;
  settings.home = { ...settings.home, tabs: ['home', 'media', 'lights'] as never };
  assert.deepEqual(readHome(settings).home?.tabs, ['home', 'lights']);
  settings.home.tabs = ['lights', 'home', 'lights'];
  assert.deepEqual(readHome(settings).home?.tabs, ['lights', 'home'], 'one that is there twice shows once');
  settings.home.tabs = ['cinema'] as never;
  assert.match(readHome(settings).problems[0]?.message ?? '', /expected one of "home", "lights", "climate", "chores"/);
});

test('a home that still has the settings of Overview and of pages that are gone works, without them', () => {
  const settings = readSettings('studio') as Settings;
  const old = {
    ...settings, home: { ...settings.home, sections: ['climate', 'rooms'], pages: { vacuum: '/house/robot', climate: '/house/climate', health: '/house/health' } },
    chart: [{ room: 'loft', colour: '#38bdf8' }, { room: 'gone' }],
    actions: [{ name: 'Reading', run: 'script.reading', show: ['overview', 'map'] }, { name: 'Out', run: 'script.out', show: ['overview'] }],
  };
  const { home, problems } = readHome(old);
  assert.deepEqual(problems, []);
  assert.deepEqual([actionsOn(home!, 'map'), actionsOn(home!, 'room-panel')].map((all) => all.map(({ name }) => name)), [['Reading'], []]);
  assert.equal(JSON.parse(schema()).properties.home.properties.sections, undefined, 'removed home.sections stays absent');
  assert.doesNotMatch(schema(), /"(?:chart|overview|health)"/, 'an editor offers none of them');
  assert.match(readHome({ ...old, charts: [] }).problems[0]?.message ?? '', /^is not a setting/);
});

test('settings stay the same when they are written for people and read again', () => {
  for (const name of ['example', 'studio']) {
    const settings = readSettings(name);
    assert.deepEqual(JSON.parse(print(settings)), settings);
  }
  assert.ok(print(readSettings('example')).split('\n').every((line) => line.includes('<') || line.length < 160));
});

test('settings are compared by place', () => {
  assert.deepEqual(differences({ rooms: { a: { name: 'A' }, b: {} }, x: [1, 2] }, { rooms: { a: { name: 'B' } }, x: [1, 3] }), ['rooms.a.name', 'rooms.b', 'x.1']);
  assert.deepEqual(differences(undefined, {}), ['everything']);
});

test('the store reads the settings once, follows changes, and says what is wrong', async () => {
  const store = new HomeStore();
  let settings: unknown = readSettings('studio');
  let asked = 0;
  let changed: ((event: unknown) => void) | undefined;
  const hass = {
    callWS: async (message: Record<string, unknown>) => {
      asked++;
      assert.equal(message.url_path, SETTINGS_PAGE);
      if (settings === undefined) throw Object.assign(new Error('No config found.'), { code: 'config_not_found' });
      return { [SETTINGS_KEY]: settings };
    },
    connection: { subscribeEvents: async (listener: (event: unknown) => void) => { changed = listener; return () => {}; } },
  };
  let told = 0;
  store.subscribe(() => { told++; });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  store.connect(hass);
  store.connect({ ...hass });
  await settle();
  assert.deepEqual([asked, told, store.home?.rooms[0]?.name], [1, 1, 'Loft']);
  const save = async (url_path = SETTINGS_PAGE) => { changed?.({ data: { url_path } }); await settle(); };
  await save('another-dashboard');
  assert.equal(asked, 1);
  await save();
  assert.deepEqual([asked, told], [2, 1], 'the same settings change nothing');
  settings = { version: 2, rooms: { loft: { name: 5 } } };
  await save();
  assert.deepEqual(store.trouble, { kind: 'wrong', problems: [{ path: 'rooms.loft.name', code: 'wrong_value', message: 'expected some text, got 5' }] });
  assert.equal(store.home?.rooms[0]?.name, 'Loft', 'somebody’s slip leaves the home as it was');
  await assert.rejects(store.change(() => {}), /the settings have a mistake/);
  settings = readSettings('studio');
  await save();
  assert.deepEqual([store.home?.rooms[0]?.name, store.trouble], ['Loft', { kind: 'none' }]);
  settings = undefined;
  await save();
  assert.deepEqual([store.home, store.trouble], [undefined, { kind: 'missing' }]);
  settings = readSettings('studio');
  await save();
  assert.equal(store.home?.rooms[0]?.name, 'Loft', 'the same settings come back');
});

test('an open page follows an area that gets another name or sensor', async () => {
  const store = new HomeStore();
  const area = (name: string, temperature: string | null) => ({ office: { name, icon: null, temperature_entity_id: temperature, humidity_entity_id: null } });
  const connection = {};
  const hass = (areas: ReturnType<typeof area>) => ({ connection, areas, callWS: async () => ({ [SETTINGS_KEY]: { version: 2, rooms: { office: { area: 'office' } } } }) });
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  const first = area('Office', null);
  store.connect(hass(first));
  await settle();
  let told = 0;
  store.subscribe(() => { told++; });
  store.connect(hass(first));
  store.connect(hass({ ...first }));
  await settle();
  assert.equal(told, 0, 'nothing that the home uses is different');
  store.connect(hass(area('Study', 'sensor.study')));
  await settle();
  assert.deepEqual([told, store.home?.rooms[0]?.name, store.home?.rooms[0]?.temperature], [1, 'Study', 'sensor.study']);
});

test('of two saves shortly after each other the newer one shows, also when the older one loads a module', async (t) => {
  t.mock.method(console, 'error', () => {});
  const store = new HomeStore();
  const named = (name: string, more = {}) => ({ version: 2, rooms: { loft: { name } }, ...more });
  await Promise.all([store.show(named('Older', { modules: { slow: 'export default () => ({});' } })), store.show(named('Newer'))]);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(store.home?.rooms[0]?.name, 'Newer');
});

test('nobody’s changes are lost: settings that others changed meanwhile are not replaced, and the rest of the page stays', async () => {
  const views = [{ title: 'Mine' }];
  let page: Record<string, unknown> | undefined;
  const ask = async (message: { type: string } & Record<string, unknown>) => {
    if (message.type === 'lovelace/dashboards/list') return page ? [{ url_path: SETTINGS_PAGE }] : [];
    if (message.type === 'lovelace/config/save') page = message.config as Record<string, unknown>;
    return message.type === 'lovelace/config' ? page : null;
  };
  await saveSettings(ask, { version: 2 }, { settings: undefined });
  assert.deepEqual(page?.[SETTINGS_KEY], { version: 2 });
  page = { views, [SETTINGS_KEY]: { version: 2, rooms: {} } };
  await assert.rejects(saveSettings(ask, { version: 2, rooms: { a: {} } }, { settings: { version: 2 } }), /somebody changed the settings meanwhile/);
  assert.deepEqual(page, { views, [SETTINGS_KEY]: { version: 2, rooms: {} } });
  await saveSettings(ask, { version: 2, rooms: { a: {} } }, { settings: { version: 2, rooms: {} } });
  assert.deepEqual(page, { views, [SETTINGS_KEY]: { version: 2, rooms: { a: {} } } });
  // A page that can't be read isn't empty.
  const silent = async (message: { type: string }) => { if (message.type === 'lovelace/config') throw new Error('timeout'); return [{ url_path: SETTINGS_PAGE }]; };
  await assert.rejects(saveSettings(silent, {}, { settings: undefined }), /timeout/);
});

test('the store tries again when Home Assistant doesn’t answer, a little later each time', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const store = new HomeStore();
  let asked = 0;
  store.connect({ callWS: async () => {
    asked++;
    if (asked < 3) throw new Error('timeout');
    return { [SETTINGS_KEY]: readSettings('studio') };
  } });
  const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  await settle();
  assert.deepEqual([asked, store.trouble], [1, { kind: 'unreachable' }]);
  t.mock.timers.tick(2000);
  await settle();
  t.mock.timers.tick(2000);
  await settle();
  assert.equal(asked, 2, 'twice as long the second time');
  t.mock.timers.tick(2000);
  await settle();
  assert.deepEqual([asked, store.home?.rooms[0]?.name], [3, 'Loft']);
});

test('the reference and the schema for editors say what the rules say now', () => {
  assert.equal(readFileSync('docs/settings.md', 'utf8'), reference(), 'run npm run reference');
  assert.equal(readFileSync('config/settings.schema.json', 'utf8'), schema(), 'run npm run reference');
});

/** A browser that keeps what a page stores. */
function browserStorage(t: TestContext) {
  const kept = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { removeItem: (key: string) => kept.delete(key), getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => kept.set(key, value) } });
  t.after(() => { Reflect.deleteProperty(globalThis, 'localStorage'); });
}

test('the page draws from the copy the browser kept, with its settings, and the same ones from Home Assistant change nothing', async (t) => {
  browserStorage(t);
  const settings = readSettings('studio');
  const hass = { user: { id: 'resident' }, callWS: async () => ({ [SETTINGS_KEY]: settings }) };
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5));
  new HomeStore().connect(hass);
  await settle();
  const next = new HomeStore();
  let told = 0;
  next.subscribe(() => { told++; });
  next.connect({ ...hass });
  assert.deepEqual([next.home?.rooms[0]?.name, next.settings], ['Loft', settings], 'before Home Assistant answered');
  await settle();
  assert.deepEqual([told, next.settings], [1, settings]);
});

test('a home with private modules has the copy to fall back to, but Home Assistant is asked first', async (t) => {
  browserStorage(t);
  t.after(() => useModules(new Map()));
  t.mock.timers.enable({ apis: ['setTimeout'] }); // a page that got no answer asks again, not here
  const settle = async () => { for (const from = Date.now(); Date.now() - from < 30;) await new Promise((resolve) => setImmediate(resolve)); };
  const home = (name: string) => ({ version: 2, rooms: { loft: { name } },
    devices: [{ id: 'one', kind: 'other', entity: 'sensor.one', module: 'own' }], modules: { own: 'export default () => ({});' } });
  /** A page opened new, and what Home Assistant says: settings, or nothing at all. */
  const open = async (settings: unknown) => {
    useModules(new Map());
    const store = new HomeStore();
    const seen: (string | undefined)[] = [];
    store.subscribe(() => seen.push(store.home?.rooms[0]?.name));
    store.connect({ user: { id: 'resident' }, callWS: async () => {
      if (!settings) throw new Error('timeout');
      return { [SETTINGS_KEY]: settings };
    } });
    await settle();
    return { store, seen };
  };
  await open(home('Before'));

  const silent = await open(undefined);
  assert.equal(silent.store.home?.rooms[0]?.name, 'Before', 'Home Assistant doesn’t answer');
  assert.ok(privateModule('own')?.make, 'with its module');

  const slip = { ...home('Slip'), rooms: { loft: { name: 'Slip', light: 'kitchen' } } };
  const wrong = await open(slip);
  assert.deepEqual([wrong.store.home?.rooms[0]?.name, wrong.store.trouble.kind], ['Before', 'wrong'], 'the settings have a mistake');
  assert.equal(wrong.store.settings, slip, 'the editor has what is in Home Assistant');

  // A module that hangs would otherwise stay in every browser, also after somebody mended it.
  assert.deepEqual((await open(home('Mended'))).seen, ['Mended'], 'the copy isn’t used while Home Assistant answers');
});

test('formatting never rewrites spaces in bracketed text', () => {
  const data = { room: [{ name: 'Area [ A ]', labels: ['[ [ ] ]', '\n[ ]', '"[ ]"'] }] };
  assert.deepEqual(JSON.parse(print(data)), data);
});

test('a card only accepts an explicit device of its kind', () => {
  const home = loadHome('example');
  for (const kind of ['vacuum', 'player', 'appliance'] as const) {
    const device = devicesOf(home, kind)[0]!.id;
    assert.equal(unknownOption(home, { device }, kind), undefined);
    assert.equal(unknownOption(home, { device }, kind === 'player' ? 'vacuum' : 'player')?.option, 'device');
  }
});

test('health keeps legacy IDs and validates issue kinds', () => {
  const settings = (key: string) => readHome({ version: 2, rooms: {}, home: { ignored_findings: [key] } });
  for (const key of ['sensor.cell', 'sensor.cell#battery']) assert.deepEqual(settings(key).home?.ignoredFindings, [key]);
  assert.ok(settings('sensor.cell#typo').problems.length);
});

test('what plays the film is enough for a menu, and the lights for it take their lamps, a script and a scene', () => {
  const of = (films: object) => {
    const set = readSettings('example') as Settings;
    set.films = films;
    return readHome(set);
  };
  const { home, problems } = of({ player: 'media_player.film' });
  assert.deepEqual([problems, home!.films], [[], { player: 'media_player.film', lamps: [] }]);
  assert.deepEqual(of({ player: 'media_player.film', script: 'script.film' }).problems.map(({ path, message }) => `${path} ${message}`),
    ['films.lamps is missing', 'films.saved is missing']);
});

test('two film groups cannot share the same saved level', () => {
  const set = readSettings('example') as Settings;
  withFilms(set);
  set.films!.lamps!.push({ ...set.films!.lamps![0]! });
  assert.ok(readHome(set).problems.some(({ path, message }) => path.startsWith('films.lamps') && message.includes('used twice')));
});

test('weather warnings come from a sensor, of either kind, and not from the weather itself', () => {
  const read = (weather_warnings: string) => readHome({ version: 2, rooms: {}, home: { weather_warnings } });
  for (const id of ['sensor.warnings', 'binary_sensor.warnings']) assert.equal(read(id).home?.weatherWarnings, id);
  assert.deepEqual(read('weather.home').problems.map(({ path }) => path), ['home.weather_warnings']);
});

test('coordination is optional and requires a script entity', () => {
  assert.deepEqual(problemsOf((s) => { s.home!.settings_lock = 'script.guard'; }), []);
  assert.match(problemsOf((s) => { s.home!.settings_lock = 'scene.guard'; })[0]!, /home.settings_lock/);
  assert.equal(readHome(readSettings('studio')).problems.length, 0);
});

test('photos for a screen at rest come from a folder of the media browser, after five minutes unless set, and one tick turns them off', () => {
  const read = (photos: object) => readHome({ version: 2, rooms: {}, home: { photos } } as never);
  assert.deepEqual(read({ folder: ALBUM }).home!.photos, { folder: ALBUM, minutes: 5 });
  assert.deepEqual(read({ folder: ALBUM, minutes: 2 }).home!.photos, { folder: ALBUM, minutes: 2 });
  assert.equal(read({ folder: ALBUM, off: true }).home!.photos, undefined);
  const wrong = (photos: object) => read(photos).problems.map(({ path }) => path);
  assert.deepEqual([wrong({ folder: '/local/photos' }), wrong({ minutes: 5 }), wrong({ folder: ALBUM, minutes: 0 })], [['home.photos.folder'], ['home.photos.folder'], ['home.photos.minutes']]);
});

test('a script may start films, also in a home without lights for them', () => {
  const wrong = (films: object) => readHome({ version: 2, rooms: {}, films } as never).problems.map(({ path }) => path);
  assert.deepEqual(wrong({ player: 'media_player.app', start_script: 'script.start_film' }), []);
  assert.deepEqual(wrong({ start_script: 'automation.start_film' }), ['films.start_script']);
});

test('automatic film lights need the lights for films, and a toggle', () => {
  const lights = { lamps: [{ id: 'tv', name: 'TV', lights: ['light.tv'], film: 10, intermission: 40 }], script: 'script.film', saved: 'scene.before_film' };
  const wrong = (films: object) => readHome({ version: 2, rooms: {}, films } as never).problems.map(({ path }) => path);
  assert.deepEqual(wrong({ ...lights, start_lights: 'input_boolean.film_start' }), []);
  assert.deepEqual(wrong({ start_lights: 'input_boolean.film_start' }), ['films.lamps', 'films.script', 'films.saved']);
  assert.deepEqual(wrong({ ...lights, start_lights: 'switch.film_start' }), ['films.start_lights']);
});
