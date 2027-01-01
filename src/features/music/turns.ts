// Who may still start something on a player. A start can take a while, such as when Shuffle is set first. What is picked after it takes its place,
// also when the window that it came from is closed.

import type { MediaItem } from '../../core/media.ts';
import { shuffleCall } from '../../devices/player/player.ts';
import type { LibraryHass, PlayerModule } from '../../devices/player/types.ts';
import { homeStore } from '../../home/store.ts';

const newest = new Map<string, object>();

/** Something else is to play on this player, or the music leaves it. Returns whether that still counts: nothing newer, and the same viewer and home. */
export function takeTurn(player: string) {
  const turn = {}, signal = homeStore.operationSignal;
  newest.set(player, turn);
  return () => newest.get(player) === turn && !signal.aborted;
}

interface Start { hass: LibraryHass; library: PlayerModule; player: string; item: MediaItem; add: boolean; shuffle?: boolean | undefined }
/** Plays something, or adds it to the queue, which keeps the order of the taps. `mine`: whoever asked is still the same. `wanted`: whether it still counts. */
export function send({ hass, library, player, item, add, shuffle }: Start, mine: () => boolean) {
  const isNewest = add ? () => true : takeTurn(player), wanted = () => isNewest() && mine();
  const order = shuffle == null ? undefined : hass.callService?.(...shuffleCall(player, shuffle));
  const sent = Promise.resolve(order).catch(() => {}).then(() => (wanted() ? hass.callService?.(...library.play(player, item, add)) : undefined));
  return { sent, wanted };
}
