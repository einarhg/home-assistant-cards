// What can be asked of an appliance now, the same on every card. A module says how each command is sent, and this whether it is a good
// moment for it: nobody may cut the power of a machine that washes, or start one of which nobody knows what it does.

import { stateOf } from '../../core/ha.ts';
import type { Call } from '../facts.ts';
import type { Appliance, ApplianceModule, ApplianceState, Hass } from './types.ts';

export type Press = 'power' | 'start' | 'pause' | 'stop';
export interface Offer {
  call: Call;
  /** The same in one line: a second tap only confirms what the first one meant. */
  does: string;
  /** It takes a second tap. */
  twice: boolean;
  /** What it goes to is away, so it does nothing now. */
  away: boolean;
  /** Of the power: what a tap makes of it. */
  to?: 'on' | 'off' | undefined;
}

/** What a command goes to is away, so it does nothing now. A button that was never pressed is "unknown", and works. */
const isAway = (hass: Hass, [, , { entity_id: id }]: Call) => stateOf(hass, String(id)) === 'unavailable';

type Phase = 'off' | 'ready' | 'running' | 'paused' | 'scheduled' | 'attention' | 'error' | 'unclear' | 'offline';
/** With one tap, or two. What isn't here can't be asked for then. */
const WHEN: Readonly<Record<Phase, Partial<Record<Press, 1 | 2>>>> = {
  off: { power: 1 },
  ready: { power: 1, start: 1, stop: 2 },
  running: { pause: 1, stop: 2 },
  paused: { start: 1, stop: 2 },
  scheduled: { pause: 1, stop: 2 },
  attention: { start: 2, pause: 1, stop: 2 },
  error: { power: 2, stop: 2 },
  unclear: { start: 2, stop: 2 },
  offline: {},
};

function phaseOf(s: ApplianceState): Phase {
  const underWay = s.running ? 'running' : s.paused ? 'paused' : s.scheduled ? 'scheduled' : s.attention ? 'attention' : undefined;
  // Off and washing at once can't be: then nobody knows.
  if (s.off) return underWay ? 'offline' : 'off';
  if (s.offline) return 'offline';
  return s.error ? 'error' : underWay ?? (s.finished ? 'ready' : s.says ? 'unclear' : 'ready');
}

/** The switch does what its button says, also when somebody else was faster: "toggle" would do the opposite then. */
function powerCall(hass: Hass, call: Call, off: boolean): Pick<Offer, 'call' | 'to'> | undefined {
  const [domain, service, data] = call;
  if (service !== 'toggle') return { call, to: off ? 'on' : 'off' };
  const now = stateOf(hass, String(data.entity_id));
  const to = now === 'on' ? 'off' : now === 'off' || off ? 'on' : undefined;
  return to && { call: [domain, `turn_${to}`, data], to };
}

/** What a button sends now, or nothing: then it doesn't show, and a tap on one that was drawn before does nothing. */
export function offerFrom(module: ApplianceModule, hass: Hass, appliance: Appliance, press: Press): Offer | undefined {
  const state = module.read(hass, appliance);
  const taps = WHEN[phaseOf(state)][press];
  const sent = taps && module.call(hass, appliance, { do: press });
  if (!sent) return undefined;
  const what = press === 'power' ? powerCall(hass, sent, state.off) : { call: sent };
  // One that only its power use tells about may soak or wait with hardly any: off, and yet at work.
  const soaks = state.off && what?.to === 'off';
  const does = what && `${what.call[0]}.${what.call[1]} ${String(what.call[2].entity_id ?? '')}`;
  return what && { ...what, does: does!, twice: taps === 2 || soaks, away: isAway(hass, what.call) };
}
