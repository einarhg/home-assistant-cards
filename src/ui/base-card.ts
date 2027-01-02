// Base class for all dashboard cards. It does the plumbing every card needs, so a card
// file only says what to show and what its buttons do.
//
// It hands the card its home (home/store.ts): `this.home`. A card draws only once the home is there, and starts over
// when the settings change. Until then it says what is missing.
//
// A card provides:
//   get defaults()         the card's own few options; what the dashboard sets is merged over them
//   static styles          the card's CSS (one string)
//   render()               returns the body, a template (ui/html.ts). Or nothing, when the card draws into its shadow root itself
//   onAction(data, el)     a click on an element with data-a="..."; `data` is its dataset
// and may provide:
//   signature(hass)        a string that changes whenever the card must be drawn again. Without one it is on every update of any entity.
//                          What it takes from the card itself, and not from `hass`, needs a redraw() when that changes
//   reset()                forgets everything of the settings before: other options, or another home
//   start(), stop(leaving) the card is on the page with its settings, or no longer: timers, listeners, subscriptions
//   actionKey (static)     use a different data attribute for actions
//   worksWithoutHome       (static) draw also when there are no settings; `this.home` must then not be used
//   shouldUpdate(hass)     false while a drag or popup must keep its DOM
//   unsaved                true while loading the page again would lose what somebody made (ui/self-update.ts)
//   afterRender()          runs after each redraw
//   quietUpdate()          runs on HA updates that didn't change the signature
//   getCardSize()
//
// Cards redraw only when their signature changes, not on every HA update, and work that out again only when something that it reads is
// different. A drawing keeps the page as it is but for what changed.

import { keepBeat } from './beat.ts';
import { tellFailure } from './failure.ts';
import { draw, html } from './html.ts';
import type { Html } from './html.ts';
import { clearOfWaiting } from './confirm-tap.ts';
import { bindPressFeedback, bindPressKeys } from './press.ts';
import { selfUpdate } from './self-update.ts';
import { callService, stateObj } from '../core/ha.ts';
import { Reads } from '../core/reads.ts';
import type { HassServices, HassStates, ServiceData } from '../core/ha.ts';
import { homeStore } from '../home/store.ts';
import type { SettingsHass } from '../home/store.ts';
import { unknownOption } from '../home/home.ts';
import type { Home, Kind } from '../home/home.ts';
import { optionHtml, troubleHtml, troubleNotice } from './trouble.ts';
import type { Word } from '../core/languages.ts';
import { say, spoken } from '../core/say.ts';
import { lessMotion } from './still.ts';
import { plainGlass, stillCss, toastCss } from './styles.ts';

type CardHass = HassStates & HassServices & SettingsHass;
type ActionElement = HTMLElement | SVGElement;
/** What any card on a dashboard may be told. Plain glass blurs nothing behind it, for a screen that is too slow for that. */
interface AnyOptions { glass?: 'frosted' | 'plain' }

interface CardInfo {
  name: Word;
  description: Word;
}
declare global {
  interface Window {
    customCards?: { type: string; name: string; description?: string; preview?: boolean }[];
  }
}

/** How long a signature counts while nothing in it is different, in milliseconds. */
const RECHECK = 5000;

export abstract class BaseCard<C extends object = Record<string, unknown>, H extends CardHass = CardHass> extends HTMLElement {
  protected abstract get defaults(): C;
  protected deviceKind?: Kind;
  static styles = '';
  static actionKey = 'a';
  /** It is made for a fixed screen on a wall: what somebody chooses for their own screen is none of its business. */
  static fixedScreen = false;
  /** For a card that has something to say while there are no settings, or wrong ones. */
  static worksWithoutHome = false;

