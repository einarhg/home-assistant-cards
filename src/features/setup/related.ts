// What in Home Assistant uses an entity or a device, as far as Home Assistant knows. It misses what reads one only in a template.

import { isRecord } from '../../home/rules.ts';
import type { Ask } from '../../home/store.ts';

/** By what it is: its automations, say. Nothing when Home Assistant doesn't answer, or knows nothing about it. */
export async function relatedTo(ask: Ask, id: string, is: 'entity' | 'device' = 'entity') {
  const related = await Promise.resolve(ask({ type: 'search/related', item_type: is, item_id: id })).catch(() => undefined);
  if (!isRecord(related) || !Object.keys(related).length) return undefined;
  return (what: 'automation' | 'script' | 'scene') => (Array.isArray(related[what]) ? related[what].map(String) : []);
}
