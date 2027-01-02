import { viewerScope } from '../../core/ha.ts';
import type { MediaItem } from '../../core/media.ts';
import { MINUTE } from '../../core/time.ts';
import type { Folder, LibraryHass, PlayerModule } from '../../devices/player/types.ts';

const key = ({ id, type }: Folder) => JSON.stringify([type, id]);

function musicOwner(hass?: LibraryHass, player?: string, library?: PlayerModule) {
  const connection = hass && 'connection' in hass ? hass.connection : hass?.callWS;
  return [connection, viewerScope(hass), player, library];
}

/** One window for one owner. Dropping the window also isolates late answers. */
export class MusicFolders {
  private owner: readonly unknown[];

  constructor(hass?: LibraryHass, player?: string, library?: PlayerModule) {
    this.owner = musicOwner(hass, player, library);
  }

  matches(hass?: LibraryHass, player?: string, library?: PlayerModule) {
    return musicOwner(hass, player, library).every((part, index) => part === this.owner[index]);
  }

  private folders = new Map<string, { items?: MediaItem[]; pending?: Promise<MediaItem[]>; at: number }>();

  get(folder: Folder) { return this.folders.get(key(folder))?.items; }
  set(folder: Folder, items: MediaItem[]) { this.folders.set(key(folder), { items, at: Date.now() }); }
  delete(folder: Folder) { this.folders.delete(key(folder)); }

  async browse(folder: Folder, library: PlayerModule | undefined, hass: LibraryHass | undefined, player: string) {
    if (!library) return [];
    const id = key(folder), saved = this.folders.get(id);
    if (saved && Date.now() - saved.at < 5 * MINUTE) return saved.items ?? saved.pending ?? [];
    if (!saved && this.folders.size >= 64) {
      for (const oldest of this.folders.keys()) {
        if (library.folders.some(tab => key(tab) === oldest)) continue;
        this.folders.delete(oldest);
        break;
      }
    }
    const pending = folder.id === 'recent' ? library.recent(hass, player) : library.open(hass, player, folder);
    const entry = { pending, at: Date.now() };
    this.folders.set(id, entry);
    try {
      const items = await pending;
      if (this.folders.get(id) === entry) this.set(folder, items);
      return items;
    } catch (error) {
      if (this.folders.get(id) === entry) this.delete(folder);
      throw error;
    }
  }
}
