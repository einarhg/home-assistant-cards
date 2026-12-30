// What a blueprint has from the settings too: whether it is still the same.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { checkExtras } from '../../src/features/setup/extras.ts';
import { alarmTwice, filmFollowTwice, filmLightsTwice, heaterTwice, differencesFromBlueprint } from '../../src/features/setup/twice.ts';
import type { Twice } from '../../src/features/setup/twice.ts';
import { devicesOf, readHome } from '../../src/home/home.ts';
import type { Settings } from '../../config/load.mts';

type Message = { type: string } & Record<string, unknown>;
const LAMPS = [{ id: 'floor', name: 'Floor lamp', lights: ['light.a', 'light.b'], film: 0, intermission: 30 }, { id: 'shelf', name: 'Shelf', lights: ['light.c'], film: 10, intermission: 40 }];
const home = readHome({
  version: 2,
  rooms: { bedroom: { name: 'Bedroom', alarm: { time: 'input_datetime.up', active: 'input_boolean.up', lights: 'input_boolean.lights' } } },
  devices: [
    { id: 'tub', kind: 'heater', name: 'Tub', entity: 'switch.tub', power: 'sensor.tub', heating_watts: 1500, use_temperature: 38,
      record: { state: 'input_select.tub', since: 'input_datetime.tub', calendar: 'calendar.tub' } },
    { id: 'tv', kind: 'tv', entity: 'media_player.tv', also: ['media_player.cast'] },
  ],
  films: { lamps: LAMPS, script: 'script.film', saved: 'scene.before', mode: 'input_select.film', player: 'media_player.film' },
} as Settings).home!;
const tub = devicesOf(home, 'heater')[0]!;
/** As Home Assistant gives them: the blueprint is filled in already. A calendar is a list there, and a helper that isn't given an empty one. */
const TUB = { state: 'input_select.tub', power: 'sensor.tub', since: 'input_datetime.tub', calendar: ['calendar.tub'], limit: 1500, use: 38, standby: 38, nothing: 3, loss: 40 };
const FILM = { lamps: LAMPS, levels_helper: 'input_text.levels', mode_helper: 'input_select.film', saved: 'before' };
const FOLLOW = { mode_helper: 'input_select.film', player_entity: 'media_player.film', tv: 'media_player.cast', source: '' };
const ALARM = { helper: 'input_boolean.up', weekend_time: [], weekend_helper: [], covers_helper: [], lights_helper: 'input_boolean.lights', brightness_helper: [], minutes_helper: [] };
const compare = async (twice: Twice[], variables: unknown) =>
  await differencesFromBlueprint(async () => ({ config: { variables } }), 'automation.a', twice) ?? [];

test('what is the same in both is not mentioned, however Home Assistant writes it', async () => {
  assert.deepEqual(await compare(heaterTwice(tub), TUB), [], 'one temperature is there twice, and only the automation knows from when on it draws nothing');
  assert.deepEqual(await compare(heaterTwice(tub), { ...TUB, limit: '1500' }), []);
  assert.deepEqual(await compare(filmLightsTwice(home.films!), { ...FILM, lamps: [LAMPS[1], { ...LAMPS[0], name: 'Lamp', icon: 'mdi:lamp', lights: ['light.b', 'light.a'] }] }), [],
    'neither the order nor the name of a group matters to its script');
  assert.deepEqual(await compare(filmFollowTwice(home), FOLLOW), [], 'the same TV by another of its players');
  assert.deepEqual(await compare(alarmTwice(home.rooms[0]!.alarm!), ALARM), []);
});

test('what isn’t the same is named', async () => {
  assert.equal((await compare(heaterTwice(tub), { ...TUB, use: 40, limit: 200 })).length, 2);
  const lamps = async (theirs: unknown) => compare(filmLightsTwice(home.films!), { ...FILM, lamps: theirs });
  assert.deepEqual(await lamps([LAMPS[0]]), ['Shelf'], 'a group that is new in the settings');
  assert.deepEqual(await lamps([...LAMPS, { id: 'old', name: 'Old lamp', lights: ['light.d'], film: 0, intermission: 0 }]), ['Old lamp']);
  assert.deepEqual(await lamps([{ ...LAMPS[0], film: 5 }, { ...LAMPS[1], lights: [] }]), ['Floor lamp', 'Shelf']);
  assert.deepEqual(await lamps('{{ lamps }}'), ['Floor lamp', 'Shelf']);
  assert.equal((await compare(filmFollowTwice(home), { ...FOLLOW, tv: 'media_player.other' })).length, 1);
  assert.equal((await compare(alarmTwice(home.rooms[0]!.alarm!), { ...ALARM, lights_helper: [] })).length, 1, 'the switch on the panel would do nothing');
});

