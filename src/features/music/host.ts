// Opens a player's library for a card, and keeps it up to date while it is open.

import { mainPlayer, devicesOf } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { libraryOf } from '../../devices/player/index.ts';
import type { LibraryHass } from '../../devices/player/types.ts';
import { openLibrary } from './library.ts';

interface Host {
  readonly home: Home;
  readonly shadowRoot: ShadowRoot;
  hass: LibraryHass | undefined;
}

export class LibraryHost {
  private window: ReturnType<typeof openLibrary> | null = null;
  private card: Host;
  private options: { inline?: boolean; onClose?(): void };

  constructor(card: Host, options: { inline?: boolean; onClose?(): void } = {}) {
    this.card = card;
    this.options = options;
  }

  get isOpen() { return !!this.window; }

  /** Opens the library for media player `id`. False when there is none behind it. */
  open(id: string) {
    const { home, hass } = this.card;
    const player = devicesOf(home, 'player').find((p) => p.entity === id) ?? mainPlayer(home);
    const library = libraryOf(player);
    if (!library) return false;
    this.window ??= openLibrary(this.card, hass, id, library, () => {
      this.window = null;
      this.options.onClose?.();
    }, { inline: !!this.options.inline });
    return true;
  }

  update() { this.window?.setHass(this.card.hass); }
  close() { this.window?.close(); }
}
