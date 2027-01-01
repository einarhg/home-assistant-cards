import { spoken } from '../../core/say.ts';
import { defineMusicLibrary } from './browser.ts';
import type { LibraryHass, PlayerModule } from '../../devices/player/types.ts';
import { BOTTOM_EDGE, TOP_EDGE } from '../../ui/styles.ts';

/**
 * Opens the music library window (<home-music-library>, browser.ts) over the page, for player `playerId`.
 * It closes on Escape, a tap outside it, its close button, or when something starts playing;
 * then `onClose` runs.
 * Returns { setHass(hass), close() }.
 */
export function openLibrary(
  card: { shadowRoot: ShadowRoot }, hass: LibraryHass | undefined,
  playerId: string, library: PlayerModule, onClose: () => void, { inline = false } = {},
) {
  defineMusicLibrary();
  const browser = document.createElement('home-music-library');
  const backdrop = inline ? browser : wrap(browser);
  let closed = false;
  const onKey = (ev: KeyboardEvent) => {
    if (ev.key === 'Escape') close();
  };
  function close() {
    if (closed) return;
    closed = true;
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    onClose();
  }
  browser.addEventListener('library-close', close);
  browser.addEventListener('library-played', close);
  document.addEventListener('keydown', onKey);
  browser.lang = spoken();
  browser.toggleAttribute('still', card.shadowRoot.host.hasAttribute('still'));
  browser.entity = playerId;
  browser.library = library;
  if (!inline) backdrop.addEventListener('click', (ev) => {
    if (ev.target === backdrop) close();
  });
  (inline ? card.shadowRoot : document.body).appendChild(backdrop);
  browser.hass = hass;
  return { setHass(h: LibraryHass | undefined) { browser.hass = h; }, close };
}

/** The library over a page, without a frame. Give it an `entity`, a `library` and `hass`, and `recent` when you have it. */
export function libraryElement() {
  defineMusicLibrary();
  const library = document.createElement('home-music-library');
  library.setAttribute('embedded', '');
  return library;
}

function wrap(browser: HTMLElement) {
  const backdrop = document.createElement('div');
  backdrop.setAttribute('style', [
    'position:fixed;inset:0;z-index:9000;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center',
    `box-sizing:border-box;padding:${TOP_EDGE} 0 ${BOTTOM_EDGE}`,
    '-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px)',
  ].join(';'));
  const box = document.createElement('div');
  box.setAttribute('style', [
    'position:relative;width:min(100vw,680px);height:min(100%,820px);border-radius:min(22px,3vmin);overflow:hidden',
    'box-shadow:0 20px 60px rgba(0,0,0,.5)',
  ].join(';'));
  browser.style.setProperty('--u', 'min(1vmin,5.2px)');
  box.appendChild(browser);
  backdrop.appendChild(box);
  return backdrop;
}
