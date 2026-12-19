// Reading Home Assistant state. None of these throw: a missing entity reads as 'unavailable'.

import { humanize } from './text.js';

/** The full state object of an entity, or undefined. */
export const stateObj = (hass, id) => (hass && hass.states && id ? hass.states[id] : undefined);

/** The state of an entity as a string, or 'unavailable' when the entity doesn't exist. */
export const stateOf = (hass, id) => {
  const s = stateObj(hass, id);
  return s ? s.state : 'unavailable';
};

/** The state as a number, or null when it isn't one. */
export const numberOf = (hass, id) => {
  const v = parseFloat(stateOf(hass, id));
  return Number.isFinite(v) ? v : null;
};

/** One attribute of an entity, or undefined. */
export const attrOf = (hass, id, name) => {
  const s = stateObj(hass, id);
  return s && s.attributes ? s.attributes[name] : undefined;
};

/** The name of the area an entity (or its device) is in; '' when none. */
export function areaName(hass, id) {
  const ent = ((hass && hass.entities) || {})[id] || {};
  const area = ent.area_id || ((hass.devices || {})[ent.device_id] || {}).area_id;
  return area && hass.areas && hass.areas[area] ? hass.areas[area].name : '';
}

/** True for the values HA uses for "no reading". */
export const isMissing = (v) => v == null || v === '' || v === 'unavailable' || v === 'unknown';

/** A state as words ("go_charging" becomes "Go charging"), or "–" when there is no reading. */
export const stateText = (v) => (isMissing(v) ? '–' : humanize(v));

/** Opens HA's own details dialog for an entity. `el` is the card (the event must leave its shadow root). */
export const openMoreInfo = (el, entityId) =>
  el.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));

/** Opens another dashboard page, e.g. "/vacuum-map/vacuum", the way HA's own links do. */
export const navigate = (path) => {
  history.pushState(null, '', path);
  window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
};

/**
 * Calls an HA service; every card's taps go through this. When a call fails, HA itself shows the
 * error at the bottom of the screen, so this only stops the failure from also showing up in the
 * console as an uncaught error. Resolves true only when HA accepts the call.
 */
export const callService = (hass, domain, service, data, target) =>
  hass ? Promise.resolve().then(() => hass.callService(domain, service, data || {}, target)).then(() => true, () => false) : Promise.resolve(false);
