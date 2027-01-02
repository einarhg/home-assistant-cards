// Who may still start something on a player. A start can take a while, such as when Shuffle is set first. What is picked after it takes its place,
// also when the window that it came from is closed.

import type { MediaItem } from '../../core/media.ts';
import { shuffleCall } from '../../devices/player/player.ts';
import type { LibraryHass, PlayerModule } from '../../devices/player/types.ts';
import { homeStore } from '../../home/store.ts';

const newest = new Map<string, object>();
/** What was sent to a player last and has no answer yet, and for which home. */
const last = new Map<string, { signal: AbortSignal; done: Promise<unknown> }>();

/**
 * Something else is to play on this player, or the music leaves it. Returns whether that still counts: nothing newer, and the same viewer and home.
 * A card that still has a connection that is gone takes no turn, and leaves that of the others alone.
 */
export function takeTurn(player: string, hass: Parameters<typeof homeStore.isRetired>[0]) {
  if (homeStore.isRetired(hass)) return () => false;
  const turn = {}, signal = homeStore.operationSignal;
  newest.set(player, turn);
  return () => newest.get(player) === turn && !signal.aborted;
}

interface Start { hass: LibraryHass; library: PlayerModule; player: string; item: MediaItem; add: boolean; shuffle?: boolean | undefined }
/**
 * Plays something, or adds it to the queue. What is added waits for what was tapped before it, and goes with the queue that something newer
 * replaces. `mine`: whoever asked is still the same. `wanted`: whether it still counts.
 */
export function send({ hass, library, player, item, add, shuffle }: Start, mine: () => boolean) {
  if (homeStore.isRetired(hass)) return { sent: Promise.resolve(), wanted: () => false };
  const signal = homeStore.operationSignal, queue = newest.get(player), before = last.get(player);
  const isNewest = !add ? takeTurn(player, hass) : () => newest.get(player) === queue && !signal.aborted;
  const wanted = () => !homeStore.isRetired(hass) && isNewest() && mine();
  const start = async () => {
    if (shuffle != null && wanted()) await Promise.resolve(hass.callService?.(...shuffleCall(player, shuffle))).catch(() => {});
    if (wanted()) await hass.callService?.(...library.play(player, item, add));
  };
  const sent = add && before?.signal === signal ? before.done.then(start) : start();
  if (wanted()) {
    const done = sent.catch(() => {}), entry = { signal, done };
    last.set(player, entry);
    void done.then(() => { if (last.get(player) === entry) last.delete(player); });
  }
  return { sent, wanted };
}
