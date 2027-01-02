// The lists that the home's own modules give: checked before anybody keeps or draws them.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { TestContext } from 'node:test';
import { filmModule } from '../../src/devices/player/film.ts';
import { libraryOf } from '../../src/devices/player/index.ts';
import type { ShelfItem } from '../../src/devices/player/types.ts';
import { FilmShelf } from '../../src/features/films/shelf.ts';
import { RecentMusic } from '../../src/features/music/rest.ts';
import { bindModules, loadModules } from '../../src/home/modules.ts';

const CAST = 'media_player.cast';
const tide = { title: 'Tide', media_content_id: '1', media_content_type: 'movie' };
const given = globalThis as { given?: () => unknown };

async function modules(t: TestContext) {
  const errors: string[] = [], lost: unknown[] = [];
  t.mock.method(console, 'error', (text: string) => { errors.push(text); });
  const hear = (reason: unknown) => { lost.push(reason); };
  process.on('unhandledRejection', hear);
  t.after(() => { process.off('unhandledRejection', hear); delete given.given; });
  const films = { player: CAST, module: 'films' }, player = { module: 'music' };
  bindModules({ devices: [films, player] }, await loadModules({
    films: 'export default () => ({ shelf: () => globalThis.given() })',
    music: `export default () => ({ folders: [{ id: 'a', type: 'a', name: 'A', icon: 'mdi:music' }], speakers: () => [], open: () => globalThis.given(),
      recent: () => globalThis.given(), search: () => globalThis.given(), play: () => ['media_player', 'play_media', {}], move: () => ['media_player', 'join', {}] })`,
  }));
  return { films, player, errors, lost, settled: async () => { for (let i = 0; i < 4; i++) await new Promise((done) => { setImmediate(done); }); } };
}
const hass = () => ({ states: { [CAST]: { state: 'idle', attributes: {} } }, connection: {}, user: { id: 'one' }, callWS: async () => ({}) });

test('a film module that gives no list is put aside once, and two menus draw on without it', async (t) => {
  const { films, errors, lost, settled } = await modules(t), ha = hass();
  let asked = 0;
  given.given = async () => { asked++; return { items: [tide] }; };
  const menus = [new FilmShelf(() => {}), new FilmShelf(() => {})];
  for (const menu of menus) menu.connect(ha as never, films);
  await settled();
  assert.deepEqual([asked, lost, menus.map(({ items }) => items)], [1, [], [[], []]]);
  assert.deepEqual(errors, ['Device module "films" isn\'t used: shelf() gives no list']);
  assert.equal(filmModule(films).shelf, undefined);
  for (const menu of menus) menu.reset();
});

test('of a list only what can be used is kept, and a request that fails puts nothing aside', async (t) => {
  const { films, errors, settled } = await modules(t), shelf = () => filmModule(films).shelf!(hass() as never, films);
  given.given = async () => [tide, null, { title: 'No ID' }, { ...tide, season: 'two' }, { ...tide, thumbnail: 7 }, { ...tide, series: 'Waves', season: 1, episode: 2, begun: true }];
  assert.deepEqual((await shelf()).map(({ series }: ShelfItem) => series), [undefined, 'Waves']);
  given.given = async () => { throw new Error('away'); };
  await assert.rejects(shelf(), /away/);
  given.given = async () => [];
  assert.deepEqual(await shelf(), []);
  given.given = () => [tide]; // at once is fine too
  assert.equal((await shelf()).length, 1);
  await settled();
  assert.deepEqual(errors, []);
  given.given = async () => [{ name: 'Tide' }];
  await assert.rejects(shelf(), /without a usable item/);
  assert.equal(errors.length, 1);
});

test('a player module that gives no list leaves what was there, for every list that it has', async (t) => {
  for (const name of ['recent', 'open', 'search'] as const) {
    const { player, errors, lost, settled } = await modules(t), library = libraryOf(player)!;
    const ask = () => (name === 'open' ? library.open(undefined, CAST, { id: 'a', type: 'a' }) : name === 'search' ? library.search(undefined, CAST, 'tide') : library.recent(undefined, CAST));
    given.given = async () => [tide];
    assert.equal((await ask()).length, 1);
    const recent = new RecentMusic(() => {}), ha = hass();
    recent.connect(ha as never, library, CAST);
    await settled();
    given.given = async () => ({ items: [] });
    await assert.rejects(ask(), /gives no list/);
    recent.forget();
    recent.connect(ha as never, library, CAST);
    await settled();
    assert.deepEqual([recent.items.length, errors.length, lost], [1, 1, []]);
    assert.equal(libraryOf(player), undefined);
    t.mock.restoreAll();
  }
});
