import test from 'node:test';
import assert from 'node:assert/strict';
import { changes, elementsOf } from '../changes.ts';

const card = (...parts: string[]) => elementsOf(`<style>b{color:red}</style><div class="card">\n  ${parts.join('\n  ')}\n</div>`);
const [lamp, lit, clock] = ['<button>Lamp</button>', '<button class="on">Lamp</button>', '<i>12:00</i>'];

test('a tap is recorded by what it changes, whatever else is on the card', () => {
  const change = 'html -1 +1\n    - <button>Lamp</button>\n    + <button class="on">Lamp</button>';
  assert.equal(changes(card(lamp, clock), card(lit, clock)), change);
  assert.equal(changes(card('<p>New</p>', lamp, clock, clock), card('<p>New</p>', lit, clock, clock)), change);
  assert.equal(changes(card(lamp), card(lamp)), '');
});

test('what moves, a picture and a change beyond the ones written out are noticed too', () => {
  assert.match(changes(card(lamp, clock, '<hr>'), card(clock, lamp, '<hr>')), /^html -1 \+1\n/);
  const picture = (data: string) => card(`<img src="data:image/png;base64,${data}">`);
  assert.match(changes(picture('AAAA'), picture('AAAB')), /^html -1 \+1\n    - <img src="data:image\/png [0-9a-f]{8}">/);
  const list = (last: string) => card(...Array.from({ length: 9 }, (_, i) => `<li>${i}</li>`), `<li>${last}</li>`);
  assert.notEqual(changes(card(), list('a')), changes(card(), list('b')));
  const long = (last: string) => card(`<p title="${'x'.repeat(300)}${last}"></p>`);
  assert.notEqual(changes(card(), long('a')), changes(card(), long('b')));
});
