import type { HassRegistry, HassStates } from '../../core/ha.ts';
import { findings } from '../../features/health/health.ts';
import type { Finding } from '../../features/health/health.ts';
import type { Home } from '../../home/home.ts';

// Reads what the overview shows from HA. Plain data in, plain data out: no HTML here.

/** The low batteries of a device, each with its level. Where none has one, that it is low. */
function lowBatteries({ issues }: Finding) {
  const batteries = issues.filter(({ kind }) => kind === 'battery');
  const levels = batteries.filter(({ value }) => value.endsWith('%'));
  if (levels.length) return levels.map(({ name, value }) => `${name} (${value})`);
  return batteries.slice(0, 1).map(({ name, value }) => `${name.replace(/ battery( low)?$/i, '')} (${value})`);
}

/**
 * Counts for "Home health": lights, switches and automations on, and updates that HA can install. What is wrong is what Home
 * health finds, without what the home ignores there: unavailable entities (`un`) and the devices they belong to (`unavailable`),
 * appliances that are off, and low batteries.
 */
export function readHealth(hass: (HassStates & HassRegistry) | undefined, home: Home) {
  let li = 0;
  let switches = 0;
  let automationsOn = 0;
  let automations = 0;
  let updates = 0;
  for (const id in hass?.states) {
    const s = hass?.states?.[id];
    if (!s) continue;
    const domain = id.slice(0, id.indexOf('.'));
    if (domain === 'light' && s.state === 'on' && !Array.isArray(s.attributes?.entity_id)) li++;
    else if (domain === 'switch' && s.state === 'on') switches++;
    else if (domain === 'automation') {
      automations++;
      if (s.state === 'on') automationsOn++;
    } else if (domain === 'update' && s.state === 'on' && (1 & Number(s.attributes?.supported_features))) updates++;
  }
  const found = hass ? findings(hass, home).filter(({ category }) => category !== 'ignored') : [];
  const offline = found.map(({ power, issues }) => ({ power, count: issues.filter(({ kind }) => kind === 'offline').length })).filter(({ count }) => count);
  return {
    li, sw: switches, au: automationsOn, aut: automations, up: updates, un: offline.reduce((sum, { count }) => sum + count, 0),
    unavailable: offline.filter(({ power }) => !power).length, off: offline.filter(({ power }) => power).length,
    low: found.flatMap(lowBatteries),
  };
}
