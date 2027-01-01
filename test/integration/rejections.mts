// Rejections that nobody handled in a page of Home Assistant. Its own frontend leaves a few behind: those are printed and don't fail the check.
import { readFileSync } from 'node:fs';
import type { Page } from 'playwright';

interface Known { code: string | number; starts: string }
/** A dashboard that is opened while another still appears. The cards start no view transitions, which is checked below. */
const ANY: readonly Known[] = [{ code: 20, starts: 'Transition was skipped' }];
/**
 * After a lost connection this version gives back subscriptions that the server has forgotten. The cards handle that for theirs (`stopSubscription`),
 * and a newer version, where the frontend does too, must stay without any.
 */
const OF: Readonly<Record<string, readonly Known[]>> = { '2026.3.0': [{ code: 'not_found', starts: 'Subscription not found' }] };

export async function watchRejections(page: Page, version = '', say: (text: string) => void = () => {}) {
  if (readFileSync('dist/home-cards.js', 'utf8').includes('startViewTransition')) throw new Error('The cards start view transitions: tell theirs apart');
  page.on('console', (message) => {
    if (message.text().startsWith('Rejection')) say(message.text());
  });
  await page.addInitScript((known) => {
    window.addEventListener('unhandledrejection', (event) => {
      const { code, message, stack } = Object(event.reason) as { code?: unknown; message?: unknown; stack?: unknown };
      const own = known.some((one) => one.code === code && String(message).startsWith(one.starts));
      console.info(`Rejection${own ? ' of Home Assistant itself' : ''} ${JSON.stringify({ code, message, stack })}`);
      if (own) event.preventDefault(); // then the page reports no error
    });
  }, [...ANY, ...(OF[version] ?? [])]);
}
