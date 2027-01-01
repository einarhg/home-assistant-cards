// What the page prepares for an LLM about mistakes has nothing in it that somebody wrote.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeRequest } from '../../src/features/setup/page/llm.ts';
import { plainPath } from '../../src/features/setup/plain-path.ts';
import { report, reportLines } from '../../src/features/setup/report.ts';
import { readHome } from '../../src/home/home.ts';

const SECRET = 'marker-of-mine';

test('a place is said by its fields and by numbers, also when a name has dots or is the mistake', () => {
  const settings = { version: 2, home: { clock: 1 }, rooms: { hall: {}, [`${SECRET}.a b`]: { light: 1, [SECRET]: 1 } }, devices: [{ kind: 'other', controls: { [SECRET]: 1 } }] };
  for (const [path, plain] of [
    ['home.clock', 'home.clock'], ['rooms.hall.light', 'rooms[0].light'], [`rooms.${SECRET}.a b.light`, 'rooms[1].light'], [`rooms.${SECRET}.a b.${SECRET}`, 'rooms[1][1]'],
    [`the name of rooms.${SECRET}.a b`, 'rooms[1]'], [`devices[0].controls.${SECRET}`, 'devices[0].controls[0]'], ['devices[0].kind', 'devices[0].kind'], [SECRET, ''], ['', ''],
  ] as const) assert.equal(plainPath(path, settings), plain, path);
});

test('a request names the kind of mistake and its place, and never what stands there', () => {
  const settings = { version: 2, home: { clock: SECRET, [SECRET]: 1 }, rooms: { [`${SECRET} X`]: { name: 7, light: SECRET } }, devices: [{ id: 'a', kind: SECRET }],
    modules: { mine: SECRET } };
  const { problems } = readHome(settings);
  assert.ok(problems.some(({ message }) => message.includes(SECRET)), 'the page itself does say it');
  const text = changeRequest(settings, problems, []);
  assert.ok(!text.includes(SECRET), text);
  assert.match(text, /home\.clock \[wrong_value\]/);
});

test('nor do the lines about a home that can be read', () => {
  const settings = { version: 2, rooms: { [SECRET]: { name: SECRET, light: 'light.gone' } }, devices: [{ id: 'a', kind: 'other', name: SECRET, entity: 'sensor.gone', module: SECRET }] };
  const { home, problems } = readHome(settings);
  assert.deepEqual(problems, []);
  const parts = reportLines(report({ states: {} } as never, settings, home!)).filter(({ matter }) => matter === 'repair');
  const text = changeRequest(settings, [], parts.map(({ title, told }) => ({ title, lines: told! })));
  assert.ok(!text.includes(SECRET), text);
  assert.match(text, /light\.gone \(rooms\[0\]\.light\)/);
});
