// Reading Home Assistant state. None of these throw: a missing entity reads as 'unavailable'.

import type { Word } from './languages.ts';

/** A stable account on a shared browser, when the host provides one. */
export function viewerId(hass: object | undefined) {
  const user = hass && 'user' in hass ? hass.user : undefined;
  return user && typeof user === 'object' && 'id' in user && typeof user.id === 'string' && user.id ? user.id : undefined;
}

/** Snapshot the viewer even when the host updates its user object in place. */
export function viewerScope(hass: object | undefined) {
  const user = hass && 'user' in hass ? hass.user : undefined;
  const admin = !!user && typeof user === 'object' && 'is_admin' in user && user.is_admin === true;
  return JSON.stringify([viewerId(hass), admin]);
}

export interface HassState {
  entity_id?: string;
  state: string;
  attributes?: Readonly<Record<string, unknown>>;
  last_changed?: string;
  last_updated?: string;
  last_reported?: string;
}

export interface HassStates {
  states?: Readonly<Record<string, HassState | undefined>>;
}

export interface HassRegistry {
  entities?: Readonly<Record<string, {
    area_id?: string | null;
    device_id?: string | null;
    platform?: string;
    hidden?: boolean | null;
    /** "config" or "diagnostic": a setting or a detail of its device, not what the device is for. */
    entity_category?: string | null;
    /** What the integration calls it. The same in every language, unlike the entity ID. */
    translation_key?: string | null;
  } | undefined>>;
  devices?: Readonly<Record<string, {
    area_id?: string | null;
    name?: string | null;
    name_by_user?: string | null;
    manufacturer?: string | null;
    model?: string | null;
    /** "service" for what is no device in the home, such as the weather or a backup. */
    entry_type?: string | null;
    /** The hub it is connected through. */
    via_device_id?: string | null;
  } | undefined>>;
  areas?: Readonly<Record<string, {
    name: string;
    icon?: string | null;
    temperature_entity_id?: string | null;
    humidity_entity_id?: string | null;
  } | undefined>>;
}

/** What the cards use of Home Assistant's own connection. */
export interface HassConnection {
  subscribeMessage?(listener: (message: unknown) => void, query: { type: string } & Record<string, unknown>):
    PromiseLike<(() => void) | undefined> | (() => void) | undefined;
  addEventListener?(event: 'ready', listener: () => void): void;
  removeEventListener?(event: 'ready', listener: () => void): void;
  subscribeEvents?(listener: (event: unknown) => void, type: string): PromiseLike<unknown>;
}

/** A subscription can already be gone when the server receives the unsubscribe request. */
export function stopSubscription(unsubscribe: (() => unknown) | undefined) {
  try { void Promise.resolve(unsubscribe?.()).catch(() => {}); } catch { /* connection already closed */ }
}

export type ServiceData = Record<string, unknown>;

export interface HassServices {
  /** `notify`: false when Home Assistant's page should not say that it failed. */
  callService(domain: string, service: string, data: ServiceData, target?: undefined, notify?: boolean): unknown;
}

/** The full state object of an entity, or undefined. */
export const stateObj = (hass: HassStates | null | undefined, id?: string | null) =>
  (hass && hass.states && id ? hass.states[id] : undefined);

/** The state of an entity as a string, or 'unavailable' when the entity doesn't exist. */
export const stateOf = (hass: HassStates | null | undefined, id?: string | null) => {
  const s = stateObj(hass, id);
  return s ? s.state : 'unavailable';
};

/** The state as a number, or null when it isn't one. */
export const numberOf = (hass: HassStates | null | undefined, id?: string | null) => {
  const v = parseFloat(stateOf(hass, id));
  return Number.isFinite(v) ? v : null;
};

/**
 * How long an entity has said nothing, in milliseconds, or null when nobody knows. Home Assistant tells an open page only about changes, so a
 * reading that stands still counts as silent there.
 */
export function silentFor(hass: HassStates | null | undefined, id?: string | null, now = Date.now()) {
  const s = stateObj(hass, id);
  const at = Date.parse(s?.last_reported || s?.last_updated || s?.last_changed || '');
  return Number.isNaN(at) ? null : now - at;
}

/** The state as a number, or null when the sensor hasn't reported for six hours. */
export const freshNumber = (hass: HassStates | null | undefined, id?: string) => ((silentFor(hass, id) ?? 0) > 6 * 3600e3 ? null : numberOf(hass, id));

/** One attribute of an entity, or undefined. */
export const attrOf = (hass: HassStates | null | undefined, id: string | null | undefined, name: string) => {
  const s = stateObj(hass, id);
  return s && s.attributes ? s.attributes[name] : undefined;
};

