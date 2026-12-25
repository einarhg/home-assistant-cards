import { raw } from '../../ui/html.ts';

/** The drawing inside each button icon (a 24×24 viewBox). Parts with class "f" are filled. */
export const ICON_PATHS = {
  stop: '<rect class="f" x="5" y="5" width="14" height="14" rx="2"/>',
  prev: '<path class="f" d="M18 19 9 12l9-7v14Z"/><path d="M6 5v14"/>',
  play: '<path class="f" d="M8.5 5.5v13a1 1 0 0 0 1.5.86l10.2-6.5a1 1 0 0 0 0-1.72L10 4.64a1 1 0 0 0-1.5.86Z"/>',
  pause: '<rect class="f" x="6.5" y="5" width="3.6" height="14" rx="1.2"/><rect class="f" x="13.9" y="5" width="3.6" height="14" rx="1.2"/>',
  next: '<path class="f" d="m6 5 9 7-9 7V5Z"/><path d="M18 5v14"/>',
  muted: '<path class="f" d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="m16 9 6 6M22 9l-6 6"/>',
  sound: '<path class="f" d="M11 5 6 9H3v6h3l5 4V5Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/>',
  shuffle: '<path d="M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/>',
  repeat: '<path d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3"/>',
  repeatOne: '<path d="m17 2 4 4-4 4M3 11v-1a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v1a4 4 0 0 1-4 4H3M11 10h1v4"/>',
  library: '<path d="M3 6h13M3 12h9M3 18h9M21 15V6"/><circle cx="18.5" cy="16.5" r="2.5"/>',
  power: '<path d="M12 3v8"/><path d="M6.4 6.6a8 8 0 1 0 11.2 0"/>',
};

/** Button icons (CSS: musicCss.icons). */
export const ICONS = Object.fromEntries(Object.entries(ICON_PATHS)
  .map(([name, drawing]) => [name, raw(`<svg class="mi" viewBox="0 0 24 24" aria-hidden="true">${drawing}</svg>`)]));
