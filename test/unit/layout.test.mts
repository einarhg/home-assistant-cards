import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { isTurned, layoutFor } from '../../src/cards/floorplan-panel/layout.ts';

const layout = (width: number, height: number, text?: number) => {
  (globalThis as { window?: unknown }).window = { innerWidth: width, innerHeight: height };
  const all = layoutFor(width, text);
  return Object.entries(all).filter(([, on]) => on).map(([name]) => name).join(' ');
};
afterEach(() => { delete (globalThis as { window?: unknown }).window; });

test('phones, unfolded phones and tablets get their layouts', () => {
  assert.equal(layout(390, 844), 'compact isport narrow');
  assert.equal(layout(690, 829), 'medium stacked');
  assert.equal(layout(884, 752), 'medium');
  assert.equal(layout(1280, 800), '');
});

test('an unfolded phone stays one when everything on it is made larger, with its tabs at the bottom edge', () => {
  assert.equal(layout(598, 719), 'medium stacked narrow');
  assert.equal(layout(480, 620), 'compact isport narrow', 'a small upright screen is a phone');
});

test('larger text gets the layout of a narrower screen', () => {
  assert.equal(layout(690, 829, 1.5), 'medium stacked narrow');
  assert.equal(layout(884, 752, 1.5), 'medium stacked narrow');
  assert.equal(layout(1280, 800, 1.5), 'medium');
});

test('the plan stands on an upright screen and lies on a nearly square one, however it is drawn', () => {
  const [wide, tall] = [{ x: 0, y: 0, w: 1280, h: 960 }, { x: 0, y: 0, w: 960, h: 1280 }];
  const [upright, square, beside] = [{ isport: true, stacked: false }, { isport: false, stacked: true }, { isport: false, stacked: false }];
  assert.deepEqual([upright, square, beside].map((l) => isTurned(l, wide)), [true, false, false]);
  assert.deepEqual([upright, square, beside].map((l) => isTurned(l, tall)), [false, true, false]);
});
