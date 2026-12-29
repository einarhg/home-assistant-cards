// Goes through the scenarios of the fixtures, several at a time, for the tests that look at how all of them are drawn.
import { chromium } from 'playwright';
import type { Page } from 'playwright';
import { readdirSync } from 'node:fs';
import type { Fixture, Scenario } from './fixture-types.mts';
import { load, openPage, readCards } from './page.mts';

export interface Job { card: string; fixture: Fixture; sc: Scenario }

/**
 * `look` gets each scenario on a page that was just loaded, and tells `problem` what is wrong. `named`: only these cards, or every card when
 * there are none. Says how many scenarios there were, and each problem once.
 */
export async function everyScenario(named: readonly string[], pages: number, look: (page: Page, job: Job, problem: (text: string) => void) => Promise<void>) {
  const cards = readdirSync('test/fixtures').filter((file) => file.endsWith('.mts')).map((file) => file.replace('.mts', '')).filter((card) => !named.length || named.includes(card));
  const jobs: Job[] = [];
  for (const card of cards) {
    const { default: fixture } = await import(`./fixtures/${card}.mts`) as { default: Fixture };
    jobs.push(...fixture.scenarios.map((sc) => ({ card, fixture, sc })));
  }
  const scenarios = jobs.length;
  const problems = new Set<string>();
  const built = readCards();
  const browser = await chromium.launch();
  await Promise.all(Array.from({ length: pages }, async () => {
    let where = '';
    const problem = (text: string) => void problems.add(`${where}: ${text}`);
    const page = await openPage(browser, built, { timezone: 'Atlantic/Reykjavik' }, problem);
    for (let job = jobs.shift(); job; job = jobs.shift()) {
      where = `${job.card} / ${job.sc.name}`;
      try {
        await load(page); // without the home of the scenario before
        await look(page, job, problem);
      } catch (error) {
        problem(error instanceof Error ? error.message.split('\n')[0]! : String(error));
      }
    }
    await page.close();
  }));
  await browser.close();
  return { scenarios, problems: [...problems].sort() };
}
