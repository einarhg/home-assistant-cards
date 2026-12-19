// Assertions against built cards in the local harness. No HA credentials or live services.
import assert from 'node:assert/strict';

function singleTap(selector, label, expected) {
  return {
    name: `one tap on ${label} sends exactly one command`,
    scenario: 'morning-busy',
    async check(page) {
      const button = page.locator(selector);
      assert.equal(await button.count(), 1);
      assert.ok((await button.textContent()).includes(label));
      await button.click({ timeout: 3000 });
      assert.deepEqual(await page.evaluate(() => window.calls), [expected]);
    },
  };
}

export const behaviors = {
  'overview-panel': [
    {
      name: 'press feedback is immediate, does not stack, and never sends a command on pointerdown',
      scenario: 'morning-busy',
      async check(page) {
        const result = await page.evaluate(() => {
          const root = document.body.firstElementChild.shadowRoot;
          const button = root.querySelector('.lockb');
          const press = (el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, isPrimary: true }));
          const effects = (el) => el.getAnimations().filter((a) => a.effect.getKeyframes().some((k) => k.boxShadow));
          const before = getComputedStyle(button).boxShadow;
          press(button);
          press(button);
          const after = getComputedStyle(button).boxShadow;
          const animations = effects(button);
          animations.forEach((a) => a.finish());
          return [before !== after, animations.length, before === getComputedStyle(button).boxShadow, window.calls];
        });
        assert.deepEqual(result, [true, 1, true, []]);
      },
    },
    {
      name: 'a reconfigured Overview updates the lock target without duplicating listeners',
      scenario: 'morning-busy',
      async check(page) {
        await page.evaluate(() => {
          const card = document.body.firstElementChild;
          const id = 'lock.replacement';
          const h = card.hass;
          card.hass = { ...h, states: { ...h.states, [id]: h.states[card.config.lock] } };
          card.setConfig({ lock: id });
          card.remove();
          document.body.appendChild(card);
        });
        await page.locator('.lockb[data-a="unlock"]').click({ timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => window.calls), ['lock.unlock {"entity_id":"lock.replacement"}']);
      },
    },
    {
      name: 'the weather panel and chart drop stale balcony data and recover on a new report',
      scenario: 'morning-busy',
      async check(page) {
        const [old, fresh] = await page.evaluate(() => {
          const card = document.body.firstElementChild;
          const id = card.config.outside_temp;
          const weather = card.config.weather;
          const h = card.hass;
          const report = (age) => {
            const states = {
              ...h.states,
              [id]: { ...h.states[id], state: '-2', last_reported: new Date(Date.now() - age).toISOString() },
              [weather]: { ...h.states[weather], attributes: { ...h.states[weather].attributes, temperature: 4 } },
            };
            card.hass = { ...h, states };
            return {
              panel: card.shadowRoot.querySelector('#s-weather .wnow').innerText,
              legend: card.shadowRoot.querySelector(`#s-history [data-e="${id}"] b`).textContent,
            };
          };
          return [report(7 * 3600000), report(0)];
        });
        assert.match(old.panel, /4(?:\.0)?°[\s\S]*forecast/i);
        assert.equal(old.legend, '–');
        assert.match(fresh.panel, /-2(?:\.0)?°/);
        assert.doesNotMatch(fresh.panel, /forecast/i);
        assert.match(fresh.legend, /-2(?:\.0)?°/);
      },
    },
    singleTap('.lockb[data-a="unlock"]', 'Tap to unlock', 'lock.unlock {"entity_id":"lock.demo_front"}'),
    singleTap('[data-e="script.demo_open_downstairs_door"]', 'Open downstairs door', 'script.turn_on {"entity_id":"script.demo_open_downstairs_door"}'),
    singleTap('[data-e="script.demo_lights_out"]', 'All off', 'script.turn_on {"entity_id":"script.demo_lights_out"}'),
    {
      name: 'a pending or rejected script produces no success toast',
      scenario: 'morning-busy',
      async check(page) {
        const result = await page.evaluate(async () => {
          const card = document.body.firstElementChild;
          const root = card.shadowRoot;
          const visible = () => !!root.querySelector('.toast.on');
          let reject;
          card.hass.callService = () => new Promise((_, fail) => { reject = fail; });
          root.querySelector('[data-e="script.demo_lights_out"]').click();
          await Promise.resolve();
          const pending = visible();
          reject(new Error('simulated service failure'));
          await new Promise(requestAnimationFrame);
          return [pending, visible()];
        });
        assert.deepEqual(result, [false, false]);
      },
    },
    {
      name: 'missing, unknown and jammed devices never show an all-clear',
      scenario: 'offline',
      async check(page) {
        for (const state of [null, 'unknown', 'unavailable', 'jammed']) {
          const [security, health] = await page.evaluate((state) => {
            const card = document.body.firstElementChild;
            const states = {};
            if (state) {
              for (const id of [card.config.lock, card.config.smoke, card.config.door]) {
                states[id] = { state: state === 'jammed' && id !== card.config.lock ? 'unknown' : state, attributes: {} };
              }
            }
            card.hass = window.makeHass(states);
            return ['#s-security', '#s-health'].map((s) => card.shadowRoot.querySelector(s).innerText);
          }, state);
          assert.doesNotMatch(security, /Closed|Clear|Tap to unlock/i);
          assert.match(security, /Offline\s*Front door/i);
          assert.match(security, /Offline\s*Smoke/i);
          assert.doesNotMatch(health, /secured|No smoke detected/i);
          assert.match(health, state === 'jammed' ? /jammed/i : /lock is offline/i);
          assert.match(health, /Smoke detector offline/i);
        }
      },
    },
  ],
  'floorplan-panel': [
    {
      name: 'a map reconfigured and reattached still routes a nested alert tap exactly once',
      scenario: 'alerts',
      async check(page) {
        await page.evaluate(() => {
          const card = document.body.firstElementChild;
          card.remove();
          card.setConfig(card.config);
          document.body.appendChild(card);
          window.events.length = 0;
          card.shadowRoot.querySelector('[data-alert] ha-icon').click();
        });
        assert.deepEqual(await page.evaluate(() => window.events), ['more-info binary_sensor.demo_smoke_detector_smoke']);
      },
    },
    {
      name: 'map laundry runs independently and sends one washer command',
      scenario: 'laundry',
      async check(page) {
        const panel = page.locator('#wbox dashboard-laundry-panel');
        assert.equal(await panel.count(), 1);
        assert.equal(await panel.locator('#s-history, #s-weather').count(), 0);
        await panel.locator('[data-a="wpower"]').click({ timeout: 3000 });
        assert.deepEqual(await page.evaluate(() => window.calls), [
          'switch.toggle {"entity_id":"switch.demo_washing_machine_power"}',
        ]);
        await page.locator('#wpop [data-act="wclose"]').click({ timeout: 3000 });
        assert.equal(await panel.count(), 0);
      },
    },
    {
      name: 'an open player reacts to one changed attribute at a time',
      scenario: 'music',
      async check(page) {
        const result = await page.evaluate(() => {
          const card = document.body.firstElementChild;
          const root = card.shadowRoot;
          const id = 'media_player.demo_lounge_audio';
          const change = (patch) => {
            const h = card.hass;
            const s = h.states[id];
            card.hass = { ...h, states: { ...h.states, [id]: { ...s, attributes: { ...s.attributes, ...patch } } } };
          };
          const popup = (selector) => root.querySelector('#mpop ' + selector);
          const before = popup('.pl-dur').textContent;
          change({ media_duration: 600 });
          const durationChanged = popup('.pl-dur').textContent !== before;
          change({ volume_level: 0.43 });
          const volume = popup('.pl-v').value;
          change({ media_artist: 'Test Artist' });
          const artist = popup('.pl-s').textContent;
          const shuffle = () => root.querySelector('#rc-mu .pl-sh');
          shuffle().focus();
          shuffle().click();
          change({ shuffle: true });
          return { durationChanged, volume, artist, active: shuffle().classList.contains('on') };
        });
        assert.equal(result.volume, '43');
        assert.match(result.artist, /Test Artist/);
        assert.ok(result.durationChanged);
        assert.ok(result.active);
        assert.deepEqual(await page.evaluate(() => window.calls), ['media_player.shuffle_set {"entity_id":"media_player.demo_lounge_audio","shuffle":true}']);
      },
    },
  ],
};
