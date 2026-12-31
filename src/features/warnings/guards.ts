// What guards the home, in a few counts: the alarm systems, locks, doors and windows, cameras, and the detectors of a list of devices. It counts only what
// it is given, and what each says of itself. One that doesn't answer is counted as such: it is neither closed nor clear, and nothing here
// says that a home is secure.

import { stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { readCamera } from '../../devices/camera.ts';
import { isDetector, readDetector } from '../../devices/detector.ts';
import { readLock } from '../../devices/lock.ts';
import { isAlarmPanel, isContactKind, readOther } from '../../devices/other/index.ts';
import type { Device } from '../../home/home.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { sectionHtml } from '../../ui/section.ts';
import { BAD, px, SOFT, WARN } from '../../ui/styles.ts';
import { rests } from './warnings.ts';

type Hass = HassStates | undefined;
type Tone = '' | 'warn' | 'bad';
interface Part { text: string; tone: Tone }
export interface Guard { icon: string; name: string; parts: Part[] }

/** How a device is, in the counts of its group. The worst are first, and so they are on the screen. */
const COUNTS = {
  jammed: { text: '{n} jammed|{n} jammed', tone: 'bad' },
  danger: { text: '{n} in alarm|{n} in alarm', tone: 'bad' },
  unlocked: { text: '{n} unlocked|{n} unlocked', tone: 'warn' },
  open: { text: '{n} open|{n} open', tone: 'warn' },
  seeing: { text: '{n} sees motion|{n} see motion', tone: 'warn' },
  offline: { text: '{n} unavailable|{n} unavailable', tone: 'warn' },
  moving: { text: '{n} moving|{n} moving', tone: '' },
  locked: { text: '{n} locked|{n} locked', tone: '' },
  closed: { text: '{n} closed|{n} closed', tone: '' },
  clear: { text: '{n} clear|{n} clear', tone: '' },
} as const;
type State = keyof typeof COUNTS;
const GROUPS = {
  locks: { icon: 'mdi:lock', name: 'Locks' }, openings: { icon: 'mdi:door', name: 'Doors and windows' },
  cameras: { icon: 'mdi:cctv', name: 'Cameras' }, detectors: { icon: 'mdi:smoke-detector-variant', name: 'Detectors' },
  others: { icon: 'mdi:shape-outline', name: 'Other devices' },
} as const;
type Group = keyof typeof GROUPS;

const lockState = (hass: Hass, device: Device<'lock'>): State => {
  const { state, about } = readLock(hass, device);
  return state === 'jammed' || state === 'unlocked' || state === 'open' || state === 'locked' ? state : about === 'moving' ? 'moving' : 'offline';
};
/** What it sees comes first: a camera without a picture may still say that somebody is there. */
const cameraState = (hass: Hass, device: Device<'camera'>): State => {
  const { active, quiet } = readCamera(hass, device);
  return active ? 'seeing' : quiet ? 'clear' : 'offline';
};
/** A door, a window or a gate. */
const openingState = (state: string): State => (['on', 'open'].includes(state) ? 'open' : ['off', 'closed'].includes(state) ? 'closed'
  : ['opening', 'closing'].includes(state) ? 'moving' : 'offline');

/** Where a device is counted. Nothing for one that only speaks for itself: its row says how it is. */
function placeOf(hass: Hass, device: Device): readonly [Group, State] | undefined {
  const { entity } = device, state = stateOf(hass, entity);
  if (device.kind === 'lock') return ['locks', lockState(hass, device)];
  if (device.kind === 'door' || device.kind === 'cover') return ['openings', openingState(state)];
  if (isDetector(device)) return ['detectors', readDetector(hass, device)];
  if (device.kind === 'camera') return ['cameras', cameraState(hass, device)];
  if (device.kind !== 'other') return undefined;
  // What a module makes of several readings is its own to say.
  if (!device.module && (entity.startsWith('cover.') || isContactKind(hass, entity))) return ['openings', openingState(state)];
  return readOther(hass, device).offline ? ['others', 'offline'] : undefined;
}

const RANK: Readonly<Record<Tone, number>> = { bad: 0, warn: 1, '': 2 };
const rankOf = ({ parts }: Guard) => Math.min(...parts.map(({ tone }) => RANK[tone]));

/** The groups there are, the one with the worst in it first. An alarm system is one by itself, with what it says. */
export function guards(hass: Hass, devices: readonly Device[]): Guard[] {
  const alarms: Guard[] = [], counts = new Map<Group, Map<State, number>>();
  for (const device of devices) {
    if (device.kind === 'other' && isAlarmPanel(device.entity)) {
      const { says, tone, offline, icon } = readOther(hass, device);
      const look: Tone = offline ? 'warn' : tone === 'danger' || tone === 'problem' ? 'bad' : rests(hass, device) ? '' : 'warn';
      alarms.push({ icon, name: device.name, parts: [{ text: says, tone: look }] });
      continue;
    }
    const place = placeOf(hass, device);
    if (!place) continue;
    const [group, state] = place, found = counts.get(group) ?? new Map<State, number>();
    counts.set(group, found.set(state, (found.get(state) ?? 0) + 1));
  }
  const counted = (Object.keys(GROUPS) as Group[]).flatMap((group): Guard[] => {
    const found = counts.get(group);
    if (!found) return [];
    const parts = (Object.keys(COUNTS) as State[]).filter((state) => found.has(state))
      .map((state): Part => ({ text: sayCount(found.get(state)!, COUNTS[state].text), tone: COUNTS[state].tone }));
    return [{ icon: GROUPS[group].icon, name: say(GROUPS[group].name), parts }];
  });
  return [...alarms, ...counted].sort((a, b) => rankOf(a) - rankOf(b));
}

/** Whether a device that guards the home is as it is when nobody has to look: locked, closed, clear, armed or disarmed. */
export function isAtRest(hass: Hass, device: Device) {
  if (device.kind === 'other') return rests(hass, device);
  const [, state] = placeOf(hass, device) ?? [];
  return !state || (device.kind === 'door' && !!device.inside) || !COUNTS[state].tone;
}

/** Above the list of the devices that it counts. A single device needs no summary: its row says the same. */
export const guardsHtml = (hass: Hass, devices: readonly Device[]) => (devices.length < 2 ? '' : guardRows(guards(hass, devices)));
const guardRows = (all: readonly Guard[]) => (all.length ? sectionHtml(say('On this tab'), html`<ul class="guards">${all.map(({ icon, name, parts }) =>
  html`<li>${haIcon(icon)}<b>${name}</b><span>${parts.map(({ text, tone }, i) =>
    html`${i ? ', ' : ''}<span class=${tone}>${text}</span>`)}</span></li>`)}</ul>`) : '');

export const guardsCss = `
  .guards{list-style:none;margin:0;padding:0;display:grid;gap:${px(6)}}
  .guards li{display:flex;align-items:baseline;flex-wrap:wrap;gap:${px(2)} ${px(10)};line-height:1.35}
  .guards ha-icon{flex:none;align-self:center;--mdc-icon-size:${px(20)};color:${SOFT}}
  .guards b{flex:1 1 auto;font-weight:500;overflow-wrap:anywhere}
  .guards li>span{color:${SOFT}}
  .guards .warn{color:${WARN};font-weight:600}
  .guards .bad{color:${BAD};font-weight:600}
`;
