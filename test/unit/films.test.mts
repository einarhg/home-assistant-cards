// Which film is on, and why none is: of a player and a TV that each say something of their own.

import assert from 'node:assert/strict';
import test from 'node:test';
import { filmOn, filmSetup, isRunning, readFilm } from '../../src/devices/player/film.ts';
import { readHome } from '../../src/home/home.ts';
import { canDo } from '../../src/devices/player/player.ts';
import { controlFilm, filmHtml, noFilmText } from '../../src/features/films/player.ts';
import { textOf } from './text-of.mts';

const NOW = Date.parse('2026-12-20T21:00:00Z');
const P = 'media_player.jelly', T = 'media_player.tv';
const hass = (player: string, tv?: string, { source, paused = 1, features = 0 }: { source?: string; paused?: number; features?: number } = {}) => ({ states: {
  [P]: { state: player, last_changed: new Date(NOW - paused * 3600e3).toISOString(), attributes: { friendly_name: 'Jelly', media_title: 'A film', supported_features: features } },
  ...(tv && { [T]: { state: tv, attributes: { source } } }),
} }) as never;
const setup = (module?: string) => ({ player: P, tv: T, module });

test('what the player says counts, unless the TV is off, shows something else, or somebody left hours ago', () => {
  const why = (...of: Parameters<typeof hass>) => readFilm(hass(...of), setup(), NOW).why ?? 'on';
  assert.deepEqual(['playing', 'buffering', 'paused', 'idle', 'off', 'unavailable'].map((state) => why(state, 'playing')), ['on', 'on', 'on', 'idle', 'idle', 'offline']);
  assert.deepEqual(['on', 'idle', 'paused', 'off', 'standby', 'unavailable'].map((state) => why('playing', state)), ['on', 'on', 'on', 'tv-off', 'tv-off', 'tv-off'], 'many TVs only say that they are on');
  assert.deepEqual([why('paused', 'on', { paused: 2 }), why('paused', 'on', { paused: 4 }), why('paused', 'paused', { paused: 4 })], ['on', 'left', 'on']);
  assert.equal(readFilm(hass('playing'), { player: P }, NOW).on, P, 'a home without a TV');
  assert.equal(readFilm(hass('playing'), {}, NOW).why, 'unset');
});

test('of Plex the TV has to say that it shows it, because a client that is gone may say for ever that it plays', () => {
  const why = (tv: string, source?: string) => readFilm(hass('playing', tv, source ? { source } : {}), setup('plex'), NOW).why ?? 'on';
  assert.deepEqual([why('playing', 'Plex'), why('buffering', 'Plex'), why('idle', 'Plex'), why('playing', 'Netflix'), why('off', 'Plex')], ['on', 'on', 'tv-other', 'tv-other', 'tv-off']);
});

test('of several TVs the one for films is meant: by its name, by its room, or whichever shows it, and never just the first', () => {
  const home = (films: object, ...rooms: string[]) => readHome({ version: 2, rooms: { den: { name: 'Den' }, attic: { name: 'Attic' } }, films: { player: P, ...films },
    devices: rooms.map((room, i) => ({ id: `tv${i}`, kind: 'tv', entity: `media_player.tv${i}`, room })) } as never).home!;
  const on = (films: object, ...tvs: string[]) => filmSetup(home(films, ...tvs));
  assert.equal(on({}, 'den').tv, 'media_player.tv0');
  assert.equal(on({ tv: 'tv1' }, 'den', 'attic').tv, 'media_player.tv1');
  assert.equal(on({ room: 'attic' }, 'den', 'attic').tv, 'media_player.tv1');
  const nowhere = filmSetup(readHome({ version: 2, rooms: { den: { name: 'Den' } }, films: { player: P },
    devices: [{ id: 'a', kind: 'tv', entity: 'media_player.a' }, { id: 'b', kind: 'tv', entity: 'media_player.b', room: 'den' }] } as never).home!);
  assert.deepEqual([nowhere.tv, nowhere.tvs], [undefined, ['media_player.a', 'media_player.b']], 'a TV without a room isn’t the one for films because there is no room for them');
  const any = on({}, 'den', 'attic'), why = (one: string, two: string) => readFilm({ states: {
    [P]: { state: 'playing', attributes: {} }, 'media_player.tv0': { state: one, attributes: {} }, 'media_player.tv1': { state: two, attributes: {} } } } as never, any, NOW).why ?? 'on';
  assert.deepEqual([any.tv, any.tvs], [undefined, ['media_player.tv0', 'media_player.tv1']]);
  assert.deepEqual([why('off', 'on'), why('on', 'off'), why('off', 'standby')], ['on', 'on', 'tv-off']);
});

test('neither music nor a podcast is a film, also on a TV that only says that it is on', () => {
  const states = { [P]: { state: 'playing', attributes: { media_content_type: 'music' } }, [T]: { state: 'on', attributes: { source: 'Console' } } };
  assert.equal(readFilm({ states } as never, setup(), NOW).why, 'idle');
  states[P]!.attributes.media_content_type = 'podcast';
  assert.equal(readFilm({ states } as never, setup(), NOW).why, 'idle');
});

test('the menu says why it shows nothing', () => {
  const says = (...of: Parameters<typeof hass>) => noFilmText(hass(...of), setup());
  assert.equal(says('idle', 'on'), 'Nothing is on: Jelly');
  assert.equal(says('playing', 'off'), 'Jelly plays something, and the TV is off');
  assert.equal(noFilmText(hass('playing', 'playing', { source: 'Netflix' }), setup('plex')), 'Jelly plays something, and the TV doesn’t show it (Netflix)');
  assert.equal(noFilmText(hass('playing', 'playing'), setup('plex')), 'Jelly plays something, and the TV doesn’t show it');
  assert.match(noFilmText(hass('playing'), {}), /^Nobody has chosen what plays the film/);
});

test('only what the player can do has a button, and nothing else is ever sent', async () => {
  const shown = (state: string, features: number) => [...textOf(filmHtml(hass(state, 'on', { features }), setup(), P)).matchAll(/aria-label=([A-Z][\w ]+)/g)].map(([, name]) => name);
  assert.deepEqual(shown('playing', 0), [], 'it can only be watched');
  assert.deepEqual(shown('playing', 1 + 16384), ['Pause']);
  assert.deepEqual([shown('paused', 1), shown('paused', 16384)], [[], ['Play']]);
  assert.deepEqual(shown('buffering', 1 + 2 + 4096), ['Rewind 10 seconds', 'Pause', 'Skip forward 30 seconds', 'Stop playback']);
  const sent = async (state: string, features: number, act: string) => {
    const calls: string[] = [];
    await controlFilm({ hass: hass(state, 'on', { features }), call: async (_domain, service) => { calls.push(service); return true; } }, P, act, () => {});
    return calls;
  };
  assert.deepEqual([await sent('playing', 0, 'playback'), await sent('playing', 1, 'playback'), await sent('paused', 16384, 'playback')], [[], ['media_pause'], ['media_play']]);
  assert.deepEqual([await sent('playing', 16384, 'stop'), await sent('playing', 4096, 'stop')], [[], ['media_stop']], 'Stop is 4096 in Home Assistant, and 16384 is Play');
  assert.deepEqual([canDo(hass('playing', 'on', { features: 4096 }), P, 'stop'), isRunning(hass('buffering'), P), filmOn(hass('playing'), { player: P })], [true, true, P]);
});
