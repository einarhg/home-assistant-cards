import assert from 'node:assert/strict';
import test from 'node:test';
import { LightPreview } from '../../src/cards/floorplan-panel/light-preview.ts';
import { topLayer } from '../../src/cards/floorplan-panel/layers.ts';

test('Back closes exactly one map layer at a time in priority order', () => {
  const calls: string[] = [];
  const map = {
    status: { isOpen: true, back() { calls.push('status'); this.isOpen = false; } },
    popup: { panel: true, close() { calls.push('popup'); this.panel = false; } },
    overlay: { shown: true, back() { calls.push('overlay'); this.shown = false; } },
    media: { opened: true, close() { calls.push('media'); this.opened = false; } },
    room: true, showRoom() { calls.push('room'); this.room = false; },
  };
  for (const name of ['status', 'popup', 'overlay', 'media', 'room']) {
    const close = topLayer(map);
    assert.ok(close);
    assert.equal(calls.length, 0);
    close();
    assert.deepEqual(calls.splice(0), [name]);
  }
  assert.equal(topLayer(map), undefined);
});

test('a new drag cancels expiry, reset cancels redraw, and the device state stays unchanged', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const preview = new LightPreview();
  const hass = { states: { 'light.one': { state: 'off' }, 'light.two': { state: 'unavailable' } },
    callWS: async () => ({}), callService: async () => {} };
  let expired = 0;
  const release = () => preview.release(() => { expired++; });
  preview.show(['light.one', 'light.two'], 100);
  assert.equal(preview.apply(hass)?.states?.['light.one']?.attributes?.brightness, 255);
  assert.equal(preview.apply(hass)?.states?.['light.two']?.state, 'unavailable');
  assert.equal(hass.states['light.one'].state, 'off');
  release();
  t.mock.timers.tick(799);
  preview.show(['light.one'], 0);
  t.mock.timers.tick(1);
  assert.equal(expired, 0);
  assert.equal(preview.apply(hass)?.states?.['light.one']?.state, 'off');
  release();
  t.mock.timers.tick(800);
  assert.equal(expired, 1);
  assert.equal(preview.apply(hass), hass);
  preview.show(['light.one'], 50);
  release();
  preview.reset();
  t.mock.timers.tick(800);
  assert.equal(expired, 1);
  assert.equal(preview.apply(hass), hass);
});
