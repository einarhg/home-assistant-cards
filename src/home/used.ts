// Every entity a home's settings name, with the place of the first mention, for checks against Home Assistant.

import { isRecord } from './rules.ts';

const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
/** Texts that may look like an entity ID. `saved` is a scene that exists only while a film is on. */
const NOT = new Set(['name', 'short', 'message', 'artwork', 'string', 'config_entry', 'saved', 'modules', 'scenes', 'texts']);

export function usedEntities(settings: unknown): Map<string, string> {
  const found = new Map<string, string>();
  const look = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      if (ENTITY.test(value) && !found.has(value)) found.set(value, path);
    } else if (Array.isArray(value)) value.forEach((item, i) => look(item, `${path}[${i}]`));
    else if (isRecord(value)) for (const [key, item] of Object.entries(value)) if (!NOT.has(key)) look(item, path ? `${path}.${key}` : key);
  };
  look(settings, '');
  return found;
}
