import type { CompiledHome } from '../src/shared/profile-types.ts';

/** Room IDs are arbitrary, so never treat them as field names such as washer.entry. */
export function configuredEntities({ devices, rooms, home, plan }: CompiledHome) {
  const targets = Object.values(plan.rooms).flatMap(room => room.fixtures?.flatMap(f => f.ids) ?? []);
  const ids = new Set<string>();
  function collect(value: unknown) {
    if (typeof value === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(value)) ids.add(value);
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (key === 'entry' && value === devices.washer) continue;
      if (!['roomCommand', 'labels', 'name', 'icon'].includes(key)) collect(item);
    }
  }
  collect([devices, Object.values(rooms), home.actions, home.scenes, targets]);
  return { ids, targets };
}
