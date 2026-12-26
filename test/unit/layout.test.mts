import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { floorsPlace, isTurned, layoutFor } from '../../src/cards/floorplan-panel/layout.ts';

const layout = (width: number, height: number, text?: number) => {
  (globalThis as { window?: unknown }).window = { innerWidth: width, innerHeight: height };
  const all = layoutFor(width, text);
  return Object.entries(all).filter(([, on]) => on).map(([name]) => name).join(' ');
};
type Layout = ReturnType<typeof layoutFor>;
const BESIDE: Layout = { medium: false, compact: false, stacked: false, isport: false, narrow: false };
const plan = (w: number, h: number) => ({ view: { x: 0, y: 0, w, h } });
const space = (width: number, height: number, column = 0) => ({ width, height, row: column && 50, column });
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
  const [wide, tall] = [plan(1280, 960), plan(960, 1280)];
  const layouts = [{ ...BESIDE, isport: true }, { ...BESIDE, stacked: true }, BESIDE];
  assert.deepEqual(layouts.map((l) => isTurned(l, wide.view, [wide], space(1400, 1000))), [true, false, false]);
  assert.deepEqual(layouts.map((l) => isTurned(l, tall.view, [tall], space(900, 1000))), [false, true, false]);
});

test('beside the panel a tall plan lies where that makes it much larger, and all floors lie the same way', () => {
  const turned = (floor: ReturnType<typeof plan>, [width, height]: readonly [number, number], others: ReturnType<typeof plan>[] = []) =>
    isTurned(BESIDE, floor.view, [floor, ...others], space(width, height, others.length && 110));
  const screen = [1850, 1030] as const;
  assert.equal(turned(plan(960, 1280), screen), true, 'a third larger on a wide screen');
  assert.equal(turned(plan(1200, 1280), screen), false, 'a nearly square one gains too little');
  assert.equal(turned(plan(960, 1280), [1100, 1030]), false, 'as large either way');
  assert.equal(turned(plan(1280, 960), [1000, 1030]), false, 'a wide one never stands there');
  assert.equal(turned(plan(680, 850), screen, [plan(940, 1000)]), false, 'a small upper floor goes by the one below it');
  assert.equal(turned(plan(600, 500), screen, [plan(960, 1280)]), true);
});

test('the floors’ buttons are under the plan or beside it, whichever leaves it larger', () => {
  const floors = [plan(1000, 1000), plan(600, 500)];
  assert.equal(floorsPlace(BESIDE, floors, space(1200, 900, 110)), 'beside', 'the height is short: 900 instead of 850 pixels');
  assert.equal(floorsPlace(BESIDE, floors, space(800, 900, 110)), 'under', 'the width is short: 800 instead of 690');
  assert.equal(floorsPlace(BESIDE, floors, space(950, 900, 110)), 'under', 'beside it 840, under it 850');
  assert.equal(floorsPlace(BESIDE, floors, space(950, 900, 90)), 'beside', 'shorter names: 860');
  assert.equal(floorsPlace(BESIDE, [...floors].reverse(), space(1200, 900, 110)), 'beside', 'the largest floor decides, whichever is first');
  assert.equal(floorsPlace(BESIDE, [plan(1000, 1000)], space(1200, 900)), 'under', 'no buttons, nothing to move');
  const phone = { ...BESIDE, compact: true, isport: true, narrow: true };
  assert.equal(floorsPlace(phone, floors, space(390, 700, 125)), 'under', 'on an upright phone every pixel of the width counts');
  assert.equal(floorsPlace(phone, [plan(1000, 2400)], space(390, 700, 125)), 'beside', 'unless the plan is long: 253 wide instead of 232');
  const low = { ...BESIDE, compact: true };
  assert.equal(floorsPlace(low, floors, space(840, 320, 110)), 'under', 'on a low screen the page scrolls, and the plan is as large either way');
  assert.equal(floorsPlace(low, floors, space(840, 500, 110)), 'beside');
});

test('the floors’ buttons are on the panel only where the plan would be much smaller with them under it or beside it', () => {
  const cramped = { ...BESIDE, medium: true, stacked: true, narrow: true };
  const place = (layout: Layout, height: number, column: number, [w, h]: readonly [number, number]) =>
    floorsPlace(layout, [plan(w, h)], space(572, height, column));
  assert.equal(place(cramped, 456, 170, [1400, 1060]), 'under', 'an unfolded phone with larger text: 372 instead of 406 pixels');
  assert.equal(place(cramped, 360, 130, [1400, 1060]), 'beside', 'a shorter one: 326 instead of 276');
  assert.equal(place(cramped, 360, 210, [1400, 1060]), 'panel', 'with long names: 310 instead of 276');
  assert.equal(place(cramped, 360, 210, [1400, 600]), 'under', 'a low plan has room for both');
  assert.notEqual(place({ ...cramped, narrow: false }, 360, 210, [1400, 1060]), 'panel');
  assert.notEqual(place({ ...BESIDE, isport: true, narrow: true }, 360, 210, [1400, 1060]), 'panel', 'an upright phone');
});
