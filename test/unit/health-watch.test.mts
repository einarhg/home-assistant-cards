// What Home health loads belongs to whoever looks at it.
import assert from 'node:assert/strict';
import test from 'node:test';
import { HealthWatch } from '../../src/features/health/watch.ts';
import { exampleHome } from '../example.mts';

const home = exampleHome();
const settled = async () => { for (let i = 0; i < 10; i++) await Promise.resolve(); };
const failed = () => [{ item_id: 'night', timestamp: { finish: new Date().toISOString() }, error: 'No such light' }];

test('another account, connection or home never sees which automations failed for the one before', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const asked: string[] = [], connection = {};
  const as = (id: string, is_admin: boolean, over: object = connection) => ({
    states: {}, connection: over, user: { id, is_admin },
    callWS: async ({ type }: Record<string, unknown>) => { asked.push(`${id} ${String(type)}`); return failed(); },
  });
  const watch = new HealthWatch(() => {});
  t.after(() => watch.close());
  const admin = as('one', true);
  watch.connect(admin, home);
  await settled();
  assert.equal(watch.failures?.size, 1);
  watch.connect({ ...admin, states: {} }, home);
  assert.equal(watch.failures?.size, 1, 'an update keeps what is known');
  assert.equal(asked.length, 1);
  for (const [who, its] of [[as('two', false), home], [as('two', true), home], [as('two', true, {}), home], [as('two', true, {}), exampleHome()]] as const) {
    watch.connect(who, its);
    assert.ok(!watch.failures?.size);
    await settled();
  }
  assert.deepEqual(asked, ['one trace/list', ...Array(3).fill('two trace/list')]);
});

test('closed and opened again by another account it has nothing of the one before, and a late answer counts for nobody', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const late = Promise.withResolvers<unknown>(), watch = new HealthWatch(() => {});
  t.after(() => watch.close());
  watch.connect({ states: {}, connection: {}, user: { id: 'one', is_admin: true }, callWS: () => late.promise }, home);
  watch.close();
  watch.connect({ states: {}, connection: {}, user: { id: 'two', is_admin: false }, callWS: async () => [] }, home);
  late.resolve(failed());
  await settled();
  assert.ok(!watch.failures?.size);
});
