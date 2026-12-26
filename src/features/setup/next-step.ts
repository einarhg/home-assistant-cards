// What to do after a room was saved: the settings alone show nothing. It names a card that has something for this room, or says what is missing.

import { say } from '../../core/say.ts';
import type { Word } from '../../core/languages.ts';
import type { Home } from '../../home/home.ts';

/** A card to put on a dashboard, by the name it has in Home Assistant's list of cards. */
export interface NextCard { tag: string; name: Word }

export function nextStep(home: Home, id: string): { card?: NextCard; text: string } | undefined {
  const room = home.rooms.find((one) => one.id === id);
  if (!room) return undefined;
  const { name } = room;
  if (home.floors.length) {
    if (home.floors.some(({ rooms }) => rooms.some((one) => one.id === id))) return undefined;
    return { text: say('{name} is in the lists of the cards now, but not on the map yet. An LLM can draw it on the floor plan.', { name }) };
  }
  const card: NextCard | undefined = room.light ? { tag: 'fancy-rooms-card', name: 'Fancy room tiles' }
    : room.climate ? { tag: 'fancy-climate-card', name: 'Fancy climate dials' } : undefined;
  if (card) return { card, text: say('To see {name}, add this card to a dashboard:', { name }) };
  return {
    text: say('No small card shows {name}: it has no light and no thermostat. A floor plan shows its sensors, and an LLM can draw one with you.', { name }),
  };
}
