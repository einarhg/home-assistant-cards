import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { floorsOnPanel, isTurned, layoutFor } from '../../src/cards/floorplan-panel/layout.ts';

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
  assert.deepEqual([upright, square, beside].map((l) => isTurned(l, wide, [{ view: wide }], 1400, 1000)), [true, false, false]);
  assert.deepEqual([upright, square, beside].map((l) => isTurned(l, tall, [{ view: tall }], 900, 1000)), [false, true, false]);
});

test('beside the panel a tall plan lies where that makes it much larger, and all floors lie the same way', () => {
  const plan = (w: number, h: number) => ({ x: 0, y: 0, w, h });
  const turned = (view: ReturnType<typeof plan>, [width, height]: readonly [number, number], others: ReturnType<typeof plan>[] = []) =>
    isTurned({ isport: false, stacked: false }, view, [view, ...others].map((one) => ({ view: one })), width, height);
  const screen = [1850, 1030] as const;
  assert.equal(turned(plan(960, 1280), screen), true, 'a third larger on a wide screen');
  assert.equal(turned(plan(1200, 1280), screen), false, 'a nearly square one gains too little');
  assert.equal(turned(plan(960, 1280), [1100, 1030]), false, 'as large either way');
  assert.equal(turned(plan(1280, 960), [1000, 1030]), false, 'a wide one never stands there');
  assert.equal(turned(plan(680, 850), screen, [plan(940, 1000)]), false, 'a small upper floor goes by the one below it');
  assert.equal(turned(plan(600, 500), screen, [plan(960, 1280)]), true);
});

test('the floors’ buttons leave their place under the plan only where that makes it much larger', () => {
  const cramped = { stacked: true, narrow: true };
  assert.equal(floorsOnPanel(cramped, 572, 456, [1400, 1060]), false, 'an unfolded phone with larger text: 372 instead of 406 pixels');
  assert.equal(floorsOnPanel(cramped, 572, 360, [1400, 1060]), true, 'a shorter one: 276 instead of 310');
  assert.equal(floorsOnPanel(cramped, 572, 360, [1400, 600]), false, 'a low plan has room for both');
  assert.equal(floorsOnPanel({ stacked: true, narrow: false }, 572, 360, [1400, 1060]), false);
  assert.equal(floorsOnPanel({ stacked: false, narrow: true }, 572, 360, [1400, 1060]), false, 'an upright phone');
});
