// What in Home Assistant uses an entity or a device, as far as Home Assistant knows. It misses what reads one only in a template.

import { isRecord } from '../../home/rules.ts';
import type { Ask } from '../../home/store.ts';

/** By what it is: its automations, say. `silent`: Home Assistant didn't answer, so nobody knows. Nothing at all is an answer too: nothing uses it. */
export async function relatedTo(ask: Ask, id: string, is: 'entity' | 'device' | 'automation_blueprint' = 'entity') {
  const related = await Promise.resolve(ask({ type: 'search/related', item_type: is, item_id: id })).catch(() => undefined);
  const found = isRecord(related) ? related : {};
  return {
    silent: !isRecord(related), knows: Object.keys(found).length > 0,
    named: (what: 'automation' | 'script' | 'scene') => (Array.isArray(found[what]) ? found[what].map(String) : []),
  };
}
