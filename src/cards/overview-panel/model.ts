import type { HassRegistry, HassStates } from '../../shared/ha.ts';
// Reads what the overview shows from HA. Plain data in, plain data out: no HTML here.

/** Single lights that are on (light groups, which list their members, don't count). */
export function lightsOn(hass: HassStates | undefined) {
  let n = 0;
  for (const id in hass?.states)
    if (id.indexOf('light.') === 0) {
      const s = hass?.states?.[id];
    if (!s) continue;
      if (s.state === 'on' && !(s.attributes && Array.isArray(s.attributes.entity_id))) n++;
    }
  return n;
}

/**
 * Counts for "Home health": lights, switches and automations on, updates that HA can install,
 * unavailable entities, and low batteries (sensors at 20% or less, and "battery low" binary
 * sensors of devices not already listed).
 */
export function readHealth(hass: (HassStates & HassRegistry) | undefined) {
  let li = 0;
  let switches = 0;
  let automationsOn = 0;
  let automations = 0;
  let updates = 0;
  let unavailable = 0;
  const low: string[] = [];
  const listed = new Set<string | null | undefined>(); // devices already in `low`
  const lowFlags: string[] = []; // "battery low" binary sensors that are on
  const deviceOf = (id: string) => hass?.entities?.[id]?.device_id;
  for (const id in hass?.states) {
    const s = hass?.states?.[id];
    if (!s) continue;
    const domain = id.slice(0, id.indexOf('.'));
    if (s.state === 'unavailable') unavailable++;
    if (domain === 'light' && s.state === 'on' && !Array.isArray(s.attributes?.entity_id)) li++;
    if (domain === 'switch' && s.state === 'on') switches++;
    else if (domain === 'automation') {
      automations++;
      if (s.state === 'on') automationsOn++;
    } else if (domain === 'update' && s.state === 'on' && (1 & Number(s.attributes?.supported_features))) updates++;
    else if (s.attributes && s.attributes.device_class === 'battery') {
      if (domain === 'sensor') {
        const pct = parseFloat(s.state);
        if (Number.isFinite(pct) && pct <= 20) {
          low.push((s.attributes.friendly_name || id) + ' (' + Math.round(pct) + '%)');
          listed.add(deviceOf(id));
        }
      } else if (domain === 'binary_sensor' && s.state === 'on') lowFlags.push(id);
    }
  }
  lowFlags.forEach((id) => {
    const device = deviceOf(id);
    if (device && listed.has(device)) return;
    low.push(String(hass?.states?.[id]?.attributes?.friendly_name || id).replace(/ battery( low)?$/i, '') + ' (low)');
    listed.add(device);
  });
  return { li, sw: switches, au: automationsOn, aut: automations, up: updates, un: unavailable, low };
}
