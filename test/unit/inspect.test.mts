// The inspection of settings: a code for each kind of mistake, which checks were made, what the cards decide by themselves, and what blueprints take.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { blueprintPath, filmBlueprints } from '../../src/features/setup/film-blueprints.ts';
import { impliedChanges } from '../../src/features/setup/implied.ts';
import { inspectCandidate } from '../../src/features/setup/inspect.ts';
import { impliedHtml } from '../../src/features/setup/page/review.ts';
import { loadModules, bindModules } from '../../src/home/modules.ts';
import { CODES } from '../../src/home/diagnostics.ts';
import { readHome } from '../../src/home/home.ts';
import { textOf } from './text-of.mts';

const rooms = { living: { name: 'Living', light: 'light.living' }, study: { name: 'Study', light: 'light.study' } };
const home = (more: object = {}) => ({ version: 2, rooms, ...more });
const is = (state: string, attributes: object = {}) => ({ state, attributes });

test('each kind of mistake has a code of its own, with what to do about it', () => {
  const codes = (more: object, around = {}) => inspectCandidate(home(more), around).errors.map(({ code }) => code);
  const lamp = { name: 'Lamp', lights: ['light.a'], at: [1, 1] };
  const floor = (more: object, shape: object = {}) => ({ plan: { floors: [{ id: 'one', view: [0, 0, 100, 100], walls: { outer: [], inner: [], railing: [] }, rooms: { living: { outline: [[0, 0], [9, 0], [9, 9]], label: [5, 5], ...shape } }, ...more }] } });
  const pump = { id: 'pump', kind: 'other', entity: 'sensor.pump' };
  const own = (spec: object, device: object = {}) => ({ modules: { own: 'export default () => ({})' }, home: { adapters: [{ id: 'own', kind: 'other', ...spec }] }, devices: [{ ...pump, module: 'own', ...device }] });
  const group = (section: object) => ({ home: { collections: [{ id: 'garden', name: 'Garden', sections: [{ name: 'All', ...section }] }] } });
  assert.deepEqual([
    codes({ devices: 5 }), codes({ devices: [{ id: 'a', kind: 'lock' }] }), codes({ lamps: [] }), codes({ devices: [pump, pump] }),
    codes({ devices: [{ ...pump, room: 'attic' }] }), codes({ devices: [{ id: 'd', kind: 'door', entity: 'binary_sensor.d', opening: 'gate' }] }),
    codes({ films: { tv: 'none' } }), codes(group({ devices: ['none'] })), codes(group({ actions: ['none'] })), codes({ home: { time_zone: 'Mars/One' } }),
    codes({ modules: { own: 'const a = 1' } }), codes({ home: { adapters: [{ id: 'own', kind: 'other' }] } }), codes(own({ kind: 'player' })), codes(own({ base: 'none' })),
    codes(own({ parameters: [{ id: 'limit', max: 3 }] }, { parameters: [{ id: 'limit', value: 4 }] })), codes(own({}, { parameters: [{ id: 'limit', value: 4 }] })),
    codes(own({ roles: [{ id: 'tank', domain: 'sensor', required: true }] })), codes(own({ roles: [{ id: 'tank', domain: 'sensor' }] }, { entities: { tank: 'switch.a' } })),
    codes(floor({ view: [0, 0, 0, 9] })), codes(floor({}, { lamps: [{ ...lamp, twinkle: true }] })), codes(floor({ artwork: '<svg><script/></svg>' })),
    codes({ rooms: { hall: { area: 'gone' } } }, { areas: {} }),
  ], [
    ['wrong_value'], ['missing'], ['unknown_setting'], ['duplicate_id'], ['unknown_room'], ['unknown_opening'], ['unknown_tv'], ['unknown_device'], ['unknown_action'],
    ['time_zone'], ['module_code'], ['module_missing'], ['module_kind'], ['unknown_base'], ['out_of_range'], ['unknown_parameter'], ['missing'], ['role_domain'],
    ['plan_size'], ['lamp_shape'], ['unsafe_drawing'], ['unknown_area'],
  ]);
  const [wrong] = inspectCandidate(home({ devices: [{ ...pump, room: 'attic' }] })).errors;
  assert.deepEqual([wrong!.path, wrong!.severity, wrong!.fix], ['devices[0].room', 'error', CODES.unknown_room]);
});

test('it says which checks passed, failed, or couldn’t be made', () => {
  const settings = home({ devices: [{ id: 'boiler', kind: 'heater', entity: 'switch.boiler', power: 'sensor.boiler' }] });
  const all = { 'light.living': is('on'), 'light.study': is('unavailable'), 'switch.boiler': is('on'), 'sensor.boiler': is('5', { unit_of_measurement: 'kWh' }) };
  const offline = inspectCandidate(settings), live = inspectCandidate(settings, { areas: {} }, { states: all } as never);
  const { fields, references, areas, entities, units, execution } = offline.checks;
  assert.deepEqual([fields, references, areas, entities, units, execution], ['passed', 'passed', 'unverified', 'unverified', 'unverified', 'unverified']);
  assert.deepEqual(live.checks, { fields: 'passed', references: 'passed', areas: 'passed', modules: 'passed', roles: 'passed', entities: 'passed', availability: 'failed', units: 'failed', execution: 'unverified' });
  assert.deepEqual(live.warnings.map(({ code, path }) => [code, path]), [['unavailable_entity', 'rooms.study.light'], ['power_unit', 'devices[0].power']]);
  const broken = inspectCandidate(home({ devices: 5 }), {}, { states: all } as never).checks;
  assert.deepEqual([broken.fields, broken.references, broken.entities], ['failed', 'unverified', 'unverified'], 'nobody looked further');
  const lost = inspectCandidate(home({ devices: [{ id: 'a', kind: 'lock', entity: 'lock.a', room: 'attic' }] })).checks;
  assert.deepEqual([lost.fields, lost.references, lost.roles], ['passed', 'failed', 'unverified']);
});

