// One photo after the other, in no order, and none twice before all of them were there. It goes on until it is stopped.

import { viewerScope } from '../../core/ha.ts';
import { KeptList } from '../../core/kept-list.ts';
import type { MediaItem } from '../../core/media.ts';
import { MINUTE } from '../../core/time.ts';
import { openFolder, photoUrl } from '../../devices/photos/index.ts';
import type { PhotoHass } from '../../devices/photos/index.ts';
import { html } from '../../ui/html.ts';

/** So long each of them shows. */
const EACH = MINUTE;
/** A photo that loses less than this at its edges fills the screen. Any other, such as a tall one, shows whole. */
const CUT = 0.3;

interface Slide { id: string; image: HTMLImageElement; fills: boolean }

/** Loaded, and ready to show at once. */
async function load(hass: PhotoHass, photo: MediaItem, current: () => boolean) {
  const url = await photoUrl(hass, photo);
  if (!current()) return;
  const image = new Image();
  image.alt = '';
  image.draggable = false;
  image.src = url;
  await image.decode();
  return image;
}

export class Slideshow {
  /** Two places, so that a photo comes up over the one before it. No more are kept: a panel on a wall runs for months. */
  slides: [Slide?, Slide?] = [];
  /** Which of them shows. */
  top: 0 | 1 = 0;
  private list: KeptList<MediaItem>;
  private changed: () => void;
  private frame: HTMLElement;
  private hass: PhotoHass | undefined;
  private seen = new Set<string>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running = false;
  private turning = false;
  private failed = 0;
  private revision = 0;
  private connection: unknown;
  private viewer = '';
  private folder = '';

  /** `changed` runs with each new photo, and when there is none any more. `frame`: what they are shown in. */
  constructor(frame: HTMLElement, changed: () => void) {
    this.frame = frame;
    this.changed = changed;
    this.list = new KeptList(() => this.answered(), { keep: 30 * MINUTE });
  }

  /** A photo is there. */
  get on() { return !!this.slides[this.top]; }

  /** Goes with every update while photos should show. */
  run(hass: PhotoHass & { connection?: unknown }, folder: string) {
    const connection = hass.connection ?? hass.callWS, viewer = viewerScope(hass);
    if (connection !== this.connection || viewer !== this.viewer || folder !== this.folder) {
      this.stop();
      this.list.reset();
      this.seen.clear();
      this.connection = connection;
      this.viewer = viewer;
      this.folder = folder;
    }
    this.hass = hass;
    this.running = true;
    this.list.connect([connection, viewer, folder], () => openFolder(hass, folder).then(({ photos }) => photos));
    this.begin();
  }

  /** Which photos there are, and which of them were there, stays for the next time with the same viewer and folder. */
  stop() {
    if (!this.running) return;
    this.revision++;
    this.running = this.turning = false;
    clearTimeout(this.timer);
    this.slides = [];
    this.failed = 0;
  }

  private answered() {
    if (this.list.items.length) return this.begin();
    if (!this.on) return;
    this.stop();
    this.changed();
  }

  private begin() {
    if (this.running && !this.turning && this.list.items.length) void this.turn();
  }

  private next() {
    const fresh = () => this.list.items.filter(({ media_content_id: id }) => !this.seen.has(id));
    let left = fresh();
    if (!left.length) {
      // All of them were there. The last one isn't the first of the next round, unless it is the only one.
      const last = this.slides[this.top]?.id;
      this.seen = new Set(last && this.list.items.length > 1 ? [last] : []);
      left = fresh();
    }
    const photo = left[Math.floor(Math.random() * left.length)];
    if (photo) this.seen.add(photo.media_content_id);
    return photo;
  }

  private async turn() {
    const { revision } = this;
    this.turning = true;
    let wait = EACH;
    // A page that nobody sees loads nothing.
    const photo = document.hidden ? undefined : this.next();
    if (photo && photo.media_content_id !== this.slides[this.top]?.id) {
      try {
        const image = await load(this.hass!, photo, () => revision === this.revision);
        if (!image || revision !== this.revision) return;
        this.put(photo.media_content_id, image);
        this.failed = 0;
      } catch {
        if (revision !== this.revision) return;
        // It is gone, or no browser shows its kind. The next one may be fine, or none while the server is away.
        wait = Math.min(EACH, 1000 * 2 ** this.failed++);
      }
    }
    if (revision === this.revision) this.timer = setTimeout(() => void this.turn(), wait);
  }

  private put(id: string, image: HTMLImageElement) {
    const { clientWidth, clientHeight } = this.frame, screen = clientWidth / clientHeight, own = image.naturalWidth / image.naturalHeight;
    if (this.on) this.top = this.top ? 0 : 1;
    this.slides[this.top] = { id, image, fills: Math.min(own / screen, screen / own) > 1 - CUT };
    this.changed();
  }
}

export const slidesHtml = ({ slides, top }: Pick<Slideshow, 'slides' | 'top'>) => html`${[0, 1].map((n) => {
  const slide = slides[n];
  return html`<span class="photo${n === top ? ' on' : ''}${slide?.fills ? ' fills' : ''}">${slide?.image ?? ''}</span>`;
})}`;

/** The new one comes up over the old one, which stays until then. Heads are above the middle, so more is cut off below it. */
export const slidesCss = `
  .photo{position:absolute;inset:0;background:#000;opacity:0;transition:opacity 0s 1.6s}
  .photo.on{z-index:1;opacity:1;transition:opacity 1.6s}
  .photo img{display:block;width:100%;height:100%;object-fit:contain}
  .photo.fills img{object-fit:cover;object-position:50% 30%}
  @media(prefers-reduced-motion:reduce){.photo,.photo.on{transition:none}}
`;
