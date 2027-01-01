// Photos over a whole screen once nobody has touched it for a while. As soon as somebody does, or something in the home needs the screen,
// what was there is back. The card says which photos, and whether it may rest.

import { stateOf } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import { say } from '../../core/say.ts';
import { clock, MINUTE } from '../../core/time.ts';
import { filmOn, filmSetup } from '../../devices/player/film.ts';
import { readPlayer } from '../../devices/player/player.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { outsideNow } from '../../devices/weather.ts';
import { mainPlayer } from '../../home/home.ts';
import type { Home } from '../../home/home.ts';
import { clockHtml } from '../../ui/clock.ts';
import { html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { BOTTOM_EDGE } from '../../ui/styles.ts';
import { Slideshow, slidesCss, slidesHtml } from './slideshow.ts';

/** Everything that says somebody is there. A drag has no click. */
const TOUCHES = ['pointerdown', 'pointerup', 'pointercancel', 'keydown', 'click'];
/** A tap is over by then, with its click. */
const TAP = 400;

/** Photos are for who lives there. While Home Assistant doesn't know whether there are guests, there may be. */
export const alone = (hass: PlayerHass | undefined, { guestMode }: Pick<Home, 'guestMode'>) => !guestMode || stateOf(hass, guestMode) === 'off';

/** Nothing in the home needs the screen: no music, no film, and nothing that needs a look (`warned`), except for a reminder. And no guests. */
export const mayRest = (hass: PlayerHass, home: Home, warned: boolean) => !warned && alone(hass, home)
  && !filmOn(hass, filmSetup(home)) && !readPlayer(hass, mainPlayer(home)?.entity).playing;

type Card = HTMLElement & { home: Home; hass: (PlayerHass & HassWebSocket) | undefined };
interface Screen {
  /** The photos of this screen, if it has any. */
  photos(): Home['photos'];
  /** Nothing needs it now. */
  may(hass: PlayerHass): boolean;
  /** Runs with each new photo, every minute with the time, and when what was there is back. */
  changed(): void;
}

export class RestingPhotos {
  private slides: Slideshow;
  private card: Card;
  private screen: Screen;
  /** Nobody has touched it for long enough. */
  private rests = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private minute: ReturnType<typeof setTimeout> | undefined;

  constructor(card: Card, screen: Screen) {
    this.card = card;
    this.screen = screen;
    this.slides = new Slideshow(card, () => {
      this.tick();
      screen.changed();
    });
  }

  /** A photo is over the screen. */
  get on() { return this.slides.on; }

  start() {
    for (const type of TOUCHES) window.addEventListener(type, this.touched, true);
    this.wait();
  }

  stop() {
    for (const type of TOUCHES) window.removeEventListener(type, this.touched, true);
    clearTimeout(this.timer);
    this.end();
  }

  /** Goes with every update, before it is drawn. */
  update() {
    const { hass } = this.card, photos = this.screen.photos();
    if (!this.rests || !hass) return this.slides.stop();
    if (photos && this.screen.may(hass)) this.slides.run(hass, photos.folder);
    else this.slides.stop();
  }

  private end() {
    clearTimeout(this.minute);
    this.rests = false;
    this.slides.stop();
  }

  /** From now on nobody touches it, as far as anybody knows. */
  private wait() {
    clearTimeout(this.timer);
    this.end();
    const photos = this.screen.photos();
    if (!photos) return;
    this.timer = setTimeout(() => {
      this.rests = true;
      this.update();
    }, photos.minutes * MINUTE);
  }

  private wake() {
    this.wait();
    this.screen.changed();
  }

  /** The time on the photo. */
  private tick() {
    clearTimeout(this.minute);
    if (this.on) this.minute = setTimeout(() => {
      this.tick();
      this.screen.changed();
    }, MINUTE - Date.now() % MINUTE);
  }

  private touched = (ev: Event) => {
    if (!this.on) return this.wait();
    const here = ev.composedPath().includes(this.card);
    // The tap that takes the photo away does nothing else, and so it has to be over first: its click would press what is below.
    if (here && (ev.type === 'click' || ev.type === 'keydown')) {
      ev.preventDefault();
      ev.stopImmediatePropagation();
    }
    if (ev.type === 'click' || ev.type === 'keydown') return this.wake();
    if (ev.type === 'pointerdown') return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.wake(), TAP);
  };

  /** The photo with the time and what it is like outside, or nothing. All of it is one button. */
  html() {
    const { hass, home } = this.card;
    if (!this.on) return nothing;
    const { time, date } = clock(home), outside = outsideNow(hass, home);
    return html`<button class="photos" aria-label=${say('Close the photos')}>${slidesHtml(this.slides)}
      <span class="over-photo"><b>${clockHtml(time)}</b><span>${date}</span>${
        outside ? html`<span>${haIcon(outside.icon)}${outside.text}</span>` : ''}</span></button>`;
  }
}

/** Its sizes go by the screen, which may be a small panel or a large tablet. A shade below the time keeps it readable on any photo. */
export const restingCss = `
  ${slidesCss}
  @keyframes photos{from{opacity:0}}
  .photos{position:absolute;inset:0;z-index:25;width:100%;overflow:hidden;border-radius:0;background:#000;color:#fff;container-type:size;animation:photos 1.6s}
  .over-photo{position:absolute;z-index:2;inset:auto 0 0;display:flex;flex-wrap:wrap;align-items:baseline;gap:0 4cqmin;
    padding:12cqmin 4cqmin calc(3cqmin + ${BOTTOM_EDGE});text-align:left;font-size:max(14px,4.4cqmin);line-height:1.4;
    background:linear-gradient(transparent,rgba(0,0,0,.62) 38%,rgba(0,0,0,.78));text-shadow:0 1px 3px rgba(0,0,0,.6)}
  .over-photo b{font-size:max(36px,13cqmin);font-weight:300;line-height:1.1}
  .over-photo small{font-size:.4em;font-weight:400}
  .over-photo ha-icon{--mdc-icon-size:1.2em;vertical-align:-.2em;margin-right:.2em}
  @media(prefers-reduced-motion:reduce){.photos{animation:none}}
`;
