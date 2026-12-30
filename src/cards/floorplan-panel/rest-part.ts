// Photos over the whole map once nobody has touched this screen for a while, for a tablet on a wall or a shelf. Phones and computers open the
// same map, so each screen has them only when somebody has switched them on there: in the window behind the heart (status-part.ts).

import { say } from '../../core/say.ts';
import { durationText, MINUTE } from '../../core/time.ts';
import { alone, mayRest, RestingPhotos } from '../../features/photos/resting.ts';
import { needsLook } from '../../features/warnings/warnings.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';

/** Where this browser remembers it. */
const CHOSEN = 'home-cards-photos-here';

export class RestPart {
  card: HomeMap;
  photos: RestingPhotos;
  /** Where nothing can be kept, it counts until the page is loaded again. */
  private chosen = false;

  constructor(card: HomeMap) {
    this.card = card;
    this.photos = new RestingPhotos(card, {
      photos: () => (this.here ? card.home.photos : undefined),
      // The window behind the heart may hold settings that nobody has saved yet.
      may: (hass) => !card.status.isOpen && mayRest(hass, card.home, needsLook(hass, card.home)),
      changed: () => this.draw(),
    });
    try { this.chosen = localStorage.getItem(CHOSEN) === 'on'; } catch { /* Storage may be forbidden. */ }
  }

  /** This screen shows them. */
  get here() { return this.chosen; }

  toggle() {
    this.chosen = !this.chosen;
    try {
      if (this.chosen) localStorage.setItem(CHOSEN, 'on');
      else localStorage.removeItem(CHOSEN);
    } catch { /* full or forbidden */ }
  }

  /** Goes with every update: what needs the screen may be nothing that the map shows. */
  draw() {
    this.photos.update();
    this.card.classList.toggle('resting', this.photos.on);
    this.card.fill('photos', this.photos.html());
  }

  /** The switch, in a home that has photos. */
  switchHtml() {
    const { here, card: { hass, home } } = this;
    if (!home.photos) return '';
    const when = here && !alone(hass, home) ? say('Not while guest mode is on')
      : say('After {time} without a touch', { time: durationText(home.photos.minutes * MINUTE) });
    return html`<button class="li to-photos" data-status="photos" role="switch" aria-checked=${here}>${haIcon('mdi:image-multiple-outline')}<span>${
      say('Photos on this screen')}<small>${when}</small></span>${haIcon(`mdi:toggle-switch${here ? '' : '-off-outline'}`)}</button>`;
  }
}