test('what the settings leave open is said when it becomes another one, and not when they say it themselves', () => {
  const speaker = (id: string, more = {}) => ({ id, kind: 'player', name: id, entity: `media_player.${id}`, ...more });
  const two = home({ devices: [speaker('kitchen'), speaker('attic')] }), turned = home({ devices: [speaker('attic'), speaker('kitchen')] });
  assert.deepEqual(impliedChanges(two, turned), [{ what: 'main_player', before: 'kitchen', after: 'attic' }]);
  assert.deepEqual(impliedChanges(two, home({ devices: [speaker('attic', { main: true }), speaker('kitchen')] })), [], 'somebody chose it');
  const { living, study } = rooms;
  assert.deepEqual(impliedChanges(home(), home({ rooms: { study, living } })), [{ what: 'main_room', before: 'Living', after: 'Study' }]);
  assert.deepEqual(impliedChanges(home(), home({ rooms: { study, living }, home: { main_room: 'living' } })), []);
  assert.deepEqual(impliedChanges(home(), home({ devices: 5 })), [], 'not while there are mistakes');
  assert.match(textOf(impliedHtml(two, turned, undefined) as never), /leave them open.*Main speaker<\/b> kitchen → attic/s);
  assert.equal(impliedHtml(two, two, undefined), '');
  const { defaults, defaultChanges } = inspectCandidate(turned, undefined, undefined, two);
  assert.deepEqual([defaults!.find(({ what }) => what === 'main_player'), defaultChanges], [{ what: 'main_player', is: 'attic', says: 'attic', set: false }, impliedChanges(two, turned)]);
});

const LAMPS = [{ id: 'floor', name: 'Floor lamp', lights: ['light.a'], film: 0, intermission: 30 }];
const cinema = (films: object = {}) => readHome(home({ devices: [{ id: 'tv', kind: 'tv', entity: 'media_player.tv' }],
  films: { lamps: LAMPS, script: 'script.film', saved: 'scene.before', mode: 'input_select.film', levels: 'input_text.levels', player: 'media_player.film', module: 'plex', ...films } })).home!;

test('candidate blueprints use only known descriptors, independent of the active private module', async () => {
  const input = home({ devices: [{ id: 'tv', kind: 'tv', entity: 'media_player.tv' }],
    films: { lamps: LAMPS, script: 'script.film', saved: 'scene.before', mode: 'input_select.film', player: 'media_player.film', module: 'plex' } });
  const before = inspectCandidate(input);
  assert.equal(before.blueprints?.[1]?.input.source, 'Plex');
  const live = cinema();
  bindModules(live, await loadModules({ plex: 'export default () => ({ name: "Another", shows: () => true })' }));
  assert.equal(filmBlueprints(live)[1]?.input.source, '');
  assert.deepEqual(inspectCandidate(input).blueprints, before.blueprints);
  const privateDraft = inspectCandidate({ ...input, modules: { plex: 'export default () => { throw Error() }' } });
  assert.equal(privateDraft.checks.filmBlueprints, 'unverified');
  assert.equal(privateDraft.blueprints?.[1]?.input.source, undefined);
  assert.equal(privateDraft.blueprints?.[0]?.input.follow, undefined);
});

test('the blueprints for films are filled in from the settings, with inputs that they have', () => {
  const [lights, follow] = filmBlueprints(cinema());
  assert.deepEqual(lights!.input, { lamps: LAMPS, levels: 'input_text.levels', mode: 'input_select.film', saved: 'before', follow: 'Plex' });
  assert.deepEqual(follow!.input, { script: 'script.film', mode: 'input_select.film', player: 'media_player.film', tv: 'media_player.tv', source: 'Plex' });
  for (const { blueprint, input } of [lights!, follow!]) {
    const known = [...readFileSync(`home-assistant/${blueprint}.yaml`, 'utf8').split(/^mode:/m)[0]!.matchAll(/^ {4}(\w+):$/gm)].map(([, name]) => name!);
    assert.deepEqual(Object.keys(input).filter((name) => !known.includes(name)), [], blueprint);
  }
  const options = (...names: string[]) => ({ states: { 'input_select.film': is('Inactive', { options: ['Inactive', 'Film', ...names.map((name) => `Film · ${name}`)] }) } }) as never;
  assert.equal(filmBlueprints(cinema(), options('Jellyfin'))[0]!.input.follow, 'Jellyfin', 'what the drop-down calls it');
  const basics = filmBlueprints(cinema({ module: undefined }));
  assert.deepEqual([basics[0]!.input.follow, basics[1]!.input.source], [undefined, ''], 'the blueprint’s own name, and any source');
  assert.equal(filmBlueprints(cinema({ mode: undefined })).length, 1, 'nothing to follow with');
  assert.deepEqual(filmBlueprints(readHome(home({ films: { player: 'media_player.film' } })).home!), []);
});

test('a blueprint is found wherever Home Assistant keeps it', async () => {
  const about = { blueprint: 'film-lights', domain: 'script' } as const;
  assert.deepEqual(await blueprintPath(async () => ({ 'me/film-lights.yaml': {} }), about), { path: 'me/film-lights.yaml', imported: true });
  assert.deepEqual(await blueprintPath(async () => ({ 'me/other.yaml': { metadata: { source_url: 'https://example.org/film-lights.yaml' } } }), about), { path: 'me/other.yaml', imported: true });
  for (const answer of [{}, undefined]) assert.deepEqual(await blueprintPath(async () => answer, about), { path: 'einarhg/film-lights.yaml', imported: false });
});
