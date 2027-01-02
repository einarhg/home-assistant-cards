// What Plex has on its shelf, where a film starts, and which player has the film that is on.

import assert from 'node:assert/strict';
import test from 'node:test';
import { KeptList } from '../../src/core/kept-list.ts';
import { episodeText, filmModule, filmSetup, readFilm } from '../../src/devices/player/film.ts';
import type { FilmSetup, LibraryHass } from '../../src/devices/player/types.ts';
import { Posters } from '../../src/features/films/posters.ts';
import { FilmShelf, readyShelf } from '../../src/features/films/shelf.ts';
import { canStart } from '../../src/features/films/starter.ts';
import { readHome } from '../../src/home/home.ts';
import { loadModules, bindModules } from '../../src/home/modules.ts';
import { CAST, PLEX, SHELF, TV } from '../states.mts';

const setup: FilmSetup = { player: PLEX, module: 'plex', tv: TV, others: [CAST] };
const OTHER = 'media_player.office_cast';
type Answers = Record<string, { children?: unknown[] } | Error>;
/** Home Assistant with these players, all of them Cast but the first two. `asked`: what it was asked. */
function made(players: Record<string, string>, more: Answers = {}) {
  const asked: { id: string; through: string }[] = [], ws: Record<string, unknown> = { ...SHELF.ws, ...more };
  const hass = {
    states: Object.fromEntries(Object.entries(players).map(([id, state]) => [id, { state, attributes: {} }])),
    entities: Object.fromEntries(Object.keys(players).filter((id) => ![PLEX, TV].includes(id)).map((id) => [id, { entity_id: id, platform: 'cast' }])),
    callWS: async ({ type, media_content_id: id, entity_id }: Record<string, unknown>) => {
      asked.push({ id: String(id), through: String(entity_id) });
      const answer = ws[`${String(type)} ${String(id)}`] ?? (id ? new Error('No such shelf') : ws[String(type)]);
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
  return { hass: hass as never as LibraryHass, asked };
}
const plex = filmModule(setup);
const shelf = (hass: LibraryHass, of = setup) => plex.shelf!(hass, of);
const hub = (name: string) => `media_player/browse_media plex://demo/server/${name}`;
const item = (n: number, type: string, title: string) => ({ title, media_content_type: type, media_content_id: `plex://demo/${n}` });

test('what was begun comes first, then films and series in turn, and each only once', async () => {
  const { hass, asked } = made({ [CAST]: 'off' }), found = await shelf(hass);
  assert.deepEqual(found.map(({ title, begun }) => [title, begun]), [['Salt (2024)', true], ['Harbour Lights - S01E03 - Low water', true], ['The Lantern Maker (2026)', false],
    ['Understudies - Season 2', false], ['Nine Quiet Miles (2025)', false], ['The Allotment (2026)', false], ['Paper Orchard (2026)', false], ['Twelve Ferries (2023)', false]],
  'a film that was begun has another ID there than among the new ones');
  assert.equal(found[1]!.media_content_id, 'plex://demo/11?resume=1', 'it goes on where it was');
  assert.deepEqual(found.map(({ series, season, episode }) => [series, season, episode]).filter(([series]) => series), [['Harbour Lights', 1, 3]]);
  assert.ok(asked.every(({ through }) => through === CAST));
});

test('an episode says which one it is, also with a dash in the name of its series', async () => {
  const of = async (title: string) => {
    const { hass } = made({ [CAST]: 'off' }, { [hub('home.ondeck')]: { children: [item(1, 'episode', title)] }, [hub('home.continue')]: { children: [] } });
    const { series, season, episode } = (await shelf(hass))[0]!;
    return [series, episodeText({ season, episode })];
  };
  assert.deepEqual(await of('Tide - Low water - S12E104 - The end - part 2'), ['Tide - Low water', 'S12 · E104']);
  assert.deepEqual(await of('Tide'), [undefined, '']);
});

test('at most six that were begun and six that are new, and hundreds of films are no more work', async () => {
  const many = (n: number, type: string, name: string) => ({ children: Array.from({ length: n }, (_, i) => item(1000 + i, type, `${name} ${i}`)) });
  const { hass } = made({ [CAST]: 'off' }, { [hub('home.continue')]: { children: [] }, [hub('home.ondeck')]: many(20, 'episode', 'Begun'), [hub('home.movies.recent')]: many(600, 'movie', 'Film'), [hub('home.television.recent')]: { children: [] } });
  const six = (name: string) => Array.from({ length: 6 }, (_, i) => `${name} ${i}`);
  assert.deepEqual((await shelf(hass)).map(({ title }) => title), [...six('Begun'), ...six('Film')]);
});

test('a home without series has its films, and one where no shelf answers has no shelf', async () => {
  const none = new Error('No such shelf');
  const films = made({ [CAST]: 'off' }, { [hub('home.television.recent')]: none, [hub('home.ondeck')]: none, [hub('home.continue')]: none });
  assert.equal((await shelf(films.hass)).length, 5);
  await assert.rejects(shelf(made({ [CAST]: 'off' }, Object.fromEntries(['home.continue', 'home.ondeck', 'home.movies.recent', 'home.television.recent'].map((name) => [hub(name), none]))).hass));
  const nobody = made({ [PLEX]: 'unavailable', [TV]: 'on', [CAST]: 'unavailable' });
  await assert.rejects(shelf(nobody.hass));
  assert.deepEqual(nobody.asked, [], 'nobody to ask');
});

test('two menus share a shelf read and the remaining menu receives the answer', async () => {
  const { hass, asked } = made({ [CAST]: 'off' });
  const first = new FilmShelf(() => {}), second = new FilmShelf(() => {});
  first.connect(hass, setup);
  const count = asked.length;
  assert.ok(count);
  second.connect(hass, { ...setup });
  assert.equal(asked.length, count);
  first.reset();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(first.items, []);
  assert.ok(second.items.length);
  second.reset();
});

test('a menu that is taken off the page and put back has its posters at once', async () => {
  const { hass, asked } = made({ [CAST]: 'off' }), menu = new FilmShelf(() => {});
  menu.connect(hass, setup);
  await new Promise(resolve => setImmediate(resolve));
  const [before, count] = [menu.items.length, asked.length];
  assert.ok(before);
  menu.reset();
  assert.deepEqual(menu.items, []);
  menu.connect(hass, setup);
  assert.equal(menu.items.length, before);
  assert.equal(menu.waiting, false);
  assert.equal(asked.length, count, 'nothing is asked for again');
  menu.reset();
});

test('every picture comes from Home Assistant itself, and never with Plex’s own key', async () => {
  const picture = async (thumbnail: unknown, id = 'plex://demo/1') => (await shelf(made({ [CAST]: 'off' }, {
    [hub('home.continue')]: { children: [] }, [hub('home.ondeck')]: { children: [] }, [hub('home.movies.recent')]: { children: [{ ...item(1, 'movie', 'One'), media_content_id: id, thumbnail }] },
    [hub('home.television.recent')]: { children: [] },
  }).hass))[0]!.thumbnail;
  for (const address of ['https://plex.test:32400/library/metadata/1/thumb/2?X-Plex-Token=test', '/api/plex_image_proxy/demo/1']) assert.equal(await picture(address), '/api/plex_image_proxy/demo/1');
  assert.deepEqual([await picture(null), await picture('https://plex.test/1', 'other://demo/1')], [null, null]);
});

test('a shelf cannot restore a different viewer’s titles, even on a shared connection', async (t) => {
  const store = new Map<string, string>(), page = globalThis as Record<string, unknown>;
  page.localStorage = { getItem: (key: string) => store.get(key), setItem: (key: string, value: string) => store.set(key, value),
    removeItem: (key: string) => store.delete(key) };
  t.after(() => { delete page.localStorage; });
  const film = item(1, 'movie', 'First viewer'), connection = {};
  const saved = new Posters();
  store.set('home-cards-shelf', JSON.stringify({ of: 'plex', at: Date.now(), items: [film], pictures: {} }));
  assert.equal(saved.recall('plex'), undefined);
  assert.equal(store.size, 0);
  await saved.take({} as never, JSON.stringify(['one', setup.module, setup.player, setup.tv, setup.tvs, setup.others, setup.script, false]), [film]);
  const shelf = new FilmShelf(() => {});
  const connect = (id?: string) => shelf.connect({ user: { id }, connection, callWS: async () => { throw Error('offline'); } } as never, setup);
  connect('one');
  assert.deepEqual(shelf.items.map(({ title }) => title), ['First viewer']);
  connect('two');
  assert.deepEqual(shelf.items, []);
  connect();
  await new Promise((done) => setImmediate(done));
  assert.deepEqual(shelf.items, []);
  assert.equal(store.size, 1);
});

test('posters are made small one after the other, kept without an address, and only new ones the next time', async (t) => {
  const store: Record<string, string> = {}, page = globalThis as Record<string, unknown>;
  page.localStorage = { getItem: (key: string) => store[key] ?? null, setItem: (key: string, value: string) => { store[key] = value; } };
  t.after(() => { delete page.localStorage; });
  const own = (n: number, thumbnail: string | null = `/api/plex_image_proxy/demo/${n}`) => ({ ...item(n, 'movie', `Film ${n}`), thumbnail }), made: string[] = [];
  const hass = { callWS: async ({ path }: Record<string, unknown>) => ({ path: `${String(path)}?authSig=test` }) } as never;
  const copy = (n: number) => `data:image/jpeg;base64,${btoa(String(n))}`;
  const posters = () => new Posters(async (url) => { if (url.includes('/3?')) throw new Error('No'); made.push(url); return copy(made.length); });
  const key = JSON.stringify(['viewer', 'plex']);
  const first = posters(), other = own(5, 'https://jelly.test/5?key=secret');
  await first.take(hass, key, [own(1), own(2), own(3), other], 1000);
  assert.deepEqual(made, [1, 2].map((n) => `/api/plex_image_proxy/demo/${n}?authSig=test`));
  assert.deepEqual([own(1), own(2), own(3), other].map((one) => first.of(one)), [copy(1), copy(2), undefined, 'https://jelly.test/5?key=secret']);
  assert.equal(first.of(own(6, copy(6))), copy(6), 'a module may have the picture itself');
  assert.equal(first.of(own(7, 'javascript:alert(1)')), undefined);
  assert.doesNotMatch(Object.values(store).join(), /secret|authSig/);
  const second = posters();
  assert.equal(second.recall('another'), undefined);
  assert.deepEqual([second.recall(key)!.items.length, second.recall(key)!.at, second.of(own(2))], [4, 1000, copy(2)]);
  await second.take(hass, key, [own(4), own(2)]);
  assert.deepEqual([made.length, second.of(own(2)), second.of(own(4)), second.of(own(1))], [3, copy(2), copy(3), undefined]);
  const tampered = { version: 2, of: key, at: 1000, items: [own(1)], pictures: { [own(1).media_content_id]: 'https://other.test/image' } };
  store['home-cards-shelf'] = JSON.stringify(tampered);
  const restored = posters();
  assert.equal(restored.recall(key)?.items.length, 1);
  assert.equal(restored.of(own(1)), undefined);
  store['home-cards-shelf'] = JSON.stringify({ ...tampered, at: 'invalid' });
  assert.equal(posters().recall(key), undefined);
  store['home-cards-shelf'] = 'not JSON';
  assert.equal(posters().recall(key), undefined);
});

test('a film starts on the TV for films, and on no other one', () => {
  const start = (players: Record<string, string>, of: FilmSetup) => plex.play!(made(players).hass, of, item(21, 'movie', 'One'));
  assert.deepEqual(start({ [OTHER]: 'idle', [CAST]: 'off' }, setup), ['media_player', 'play_media', { entity_id: CAST, media_content_id: 'plex://demo/21', media_content_type: 'movie' }]);
  assert.equal(start({ [OTHER]: 'idle', [CAST]: 'unavailable' }, setup), undefined, 'the other TV answers, and still gets nothing');
  assert.equal(start({ [OTHER]: 'idle', [CAST]: 'off' }, { player: PLEX, module: 'plex', tvs: [TV, 'media_player.office'], others: [CAST, OTHER] }), undefined, 'nobody said which one shows films');
  assert.deepEqual(start({ [CAST]: 'idle' }, { player: CAST, module: 'plex' })?.[2].entity_id, CAST, 'a home whose player for films is a Cast player');
  assert.equal(filmModule({ player: PLEX }).shelf, undefined, 'without a module there is no shelf');
});

test('the players of the TV for films come from its settings', () => {
  const home = (films: object) => readHome({ version: 2, rooms: { den: { name: 'Den' }, office: { name: 'Office' } }, films: { player: PLEX, module: 'plex', ...films }, devices: [
    { id: 'office-tv', kind: 'tv', room: 'office', entity: 'media_player.office', also: [OTHER] }, { id: 'tv', kind: 'tv', room: 'den', entity: TV, also: [CAST, PLEX] }] } as never).home!;
  assert.deepEqual(filmSetup(home({ tv: 'tv' })).others, [CAST]);
  assert.deepEqual(filmSetup(home({ room: 'den' })).others, [CAST]);
  assert.deepEqual(filmSetup(home({})).others, [OTHER, CAST]);
});

test('a film that the TV’s Cast player has is on, also while Plex’s own player is gone', () => {
  const on = (cast: object, plexSays = 'unavailable', of = setup) => {
    const { on: player, why } = readFilm({ states: { [PLEX]: { state: plexSays, attributes: {} }, [TV]: { state: 'on', attributes: { source: 'Home' } }, [CAST]: cast } } as never, of);
    return player ?? why;
  };
  const casting = (state: string, more = {}) => ({ state, attributes: { app_name: 'Plex', ...more } });
  assert.deepEqual(['playing', 'paused', 'buffering', 'idle', 'off'].map((state) => on(casting(state))), [CAST, CAST, CAST, 'offline', 'offline']);
  assert.equal(on(casting('playing', { app_name: 'Radio' })), 'offline', 'another app isn’t a film from Plex');
  assert.equal(on(casting('playing', { media_content_type: 'music' })), 'offline', 'nor is its music');
  assert.equal(on(casting('playing'), 'unavailable', { player: PLEX, tv: TV, others: [CAST] }), 'offline', 'a home without the module goes by its player, as before');
});

test('a list opens at once the next time, is asked for again when it is old, and an answer that comes too late changes nothing', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 1_000_000 });
  const memory = { from: [], items: [], at: -Infinity }, answers: ((items: string[]) => void)[] = [], fails: (() => void)[] = [];
  let told = 0;
  const ask = () => new Promise<string[]>((resolve, reject) => { answers.push(resolve); fails.push(() => reject(new Error())); });
  const list = () => new KeptList<string>(() => { told++; }, { keep: 1000, memory });
  const settled = () => new Promise((done) => { setImmediate(done); });
  const first = list();
  first.connect(['home'], ask);
  first.connect(['home'], ask);
  assert.deepEqual([first.waiting, answers.length], [true, 1]);
  answers[0]!(['one']);
  await settled();
  assert.deepEqual([first.waiting, first.items, told], [false, ['one'], 1]);
  const second = list();
  second.connect(['home'], ask);
  assert.deepEqual([second.items, second.waiting, answers.length], [['one'], false, 1], 'at once, and nobody is asked');
  t.mock.timers.tick(1001);
  second.connect(['home'], ask);
  second.connect(['home'], ask);
  assert.deepEqual([second.items, second.waiting, answers.length], [['one'], false, 2], 'the old ones stay until the new ones are there');
  second.connect(['another home'], ask);
  assert.deepEqual([second.items, second.waiting], [[], true], 'another home never sees them');
  answers[1]!(['too late']);
  await settled();
  assert.deepEqual(second.items, []);
  fails[2]!();
  await settled();
  second.connect(['another home'], ask);
  assert.deepEqual([second.waiting, answers.length], [false, 3], 'after an error nothing waits on the screen, and it isn’t asked again at once');
  t.mock.timers.tick(30_000);
  second.connect(['another home'], ask);
  assert.deepEqual([second.waiting, answers.length], [false, 4]);
});

