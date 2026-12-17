// Reads what the overview shows from HA. Plain data in, plain data out: no HTML here.

/** Single lights that are on (light groups, which list their members, don't count). */
export function lightsOn(hass) {
  let n = 0;
  for (const id in hass.states)
    if (id.indexOf('light.') === 0) {
      const s = hass.states[id];
      if (s.state === 'on' && !(s.attributes && Array.isArray(s.attributes.entity_id))) n++;
    }
  return n;
}

/** The time ("21:05"), the date in words, and the hour (0–23), in the configured time zone. */
export function clock(timeZone, hass) {
  const now = new Date();
  const lang = (hass && hass.locale && hass.locale.language) || 'en-GB';
  try {
    return {
      time: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(now),
      date: new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(now),
      hour: parseInt(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(now), 10),
    };
  } catch (e) {
    // unknown time zone: the browser's own
    return { time: now.toTimeString().slice(0, 5), date: now.toDateString(), hour: now.getHours() };
  }
}

/**
 * Counts for "Home health": lights, switches and automations on, updates that HA can install,
 * unavailable entities, and low batteries (sensors at 20% or less, and "battery low" binary
 * sensors of devices not already listed).
 */
export function readHealth(hass) {
  let switches = 0;
  let automationsOn = 0;
  let automations = 0;
  let updates = 0;
  let unavailable = 0;
  const low = [];
  const listed = new Set(); // devices already in `low`
  const lowFlags = []; // "battery low" binary sensors that are on
  const deviceOf = (id) => hass.entities && hass.entities[id] && hass.entities[id].device_id;
  for (const id in hass.states) {
    const s = hass.states[id];
    const domain = id.slice(0, id.indexOf('.'));
    if (s.state === 'unavailable') unavailable++;
    if (domain === 'switch' && s.state === 'on') switches++;
    else if (domain === 'automation') {
      automations++;
      if (s.state === 'on') automationsOn++;
    } else if (domain === 'update' && s.state === 'on' && 1 & (s.attributes && s.attributes.supported_features)) updates++;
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
    low.push((hass.states[id].attributes.friendly_name || id).replace(/ battery( low)?$/i, '') + ' (low)');
    listed.add(device);
  });
  return { li: lightsOn(hass), sw: switches, au: automationsOn, aut: automations, up: updates, un: unavailable, low };
}
