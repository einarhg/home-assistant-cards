// The posters of the shelf, made small once and kept in this browser: Home Assistant has each of them only in full size, up to some megabytes.
// The last list is beside them, so the menu has all of it at once when it opens.

import { fields } from '../../core/ha.ts';
import type { HassPictures } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { mediaItems } from '../../core/media.ts';
import { localPicture, signedUrl } from '../../core/signed.ts';
import type { ShelfItem } from '../../devices/player/types.ts';

/** Where the browser keeps them. */
const KEPT = 'home-cards-shelf';
/** For so many seconds an address works. It is asked for just before the picture is loaded. */
const EXPIRES = 300;
/** As wide as they are drawn on a sharp screen: a still of an episode, and a poster. */
const WIDE = 360, TALL = 240;

/** `of`: whose shelf it is. */
interface Kept { of: string; at: number; items: ShelfItem[]; pictures: Record<string, string> }

/** A picture that Home Assistant itself has. Any other shows as the module gives it: an address, or the picture itself. */
const isOwn = ({ thumbnail }: ShelfItem) => localPicture(thumbnail);
const OTHER = /^(https?:\/\/|data:image\/|blob:)/i;

async function small(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  const { naturalWidth: w, naturalHeight: h } = image, width = Math.min(w, w > h ? WIDE : TALL);
  const canvas = Object.assign(document.createElement('canvas'), { width, height: Math.round(h * width / w) });
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export class Posters {
  private kept: Kept | undefined;
  private making = 0;
  private listeners = new Set<() => void>();
  private shrink: (url: string) => Promise<string>;

  constructor(shrink = small) {
    this.shrink = shrink;
  }

  /** `changed` runs with each new picture. Returns what ends that. */
  listen(changed: () => void) {
    this.listeners.add(changed);
    return () => { this.listeners.delete(changed); };
  }

  /** Forget pictures and pending conversions when the viewer or shelf changes. */
  clear() {
    this.making++;
    this.kept = undefined;
  }

  /** The list from last time, of the same shelf. */
  recall(of: string): Pick<Kept, 'items' | 'at'> | undefined {
    if (!of) return undefined;
    if (!this.kept) {
      try {
        const { version, of: whose, at, items, pictures } = fields(JSON.parse(localStorage.getItem(KEPT) ?? 'null'));
        if (version !== 2) {
          localStorage.removeItem(KEPT); // legacy shelf without a viewer
          return undefined;
        }
        if (whose !== of || typeof at !== 'number' || !Number.isFinite(at) || at < 0 || at > Date.now()) return;
        const list = mediaItems(items);
        if (!Array.isArray(items) || list.length !== items.length || list.some(item => item.thumbnail && !isOwn(item))) return;
        const ids = new Set(list.map(item => item.media_content_id));
        const copies: Record<string, string> = {};
        for (const [id, picture] of Object.entries(fields(pictures))) {
          if (ids.has(id) && typeof picture === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(picture)) copies[id] = picture;
        }
        this.kept = { of, at, items: list, pictures: copies };
      } catch { return undefined; } // nothing kept, or storage is forbidden
    }
    return this.kept.of === of ? this.kept : undefined;
  }

  /** A new list. Its pictures are made one after the other: a wall panel has little memory. */
  async take(hass: HassWebSocket & HassPictures, of: string, items: ShelfItem[], at = Date.now()) {
    const run = ++this.making, had = this.recall(of) ? this.kept!.pictures : {};
    const pictures = Object.fromEntries(items.flatMap(({ media_content_id: id }) => (had[id] ? [[id, had[id]]] : [])));
    // An address from somewhere else may have a key in it, which is nothing to keep.
    this.kept = { of, at, items: items.map((item) => (isOwn(item) ? item : { ...item, thumbnail: null })), pictures };
    this.save();
    for (const item of items) {
      if (run !== this.making) return;
      const { media_content_id: id, thumbnail } = item;
      if (!isOwn(item) || pictures[id]) continue;
      try {
        const url = await signedUrl(hass, thumbnail!, EXPIRES);
        if (run !== this.making) return;
        const picture = await this.shrink(url);
        if (run !== this.making) return;
        pictures[id] = picture;
      } catch {
        if (run !== this.making) return;
        continue; // its title shows
      }
      this.save();
      for (const changed of [...this.listeners]) changed();
    }
  }

  /** What to show for it now, if there is a picture. */
  of(item: ShelfItem, of = this.kept?.of) {
    if (!isOwn(item)) return item.thumbnail && OTHER.test(item.thumbnail) ? item.thumbnail : undefined;
    return this.kept?.of === of ? this.kept?.pictures[item.media_content_id] : undefined;
  }

  private save() {
    if (!this.kept?.of) return;
    try { localStorage.setItem(KEPT, JSON.stringify({ version: 2, ...this.kept })); } catch { /* full or forbidden */ }
  }
}
export const posters = new Posters();
