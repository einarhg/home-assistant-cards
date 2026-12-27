import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVE, BAD, FAINT, GOOD, HEAT, NAVY, onlyFor, PANEL, SKY, SKY_INK, SOFT, TEXT, TINT, TRAY, WARN } from '../../src/ui/styles.ts';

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
test('every kind of text can be read on every surface, and in the tint of what is on or warns', () => {
  for (const surface of [NAVY, TRAY, PANEL]) for (const text of [TEXT, SOFT, FAINT, SKY]) assert.ok(contrast(text, surface) >= 4.5, `${text} on ${surface}`);
  assert.ok(contrast(SKY_INK, SKY) >= 7);
  assert.match(TINT, /color-mix\(in srgb,var\(--c,#81d6ff\) 24%,#101f36\)/);
  const mixed = (colour: string) => `#${[1, 3, 5].map((at) => {
    const part = (hex: string) => parseInt(hex.slice(at, at + 2), 16);
    return Math.round(part(colour) * 0.24 + part('#101f36') * 0.76).toString(16).padStart(2, '0');
  }).join('')}`;
  for (const colour of [ACTIVE, WARN, HEAT, BAD, GOOD]) assert.ok(contrast(colour, mixed(colour)) >= 4.5, colour);
});
