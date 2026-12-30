// Curtains, blinds and other covers.

import { attrOf, isMissing, stateObj, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { say } from '../core/say.ts';
import type { Call } from './facts.ts';

type Hass = HassStates | undefined;

/** How far it is open, 0–100, also for one that only says open or closed. */
export function coverPosition(hass: Hass, id: string) {
  if (isMissing(stateOf(hass, id))) return null;
  const position = parseFloat(String(attrOf(hass, id, 'current_position')));
  return Number.isFinite(position) ? position : stateOf(hass, id) === 'closed' ? 0 : 100;
}

/**
 * Where one is by now that says when it starts and where it ends up, but not where it is on the way. Its settings say how long it takes from
 * closed to open. `seconds`: how long the whole way from where it started takes, and `left` the rest of it.
 */
export function coverTravel(hass: Hass, { entity, travel_seconds: whole }: { entity: string; travel_seconds?: number | undefined }) {
  const to = { opening: 100, closing: 0 }[stateOf(hass, entity) ?? ''];
  if (to === undefined || !whole) return null;
  const from = coverPosition(hass, entity);
  if (from == null) return null;
  const seconds = Math.abs(to - from) / 100 * whole;
  const gone = Math.max(0, (Date.now() - Date.parse(stateObj(hass, entity)?.last_updated ?? '')) / 1e3) || 0;
  const left = Math.max(0, seconds - gone);
  return { to, seconds, left, now: seconds ? to + (from - to) * left / seconds : to };
}

const SIDEWAYS = { open: 'mdi:arrow-expand-horizontal', close: 'mdi:arrow-collapse-horizontal' }, UPRIGHT = { open: 'mdi:arrow-up', close: 'mdi:arrow-down' };
/** By the device class in Home Assistant. */
const LOOKS = {
  curtain: { one: 'Curtain', several: 'Curtains', icon: 'mdi:curtains', closed: 'mdi:curtains-closed', arrows: SIDEWAYS },
  blind: { one: 'Blind', several: 'Blinds', icon: 'mdi:blinds-open', closed: 'mdi:blinds', arrows: UPRIGHT },
  shade: { one: 'Shade', several: 'Shades', icon: 'mdi:roller-shade', closed: 'mdi:roller-shade-closed', arrows: UPRIGHT },
  shutter: { one: 'Shutter', several: 'Shutters', icon: 'mdi:window-shutter-open', closed: 'mdi:window-shutter', arrows: UPRIGHT },
  awning: {
    one: 'Awning', several: 'Awnings', icon: 'mdi:awning-outline', closed: 'mdi:awning-outline', arrows: { open: 'mdi:arrow-down', close: 'mdi:arrow-up' },
  },
} as const;
const lookOf = (hass: Hass, id: string) => LOOKS[String(attrOf(hass, id, 'device_class')) as keyof typeof LOOKS] ?? LOOKS.curtain;

/** Whether it hangs in folds and opens sideways, as a curtain does. */
export const hasFolds = (hass: Hass, id: string) => lookOf(hass, id) === LOOKS.curtain;

export function coverLook(hass: Hass, id: string) {
  const { icon, closed } = lookOf(hass, id);
  return { icon: stateOf(hass, id) === 'closed' ? closed : icon };
}
type CoverCommand = 'open_cover' | 'stop_cover' | 'close_cover';
export const coverCall = (move: 'open' | 'close', id: string): Call => ['cover', move + '_cover', { entity_id: id }];

export function coverButtonCall(hass: Hass, command: string | undefined, ids: readonly string[], group = false): Call | undefined {
  const online = ids.filter((id) => coverPosition(hass, id) !== null);
  const first = online[0];
  if (!first) return undefined;
  const button = coverCommands(hass, first).find(({ service, key }) => command === (group ? service : key));
  return button && ['cover', button.service, { entity_id: group || online.length > 1 ? online : first }];
}
/** Its buttons, in their order: what each calls, with its arrow. */
export function coverCommands(hass: Hass, id: string): { service: CoverCommand; key: string; icon: string; label: string }[] {
  const { open, close } = lookOf(hass, id).arrows;
  const buttons = [
    { service: 'open_cover', icon: open, label: say('Open [button]') },
    { service: 'stop_cover', icon: 'mdi:pause', label: say('Stop') },
    { service: 'close_cover', icon: close, label: say('Close') },
  ] as const;
  return buttons.map(button => ({ ...button, key: 'cover.' + button.service }));
}
/** What a cover is called: as in the settings, else what it is. */
export const coverName = (hass: Hass, { name, entity }: { name: string; entity: string }) => name || say(lookOf(hass, entity).one);
/** What some covers are together: "Blinds", or "Covers" when they are of several kinds. */
export function coversName(hass: Hass, ids: readonly string[]) {
  const names = new Set(ids.map((id) => lookOf(hass, id).several));
  return say(names.size === 1 ? [...names][0]! : 'Covers');
}