test('a home’s own module can give another app a shelf, and one that fails starts nothing', async (t) => {
  t.mock.method(console, 'error', () => {});
  const own = { player: CAST, module: 'jelly' }, broken = { player: CAST, module: 'broken' };
  bindModules({ devices: [own, broken] }, await loadModules({
    jelly: `export default () => ({
      name: 'Jelly', app: 'Jelly', shelf: async () => [{ title: 'Tide', media_content_id: 'jelly-1', media_content_type: 'movie' }],
      play: (hass, { player }, item) => ['media_player', 'play_media', { entity_id: player, media_content_id: item.media_content_id, media_content_type: 'movie' }],
    });`,
    broken: "export default () => ({ shelf: () => { throw new Error('no'); }, play: () => 'start' });",
  }));
  const { hass } = made({ [CAST]: 'off' }), one = item(1, 'movie', 'Tide');
  assert.deepEqual((await filmModule(own).shelf!(hass, own)).map(({ title }) => title), ['Tide']);
  assert.equal(canStart(hass, own, one), true);
  assert.equal(canStart(hass, broken, one), false);
});

test('the posters are asked for before the menu opens, once an hour, and not on a page that nobody sees or that saves data', async (t) => {
  t.mock.timers.enable({ apis: ['Date'], now: 50_000_000 });
  const { hass, asked } = made({ [CAST]: 'off' }), page = globalThis as Record<string, unknown>, seen = { hidden: true }, own = Object.getOwnPropertyDescriptor(globalThis, 'navigator')!;
  const settled = () => new Promise((done) => { setImmediate(done); });
  page.document = seen;
  const saves = (saveData: boolean) => Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { connection: { saveData } } });
  t.after(() => { delete page.document; Object.defineProperty(globalThis, 'navigator', own); });
  const look = async () => { readyShelf(hass, setup); for (let i = 0; i < 6; i++) await settled(); return asked.length; };
  saves(false);
  assert.equal(await look(), 0);
  seen.hidden = false;
  saves(true);
  assert.equal(await look(), 0);
  saves(false);
  const once = await look();
  assert.ok(once > 0);
  t.mock.timers.tick(59 * 60_000);
  assert.equal(await look(), once);
  t.mock.timers.tick(2 * 60_000);
  assert.equal(await look(), 2 * once);
});

test('retiring a shelf before signing finishes prevents poster downloads', async () => {
  let downloads = 0;
  const posters = new Posters(async () => { downloads++; return 'small'; });
  const photo = { ...item(1, 'movie', 'One'), thumbnail: '/api/cover' };
  const work = posters.take({ callWS: async () => ({ path: '/api/cover?authSig=test' }) }, 'one', [photo]);
  posters.clear();
  await work;
  assert.equal(downloads, 0);
  assert.equal(posters.of({ ...photo, thumbnail: '/\\other.test/x' }), undefined);
});