  declare readonly shadowRoot: ShadowRoot;
  /** The options as the dashboard gave them. */
  private given: Partial<C> & AnyOptions | undefined;
  private resolved: C & AnyOptions | undefined;
  /** The home there was when the card last started over. */
  private begunFor: Home | undefined;
  private leave: (() => void) | undefined;
  private endMotion: (() => void) | undefined;
  private running = false;
  get config(): C & AnyOptions {
    return this.resolved ?? this.defaults;
  }
  /** The home the settings describe. There always is one when a card draws. */
  get home(): Home {
    const { home } = homeStore;
    if (!home) throw new Error('The home is not ready');
    return home;
  }
  /** The newest states. Lights adds its own groups to them. */
  protected latest: H | undefined;
  /** The signature when the card was last drawn. */
  protected drawnAs: string | null = null;
  /** What the signature was worked out from, for which states, and when. */
  private signed: { reads: Reads<H>; hass: H; at: number } | undefined;
  private toastTimer: ReturnType<typeof setTimeout> | undefined;
  /** The next drawing starts over: for another home, or because something else changed the page, such as a drag. */
  protected anew = true;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    bindPressFeedback(this.shadowRoot);
    bindPressKeys(this.shadowRoot);
    keepBeat(this.shadowRoot);
    const selector = '[data-' + (this.constructor as typeof BaseCard).actionKey + ']';
    this.shadowRoot.addEventListener('click', (ev) => {
      const el = ev.target instanceof Element ? ev.target.closest(selector) : null;
      if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
      ev.stopPropagation();
      this.onAction(el.dataset, el);
    });
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config?: Partial<C> & AnyOptions | null) {
    this.given = config ?? {};
    this.begin();
  }

  connectedCallback() {
    selfUpdate.add(this);
    this.endMotion = lessMotion.listen(() => this.motionChanged());
    const { worksWithoutHome } = this.constructor as typeof BaseCard;
    if (!worksWithoutHome) troubleNotice.add(this);
    // A mistake in the settings leaves the home as it was: the page says so, and the cards go on.
    this.leave = homeStore.subscribe(() => {
      if (worksWithoutHome || !this.resolved || homeStore.home !== this.begunFor) this.begin();
    });
    // While it was away, a dashboard's other view say, the settings may have changed.
    if (this.resolved && homeStore.home === this.begunFor) this.setRunning(true);
    else this.begin();
  }

  disconnectedCallback() {
    selfUpdate.remove(this);
    troubleNotice.remove(this);
    this.endMotion?.();
    this.leave?.();
    this.leave = undefined;
    this.setRunning(false, true);
  }

  private setRunning(running: boolean, leaving = false) {
    if (running === this.running) return;
    this.running = running;
    if (running) this.start();
    else this.stop(leaving);
  }

  /** Starts the card over with the home and options there are now. */
  protected optionProblem(_options: Partial<C>): string | undefined { return undefined; }

  private begin() {
    try {
      this.beginCard();
    } catch (error) {
      this.resolved = undefined;
      this.failure(error);
    }
  }

  private beginCard() {
    if (!this.given) return;
    this.setRunning(false);
    this.resolved = undefined;
    this.begunFor = homeStore.home;
    this.drawnAs = null;
    this.anew = true;
    if (!homeStore.home && !(this.constructor as typeof BaseCard).worksWithoutHome) {
      draw(troubleHtml(homeStore.trouble), this.shadowRoot);
      return;
    }
    const { glass } = this.given;
    const invalid = glass && !['frosted', 'plain'].includes(glass) ? say('Set glass to frosted or plain') : this.optionProblem(this.given);
    if (invalid) {
      draw(html`<div class="trouble" role="alert">${invalid}</div>`, this.shadowRoot);
      return;
    }
    const wrong = homeStore.home && unknownOption(homeStore.home, this.given, this.deviceKind);
    if (wrong) {
      draw(optionHtml(wrong), this.shadowRoot);
      return;
    }
    this.resolved = { ...this.defaults, ...this.given };
    this.style.setProperty('--blur', glass === 'plain' ? 'none' : ''); // the cards within this one have it from here
    this.reset();
    if (this.leave) this.setRunning(true);
    if (this.latest) this.update(this.latest);
  }

  set hass(hass: H | undefined) {
    // A late update of a connection that is gone: the newer one's comes.
    if (homeStore.isRetired(hass)) return;
    this.latest = hass;
    homeStore.connect(hass);
    selfUpdate.connect(hass?.connection);
    // Before attachment there is no store listener yet. A viewer change can invalidate setConfig's home.
    if (this.resolved && this.begunFor !== homeStore.home) this.begin();
    else if (this.resolved) this.update(hass);
  }

  get hass() {
    return this.latest;
  }

  get unsaved() {
    return false;
  }

  /** Forgets everything of the settings before. The new ones are there already. */
  reset() {}

  /** The card is on the page with its settings. */
  start() {}

  /** It leaves the page (`leaving`), or its settings change and whatever waited no longer counts. */
  stop(_leaving: boolean) {}

  getCardSize() {
    return 1;
  }

  /** Draws the card again now, even if nothing in HA changed (after a click changed the card's own state). */
  redraw() {
    this.drawnAs = null;
    this.hass = this.latest;
  }

  /** Calls an HA service (see callService: HA shows a failure itself). */
  call(domain: string, service: string, data?: ServiceData) {
    const request = homeStore.isRetired(this.latest) ? Promise.resolve(false) : callService(this.latest, domain, service, data);
    const pending = setTimeout(() => {
      if (this.isConnected) this.toast(say('Waiting for Home Assistant…'));
    }, 600);
    request.then(accepted => {
      clearTimeout(pending);
      if (!accepted && this.isConnected) this.toast(say('Command failed'));
    });
    return request;
  }

  /** Only acknowledge an action once HA accepts it. HA reports failures itself. */
  async report(request: PromiseLike<boolean>, message: string) {
    if (await request) this.toast(message);
  }

  /** Shows a short message at the bottom of the screen for about two seconds. */
  toast(text: string) {
    const place = () => this.shadowRoot.querySelector<HTMLElement>('.toast');
    const el = place();
    if (!el) return;
    el.textContent = text;
    clearOfWaiting(el, this.shadowRoot);
    el.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => place()?.classList.remove('on'), 2200); // a card that started over has another one
  }

  afterRender() {}

  quietUpdate() {}

  onAction(_data: DOMStringMap, _element: ActionElement): void | Promise<void> {}

  shouldUpdate(_hass: H | undefined) {
    return true;
  }

  /** The states and attributes of these entities, as part of a signature. */
  sigOf(hass: HassStates | undefined, ids: readonly (string | undefined)[]) {
    return ids.map((id) => {
      const s = stateObj(hass, id);
      return s ? s.state + '~' + JSON.stringify(s.attributes) : 'x';
    }).join('|');
  }

  signature(_hass: H | undefined): string | undefined { return undefined; }
  abstract render(): Html | void;

  /** Whether nothing is to move in it. A card in another one goes by that. */
  private settleMotion() {
    const root = this.getRootNode(), around = root instanceof ShadowRoot && root.host instanceof BaseCard ? root.host : undefined;
    this.toggleAttribute('still', around ? around.hasAttribute('still') : lessMotion.here && !(this.constructor as typeof BaseCard).fixedScreen);
  }

  /** Somebody used the switch on this screen, maybe in another card. */
  private motionChanged() {
    const before = this.hasAttribute('still');
    this.settleMotion();
    // What is moved by code goes by it when it is drawn.
    if (this.latest && before !== this.hasAttribute('still')) this.redraw();
  }

  update(hass: H | undefined) {
    this.settleMotion();
    try {
      if (!this.shouldUpdate(hass)) {
        this.drawnAs = null;
        return;
      }
      if (!this.isSettled(hass)) {
        const sig = this.sign(hass);
        if (sig === undefined || sig !== this.drawnAs) {
          this.drawnAs = sig ?? null;
          return this.drawAll();
        }
      }
    } catch (e) {
      return this.failure(e);
    }
    this.quietUpdate();
  }

  private failure(e: unknown) {
    this.drawnAs = null;
    const text = say('Card error: {message}', { message: e instanceof Error ? e.message : '' });
    draw(html`<div style="padding:16px;color:#f66">${text}</div>`, this.shadowRoot, { anew: true });
    tellFailure(this.localName, e);
  }

  /**
   * Nothing that the signature was made from is different, so it would be the same again. Some of it goes by the time: a card's own clock asks
   * with the states that it has already, and everything else waits for a few seconds at most.
   */
  private isSettled(hass: H | undefined) {
    const { signed, drawnAs } = this;
    return !!hass && !!signed && drawnAs !== null && hass !== signed.hass && Date.now() - signed.at < RECHECK && signed.reads.same(hass);
  }

  /** The signature. Entity data that is incomplete may have none: then the card is drawn all the same. */
  private sign(hass: H | undefined) {
    const { latest } = this;
    this.signed = undefined;
    try {
      // A card that draws other states than Home Assistant's works it out each time
      if (!hass || latest !== hass) return this.signature(hass);
      const reads = new Reads(hass);
      this.latest = reads.noted; // parts of a card read `this.hass`
      const sig = this.signature(reads.noted);
      this.signed = { reads, hass, at: Date.now() };
      return sig;
    } catch {
      return undefined;
    } finally {
      this.latest = latest;
    }
  }

  /** CSS of this card, for the glass that it has. */
  protected dressed(css: string) { return this.config.glass === 'plain' ? plainGlass(css) : css; }

  /** The body with the card's CSS, and the place for a toast. */
  protected frame(body: Html) {
    const { styles } = this.constructor as typeof BaseCard;
    return html`<style>${this.dressed(styles)}${toastCss}${stillCss}</style>${body}<div class="toast" role="status"></div>`;
  }

  private drawAll() {
    this.lang = spoken(); // Home Assistant may be in another language
    const toast = this.shadowRoot.querySelector('.toast.on');
    // Full pages can return a body, self-contained views render into the root directly.
    const body = this.render();
    if (body !== undefined) draw(this.frame(body), this.shadowRoot, { anew: this.anew });
    this.anew = false;
    // A message that shows stays its two seconds: what it reports often causes the redraw. Its words move, and not its element: that is
    // where the body ends for lit-html.
    const fresh = this.shadowRoot.querySelector('.toast');
    if (toast && fresh && fresh !== toast) {
      fresh.textContent = toast.textContent;
      fresh.classList.add('on');
    }
    this.afterRender();
  }
}

/**
 * Registers a card element and lists it in HA's card picker. Does nothing if the element
 * already exists, so loading the file twice is harmless. `formerly`: names that it had before. Dashboards with one still work, and
 * nobody is offered it any more.
 */
export function defineCard(tag: string, cardClass: CustomElementConstructor, { name, description }: CardInfo, ...formerly: readonly string[]) {
  if (customElements.get(tag)) return;
  customElements.define(tag, cardClass);
  // An element can't have two names, so each gets a class of its own.
  for (const old of formerly) customElements.define(old, class extends cardClass {});
  window.customCards = window.customCards || [];
  // Read when somebody picks a card. By then the page has its language.
  window.customCards.push({ type: tag, get name() { return say(name); }, get description() { return say(description); } });
}