/** The ID of the area an entity (or its device) is in. */
export function areaOf(hass: HassRegistry | null | undefined, id: string) {
  const ent = hass?.entities?.[id];
  return ent?.area_id || (ent?.device_id ? hass?.devices?.[ent.device_id]?.area_id : undefined) || undefined;
}

/** Its name; '' when none. */
export function areaName(hass: HassRegistry | null | undefined, id: string) {
  const area = areaOf(hass, id);
  return (area && hass?.areas?.[area]?.name) || '';
}

/**
 * Locking takes one tap. Unlocking opens Home Assistant's own dialog, on every card: a tap by mistake must never
 * open the door.
 */
export const canLock = (state: string) => state === 'unlocked';

/** The fields of an answer from Home Assistant, or none when it is something else. */
export const fields = (value: unknown): Record<string, unknown> =>
  (typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Record<string, unknown> : {});

export const isMissing = (v: unknown) => v == null || v === '' || v === 'unavailable' || v === 'unknown';

/** What entities of Home Assistant's own kinds say, and names that people give a device's other entities. `humanize` shows them:
 *  here, so that the cards have them in every language. */
export const STATE_WORDS = [
  'On', 'Off', 'Open', 'Closed', 'Opening', 'Closing', 'Locking', 'Unlocking', 'Cleaning', 'Docked', 'Idle', 'Paused', 'Returning', 'Error', 'Unavailable',
  'Unknown', 'Mowing', 'Recording', 'Streaming', 'Charging', 'Running', 'Active', 'Problem', 'Heat', 'Cool', 'Auto', 'Fan', 'Quiet', 'Standard', 'Turbo', 'Max',
  'Sleep', 'Eco', 'Normal',
  'Disarmed', 'Armed home', 'Armed away', 'Armed night', 'Armed vacation', 'Armed custom bypass', 'Arming', 'Disarming', 'Pending', 'Triggered',
  'Battery', 'Power', 'Energy', 'Temperature', 'Humidity', 'Status', 'Mode', 'Progress',
] as const satisfies readonly Word[];

/** Home Assistant's app can run at another address than its server, and then says where its pictures are. */
export interface HassPictures { hassUrl?(path: string): string }
/** The address of a picture that an entity or a library names, or '' for none. */
export const pictureUrl = (hass: HassPictures | null | undefined, path: unknown) =>
  (typeof path !== 'string' ? '' : path.startsWith('/') && hass?.hassUrl ? hass.hassUrl(path) : path);

/** Opens HA's own details dialog for an entity. `el` is the card (the event must leave its shadow root). */
export const openMoreInfo = (el: EventTarget, entityId: string) =>
  el.dispatchEvent(new CustomEvent('hass-more-info', { detail: { entityId }, bubbles: true, composed: true }));

/** The dashboard in the address, whichever of its views is open. */
export const dashboardNow = () => location.pathname.split('/')[1] ?? '';

/** Opens another dashboard page, e.g. "/cleaning/robot", the way HA's own links do. */
export const navigate = (path: string) => {
  history.pushState(null, '', path);
  window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
};

/**
 * Calls an HA service; every card's taps go through this. When a call fails, HA itself shows the
 * error at the bottom of the screen, so this only stops the failure from also showing up in the
 * console as an uncaught error. Resolves true only when HA accepts the call.
 */
export const callService = (hass: HassServices | null | undefined, domain: string, service: string, data?: ServiceData | null) =>
  hass ? Promise.resolve().then(() => hass.callService(domain, service, data || {})).then(() => true, () => false) : Promise.resolve(false);
/**
 * How a command went. `refused`: Home Assistant did nothing with it, because it was wrong. `forbidden`: this account may not. `unknown`: no answer came,
 * or something failed on the way, and it may have been done all the same. Then it is never sent again by itself. `why`: what it said about that.
 */
export interface Outcome { is: 'accepted' | 'refused' | 'forbidden' | 'unknown'; why: string }
/** Home Assistant says these before it gives a command to anything. */
const REFUSALS: unknown[] = ['invalid_format', 'not_found', 'service_validation_error'];
function outcomeOf(error: unknown): Outcome {
  const { code, message } = fields(error);
  return { is: code === 'unauthorized' ? 'forbidden' : REFUSALS.includes(code) ? 'refused' : 'unknown', why: String(message ?? '') };
}
/** The same for what may well be refused, and is then tried again: nobody hears of it. */
export const tryService = (hass: Partial<HassServices> | null | undefined, domain: string, service: string, data: ServiceData): Promise<Outcome> =>
  Promise.resolve().then(() => hass!.callService!(domain, service, data, undefined, false)).then((): Outcome => ({ is: 'accepted', why: '' }), outcomeOf);