test('nothing is claimed about a script of the home’s own, or when Home Assistant doesn’t say', async () => {
  for (const variables of [undefined, {}, { lamps: [] }]) assert.deepEqual(await compare(filmLightsTwice(home.films!), variables), []);
  assert.deepEqual(await differencesFromBlueprint(async () => { throw new Error('Unauthorized'); }, 'script.film', filmLightsTwice(home.films!)), undefined);
});

test('the blueprints have each of these from what somebody filled in', () => {
  const inputs = (name: string) => [...readFileSync(`home-assistant/${name}.yaml`, 'utf8').matchAll(/^ {2}(\w+): !input /gm)].map(([, variable]) => variable!);
  for (const [name, twice] of [['hot-tub-record', heaterTwice(tub)], ['film-lights', filmLightsTwice(home.films!)], ['film-follow', filmFollowTwice(home)],
    ['wake-up', alarmTwice(home.rooms[0]!.alarm!)]] as const) {
    assert.deepEqual(twice.map(({ variable }) => variable).filter((variable) => !inputs(name).includes(variable)), [], name);
  }
});

test('the page says it, and finds the one of several automations that it is about', async () => {
  const states = Object.fromEntries(['script.film', 'input_select.film', 'input_select.tub', 'input_datetime.tub', 'calendar.tub', 'input_datetime.up', 'input_boolean.up',
    'input_boolean.lights', 'automation.tub', 'automation.message', 'automation.old', 'automation.follow', 'automation.up'].map((id) => [id, { state: 'on', attributes: { friendly_name: id } }]));
  const said = async (configs: Record<string, object>, changed = false) => {
    const ask = async ({ type, item_id: item, entity_id: id }: Message) => {
      if (type === 'blueprint/list') return { 'example/wake-up.yaml': { metadata: {} } };
      if (type !== 'search/related') return { config: { variables: configs[String(id)] ?? {}, triggers: [{ id: 'usual', at: changed ? 'input_datetime.old' : 'input_datetime.up' }] } };
      return { automation: ({ 'input_select.tub': ['automation.message', 'automation.old', 'automation.tub'], 'media_player.film': changed ? [] : ['automation.follow'], 'script.film': ['automation.follow'],
        'input_datetime.up': changed ? [] : ['automation.up'], 'example/wake-up.yaml': ['automation.up', 'automation.old'] } as Record<string, string[]>)[String(item)] ?? [] };
    };
    return (await checkExtras(ask, { states } as never, home, 0)).map(({ state, about }) => [state, about] as const);
  };
  const own = await said({ 'automation.tub': TUB });
  assert.deepEqual(own.map(([state]) => state), ['unknown', 'unknown', 'works', 'unknown'], 'a script or an automation of the home’s own is there, and nobody can compare it');
  const fine = { 'automation.tub': TUB, 'script.film': FILM, 'automation.follow': FOLLOW, 'automation.up': ALARM };
  assert.deepEqual((await said(fine)).map(([state]) => state), ['works', 'works', 'works', 'works']);
  const [film, follow, heater, alarm] = await said({ ...fine, 'script.film': { ...FILM, lamps: [] }, 'automation.tub': { ...TUB, power: 'sensor.other' } });
  assert.match(film!.join(), /^broken,script\.film.*Floor lamp and shelf/);
  assert.match(heater!.join(), /^broken,automation\.tub/, 'and not the one that sends a message');
  assert.deepEqual([follow![0], alarm![0]], ['works', 'works']);
  states['automation.tub']!.state = 'off';
  const [, stale, disabled, time] = await said({ ...fine, 'automation.follow': { ...FOLLOW, player_entity: 'media_player.old' } }, true);
  assert.match(disabled!.join(), /^broken,.*automation.tub/, 'the notification does not write the helper');
  assert.match(stale!.join(), /^broken,.*What plays the film/i);
  assert.match(time!.join(), /^broken,.*Its time/i);
});
