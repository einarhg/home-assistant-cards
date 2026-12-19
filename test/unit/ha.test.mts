// callService: every card's taps go through it. HA shows a failed call itself, so it must never
// pass the failure on as an uncaught error.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { callService } from '../../src/shared/ha.ts';
import type { HassServices } from '../../src/shared/ha.ts';

test('sends the call to HA, with empty data when none is given', async () => {
  const calls: Parameters<HassServices['callService']>[] = [];
  const hass: HassServices = {
    callService(...args) {
      calls.push(args);
      return Promise.resolve({ ok: 1 });
    },
  };
  assert.equal(await callService(hass, 'light', 'toggle', { entity_id: 'light.a' }), true);
  await callService(hass, 'vacuum', 'start', null, { area_id: 'kitchen' });
  assert.deepEqual(calls, [
    ['light', 'toggle', { entity_id: 'light.a' }, undefined],
    ['vacuum', 'start', {}, { area_id: 'kitchen' }],
  ]);
});

test('a failed call resolves instead of rejecting', async () => {
  const hass = { callService: () => Promise.reject(new Error('Action not found')) };
  assert.equal(await callService(hass, 'x', 'y'), false);
});

test('a call that throws at once resolves too', async () => {
  const hass = {
    callService: () => {
      throw new Error('not connected');
    },
  };
  assert.equal(await callService(hass, 'x', 'y'), false);
});

test('without hass nothing is called', async () => {
  assert.equal(await callService(undefined, 'x', 'y'), false);
});
