// Derive the next form and its return path before staging changes resets the previous form.
import type { Action } from './action.ts';

export function navigation(action: Action, input: DOMStringMap, inRooms: boolean, roomTopic?: string) {
  const { a } = action;
  const child = a === 'room' || a === 'order';
  const target: DOMStringMap = { ...input, a };
  if (inRooms && a === 'room' && roomTopic) target.topic = roomTopic;
  return {
    target,
    active: child ? 'rooms' : a,
    fromRooms: inRooms && child,
    first: action.kind === 'launch' ? action.first : [],
    list: input.n ? { do: input.swap ? 'swap' : 'reveal', n: input.n } : undefined,
    floor: a === 'plan' && input.level && Number(input.level) > 0 ? { do: 'floor', floor: input.level } : undefined,
  };
}
