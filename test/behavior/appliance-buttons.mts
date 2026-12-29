// The buttons of an appliance, the same on every card: in each state only the ones that are right then, and a tap that comes too late sends nothing.
import assert from 'node:assert/strict';
import type { Page } from 'playwright';
import { W } from '../states.mts';
import { setState } from './common.mts';
import type { Behavior } from './common.mts';

const STATE = `sensor.${W}operation_state`;
const PRESSES = ['power', 'start', 'pause', 'stop'] as const;
const NOW = {
  ready: 'power start stop', run: 'pause stop', pause: 'start stop', delayedstart: 'pause stop', actionrequired: 'start pause stop', error: 'power stop',
  finished: 'power start stop', unavailable: '',
};

/** `selector`: how a card marks the button for one of them. `scenario`: a washer that is ready. */
export const applianceButtons = (scenario: string, selector: (press: string) => string): Behavior[] => {
  const button = (page: Page, press: string) => page.locator(selector(press));
  return [{
    name: 'a washer offers only what is right for what it does', scenario,
    async check(page) {
      for (const [state, expected] of Object.entries(NOW)) {
        await setState(page, STATE, state);
        const shown: string[] = [];
        for (const press of PRESSES) if (await button(page, press).count()) shown.push(press);
        assert.equal(shown.join(' '), expected, state);
      }
    },
  }, {
    name: 'a tap on a button that was drawn before the washer went away sends nothing', scenario,
    async check(page) {
      for (const goes of [false, true]) for (const press of ['start', 'power']) {
        await setState(page, STATE, 'ready');
        const sent = await page.evaluate(async ({ id, selector, goes }) => {
          const { card, root } = window.testCard(), late = window.testElement(root, selector, HTMLElement);
          const { hass } = card;
          if (goes) card.hass = { ...hass, states: { ...hass.states, [id]: { state: 'unavailable', attributes: {} } } };
          late.click();
          await new Promise((done) => { setTimeout(done, 60); });
          return window.calls.splice(0).length;
        }, { id: STATE, selector: selector(press), goes });
        assert.equal(sent, goes ? 0 : 1, `${press}${goes ? ', and it is away' : ''}`);
      }
    },
  }, {
    name: 'a washer that waits for somebody starts with the second tap, and one with an error is switched off with the second', scenario,
    async check(page) {
      const calls = () => page.evaluate(() => window.calls.splice(0));
      for (const [state, press, sent] of [['actionrequired', 'start', `button.press {"entity_id":"button.${W}start"}`],
        ['error', 'power', `switch.turn_off {"entity_id":"switch.${W}power"}`]] as const) {
        await setState(page, STATE, state);
        await button(page, press).click();
        assert.deepEqual(await calls(), [], state);
        assert.match(await button(page, press).getAttribute('aria-label') ?? '', /^Tap again/);
        await button(page, press).click();
        assert.deepEqual(await calls(), [sent]);
      }
    },
  }];
};
