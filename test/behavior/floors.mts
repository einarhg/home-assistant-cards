// The buttons for the floors of a home, on the Home Map: under the plan or beside it.

import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import type { Behavior } from './common.mts';

/** Screens, with where the townhouse has its buttons there: with a symbol on each, and with whole names. */
const SCREENS = [
  [1400, 900, 'beside', 'beside'], // a computer
  [1657, 950, 'beside', 'beside'], // a television
  [1024, 768, 'beside', 'under'], // a tablet, where the side panel leaves the plan a narrow place
  [1200, 1600, 'under', 'under'], // one held upright
  [884, 752, 'under', 'under'], // an unfolded phone, with the panel beside the plan
  [690, 829, 'beside', 'under'], // and with the panel below it
  [690, 741, 'beside', 'beside'], // the same below Home Assistant’s top bar
  [844, 390, 'under', 'under'], // a phone on its side
  [390, 844, 'under', 'under'],
] as const;

/** Where the plan and its buttons are, and how large the plan is with the buttons as they are and the other way round. */
const measure = (page: Page) => page.evaluate(() => {
  const { card, root } = window.testCard();
  const [stage, plan, floors] = ['#stage', '#plan', '.floors'].map((one) => root.querySelector<HTMLElement>(one)!) as [HTMLElement, HTMLElement, HTMLElement];
  const boxOf = (el: HTMLElement) => {
    const { left, right, top, bottom } = el.getBoundingClientRect();
    return { left, right, top, bottom };
  };
  const boxes = { plan: boxOf(plan), floors: boxOf(floors), buttons: Array.from(floors.children, (one) => boxOf(one as HTMLElement)) };
  const beside = floors.classList.contains('column');
  const [w, h] = card.style.getPropertyValue('--plan').split('/').map(Number) as [number, number];
  const scale = () => Math.min(stage.clientWidth / w, stage.clientHeight / h);
  const now = scale();
  // The other way round, by hand
  const [column, tools] = ['--column', '--tools'].map((name) => card.style.getPropertyValue(name)) as [string, string];
  const edge = card.matches('.isport,.stacked') ? stage.parentElement!.offsetLeft : 0;
  const lay = (column: string, tools: string) => { card.style.setProperty('--column', column); card.style.setProperty('--tools', tools); };
  const widest = () => Math.max(...Array.from(floors.children, (one) => (one as HTMLElement).offsetWidth));
  const width = widest();
  floors.classList.toggle('column');
  const [row, tall] = beside ? [widest(), width] : [width, widest()];
  lay(beside ? '0px' : `${floors.offsetWidth + 4 + edge}px`, beside ? `${floors.offsetHeight + 4}px` : '0px');
  const other = scale();
  floors.classList.toggle('column');
  lay(column, tools);
  const page = root.getElementById('root')!;
  return { ...boxes, beside, now, other, narrower: row - tall, back: scale(), drawn: plan.offsetWidth / w, sideways: page.scrollWidth - page.clientWidth };
});

/** On a screen of this size the buttons are where they should be, on every floor. `names`: they have whole names. */
async function checkAt(page: Page, width: number, height: number, place: string, names: boolean) {
  const at = `${width} × ${height}, ${names ? 'names' : 'symbols'}`;
  await page.setViewportSize({ width, height });
  for (const floor of ['upper', 'ground']) {
    await page.locator(`[data-floor=${floor}]`).click({ timeout: 3000 });
    // The page is laid out for this size: the plan fills its place
    await page.waitForFunction((width) => {
      const { card, root } = window.testCard();
      const [stage, plan] = [root.getElementById('stage')!, root.getElementById('plan')!];
      const near = (a: number, b: number) => Math.abs(a - b) < 1;
      return card.clientWidth === width && (near(plan.offsetWidth, stage.clientWidth) || near(plan.offsetHeight, stage.clientHeight));
    }, width, { timeout: 3000 });
    const { plan, floors, buttons: [lowest, next], beside, now, other, narrower, back, drawn, sideways } = await measure(page);
    assert.equal(beside ? 'beside' : 'under', place, `${at}, ${floor}`);
    assert.ok(Math.abs(drawn - now) < 0.01 && back === now, `${at}, ${floor}: drawn at ${drawn}, with room for ${now}`);
    // The largest floor decides for all of them
    if (floor === 'ground') assert.ok(now >= other, `${at}: ${now}, and ${other} the other way round`);
    if (names) assert.ok(narrower >= 8, `${at}: the buttons are ${narrower} pixels narrower in a column`);
    assert.ok(floors.left >= 0 && sideways === 0, `${at}: from ${floors.left}, and the page scrolls ${sideways} sideways`);
    if (beside) {
      assert.ok(floors.right <= plan.left, `${at}: the buttons end at ${floors.right}, the plan starts at ${plan.left}`);
      assert.ok(next!.bottom <= lowest!.top && next!.left === lowest!.left && next!.right === lowest!.right, `${at}: the upper floor is above the lower one`);
    } else {
      assert.ok(floors.top >= plan.bottom, `${at}: the plan ends at ${plan.bottom}, the buttons start at ${floors.top}`);
      assert.ok(lowest!.right <= next!.left && lowest!.top === next!.top, `${at}: side by side`);
    }
  }
}

export const mapFloors: Behavior[] = [{
  name: 'the buttons for the floors are under the plan or beside it, whichever makes it larger, the same on every floor', scenario: 'townhouse',
  async check(page) {
    const button = page.getByRole('button', { name: 'Upstairs', exact: true });
    assert.equal(await button.textContent(), '2', 'a symbol, with the name for a screen reader');
    for (const names of [false, true]) {
      if (names) await page.evaluate(() => window.changeHome({ 'plan.floors.0.short': null, 'plan.floors.1.short': null }));
      assert.equal(await button.textContent(), names ? 'Upstairs' : '2');
      for (const [width, height, symbols, whole] of SCREENS) await checkAt(page, width, height, names ? whole : symbols, names);
    }
  },
}];
