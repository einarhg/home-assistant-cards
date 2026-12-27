import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CONTROL, FAINT, NAVY, onlyFor, PANEL, PICKED, RAISED, SKY, SKY_INK, SOFT, TEXT, toneCss, TRAY } from '../../src/ui/styles.ts';

test('rules for one state of a card each get its selector, however many lines they take', () => {
  assert.equal(onlyFor(':host([wide])', `
    {height:100%}
    .a{color:red;
      gap:2px}
    .b:is(.c,.d){margin:0}`), ':host([wide]){height:100%}\n:host([wide]) .a{color:red;\n      gap:2px}\n:host([wide]) .b:is(.c,.d){margin:0}');
});

/** WCAG's relative luminance of `#1b2c43`, and the contrast of two colours. */
function light(hex: string) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}
function contrast(a: string, b: string) {
  const [more, less] = [light(a), light(b)].sort((x, y) => y - x);
  return (more! + 0.05) / (less! + 0.05);
}
/** What `#d6e8ff22` makes of the colour below it. */
const film = (over: string, below: string) => `#${[1, 3, 5].map((at) => {
  const part = (hex: string, from = at) => parseInt(hex.slice(from, from + 2), 16);
  return Math.round(part(below) + (part(over) - part(below)) * part(over, 7) / 255).toString(16).padStart(2, '0');
}).join('')}`;

test('each surface is lighter than the one below it, and every kind of text can be read on all of them', () => {
  const surfaces = [NAVY, TRAY, PANEL, film(RAISED, PANEL), film(CONTROL, PANEL)];
  assert.deepEqual([...surfaces].sort((a, b) => light(a) - light(b)), surfaces);
  for (const surface of surfaces) for (const text of [TEXT, SOFT, FAINT, SKY]) assert.ok(contrast(text, surface) >= 4.5, `${text} on ${surface}`);
  assert.ok(contrast(SKY_INK, SKY) >= 7);
});

test('what is picked, and what warns, can be read and has an edge', () => {
  const [, ground, ink, edge] = /^background:(#\w{6});color:(#\w{6});box-shadow:inset 0 0 0 1px (#\w+)$/.exec(PICKED) ?? [];
  assert.ok(ground && ink && edge);
  assert.ok(contrast(ink, ground) >= 4.5);
  const tones = [...toneCss('.a').matchAll(/background:(#\w{6});border-color:#\w{8};color:(#\w{6})/g)];
  assert.equal(tones.length, 3, 'warnings, danger and what is fine');
  for (const [, ground, ink] of tones) assert.ok(contrast(ink!, ground!) >= 7, `${ink} on ${ground}`);
});
