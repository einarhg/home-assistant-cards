// Every entity a home's settings name, and where, for checks against Home Assistant.

import { isRecord } from './rules.ts';

const ENTITY = /^[a-z_]+\.[a-z0-9_]+$/;
/** Texts that may look like an entity ID. `saved` is a scene that exists only while a film is on. */
const NOT = new Set(['ignored_findings', 'name', 'short', 'message', 'artwork', 'string', 'config_entry', 'saved', 'modules', 'scenes', 'texts']);

export function mentions(settings: unknown): { entity: string; path: string }[] {
  const found: { entity: string; path: string }[] = [];
  const look = (value: unknown, path: string) => {
    if (typeof value === 'string') {
      if (ENTITY.test(value)) found.push({ entity: value, path });
    } else if (Array.isArray(value)) value.forEach((item, i) => look(item, `${path}[${i}]`));
    else if (isRecord(value)) {
      // The keys of these dictionaries are IDs chosen by the home, including words like "name".
      const ids = path === 'rooms' || /^(?:devices\[\d+\]\.)?(rooms|entities|controls)$/.test(path) || /^plan\.floors\[\d+\]\.rooms$/.test(path);
      for (const [key, item] of Object.entries(value)) if (ids || !NOT.has(key)) look(item, path ? `${path}.${key}` : key);
    }
  };
  look(settings, '');
  return found;
}

/** Each of them once, with the place where it is first. */
export function usedEntities(settings: unknown): Map<string, string> {
  const found = new Map<string, string>();
  for (const { entity, path } of mentions(settings)) if (!found.has(entity)) found.set(entity, path);
  return found;
}
