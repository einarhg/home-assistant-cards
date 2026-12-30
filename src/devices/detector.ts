// Detectors of danger: smoke, carbon monoxide, gas and leaking water. Any brand works: each is a sensor that is on in danger.

import { stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { say } from '../core/say.ts';
import type { Device, Home, Kind } from '../home/home.ts';

export const DETECTORS = {
  smoke: {
    deviceClass: 'smoke', name: 'Smoke', danger: 'Smoke detected', clear: 'No smoke detected', offline: 'Smoke detector offline',
    icon: 'mdi:smoke-detector-variant', alert: 'mdi:smoke-detector-alert', deadly: true,
  },
  'carbon-monoxide': {
    deviceClass: 'carbon_monoxide', name: 'Carbon monoxide', danger: 'Carbon monoxide detected', clear: 'No carbon monoxide detected',
    offline: 'Carbon monoxide detector offline', icon: 'mdi:molecule-co', alert: 'mdi:molecule-co', deadly: true,
  },
  gas: {
    deviceClass: 'gas', name: 'Gas', danger: 'Gas detected', clear: 'No gas detected', offline: 'Gas detector offline',
    icon: 'mdi:meter-gas-outline', alert: 'mdi:meter-gas', deadly: true,
  },
  leak: {
    deviceClass: 'moisture', name: 'Water leak', danger: 'Water leak detected', clear: 'No water leak', offline: 'Leak detector offline',
    icon: 'mdi:water-check-outline', alert: 'mdi:water-alert', deadly: false,
  },
} as const satisfies Partial<Record<Kind, object>>;
export type DetectorKind = keyof typeof DETECTORS;
export type Detector = Device<DetectorKind>;

export const isDetector = (device: Device): device is Detector => device.kind in DETECTORS;
export function wordsOf({ kind }: Detector) {
  const { name, danger, clear, offline, icon, alert, deadly } = DETECTORS[kind];
  return { icon, alert, deadly, name: say(name), danger: say(danger), clear: say(clear), offline: say(offline) };
}
export const readDetector = (hass: HassStates | undefined, { entity }: Detector) => {
  const state = stateOf(hass, entity);
  return state === 'on' ? 'danger' : state === 'off' ? 'clear' : 'offline';
};

/** Every detector of the home with what it says. `place`: its room, when there are several of its kind. */
export function detectorsOf(hass: HassStates | undefined, home: Home) {
  const all = home.devices.filter(isDetector);
  return all.map((detector) => {
    const words = wordsOf(detector), says = readDetector(hass, detector);
    // Whoever hears of danger, or of a detector that is silent, has to know where to go. One that is clear only needs it to be told from others.
    const isOne = all.filter(({ kind }) => kind === detector.kind).length === 1;
    const place = detector.room && !(isOne && says === 'clear') ? ` · ${detector.room.name}` : '';
    return {
      detector, says, name: words.name + place, text: words[says] + place, icon: says === 'danger' ? words.alert : words.icon, deadly: words.deadly,
    };
  });
}

/** What is deadly right now, in words and with its icon: it covers a whole screen. */
export function dangerOf(hass: HassStates | undefined, home: Home) {
  const found = detectorsOf(hass, home).filter(({ says, deadly }) => says === 'danger' && deadly);
  return found.length ? { icon: found[0]!.icon, text: found.map(({ text }) => text).join(', ') } : null;
}
