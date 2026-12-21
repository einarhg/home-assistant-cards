// Base class for all dashboard cards. It does the plumbing every card needs, so a card
// file only says what to show and what its buttons do.
//
// Extend SectionCard and implement update() for independent sections (Lights and Overview).
// Extend BaseCard for a full redraw. Both require typed defaults. A full card provides:
//   get defaults()         default config; the card's YAML config is merged over it
//   static styles          the card's CSS (one string)
//   signature(hass)        a string that changes whenever the card must be redrawn
//   render()               returns body HTML for the default frame or draws into the shadow root
//   onAction(data, el)     a click on an element with data-a="..."; `data` is its dataset
// and may provide:
//   actionKey (static)     use a different data attribute for actions
//   shouldUpdate(hass)     false while a drag or popup must keep its DOM
//   afterRender()          runs after each redraw
//   quietUpdate()          runs on HA updates that didn't change the signature
//   getCardSize()
//
// Redrawing is cheap but resets the page (scroll inside elements, open overlays), so cards
// redraw only when their signature changes, not on every HA update.

import { bindPressFeedback } from './press.ts';
import { callService, navigate, stateObj } from './ha.ts';
import type { HassServices, HassStates, ServiceData, ServiceTarget } from './ha.ts';
import { esc } from './text.ts';
import { toastCss } from './styles.ts';

type CardHass = HassStates & HassServices;
type ActionElement = HTMLElement | SVGElement;

interface CardInfo {
  name: string;
  description?: string;
  preview?: boolean;
}
declare global {
  interface Window {
    customCards?: Array<CardInfo & { type: string }>;
  }
}

export abstract class SectionCard<C extends object = Record<string, unknown>, H extends CardHass = CardHass> extends HTMLElement {
  protected abstract get defaults(): C;
  static styles = '';
  static actionKey = 'a';

  declare readonly shadowRoot: ShadowRoot;
  private resolved: C | undefined;
  get config(): C {
    return this.resolved ?? this.defaults;
  }
  _hass: H | undefined;
  _sig: string | symbol | null;
  _toastTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    bindPressFeedback(this.shadowRoot);
    this._sig = null;
    const selector = '[data-' + (this.constructor as typeof SectionCard).actionKey + ']';
    this.shadowRoot.addEventListener('click', (ev) => {
      const link = ev.target instanceof Element ? ev.target.closest<HTMLAnchorElement>('a[data-panel-link]') : null;
      if (link && ev instanceof MouseEvent && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey && !ev.altKey) {
        ev.preventDefault();
        ev.stopPropagation();
        navigate(link.pathname + location.search);
        return;
      }
      const el = ev.target instanceof Element ? ev.target.closest(selector) : null;
      if (!(el instanceof HTMLElement || el instanceof SVGElement)) return;
      ev.stopPropagation();
      this.onAction(el.dataset, el);
    });
  }

  static getStubConfig() {
    return {};
  }

  setConfig(config?: Partial<C> | null) {
    this.resolved = { ...this.defaults, ...config };
    this._sig = null;
    if (this._hass) this.hass = this._hass;
  }

  set hass(hass: H | undefined) {
    this._hass = hass;
    if (this.resolved) this.update(hass);
  }

  abstract update(hass: H | undefined): void;

  get hass() {
    return this._hass;
  }

  getCardSize() {
    return 1;
  }

  /** Draws the card again now, even if nothing in HA changed (after a click changed the card's own state). */
  redraw() {
    this._sig = null;
    this.hass = this._hass;
  }

  /** Calls an HA service (see callService: HA shows a failure itself). */
  call(domain: string, service: string, data?: ServiceData, target?: ServiceTarget) {
    const request = callService(this._hass, domain, service, data, target);
    const pending = setTimeout(() => {
      if (this.isConnected) this.toast('Waiting for Home Assistant…');
    }, 600);
    request.then(accepted => {
      clearTimeout(pending);
      if (!accepted && this.isConnected) this.toast('Command failed');
    });
    return request;
  }

  /** Only acknowledge an action once HA accepts it. HA reports failures itself. */
  async report(request: PromiseLike<boolean>, message: string) {
    if (await request) this.toast(message);
  }

  /** Shows a short message at the bottom of the screen for about two seconds. */
  toast(text: string) {
    const el = this.shadowRoot.querySelector('.toast');
    if (!el) return;
    el.textContent = text;
    el.classList.add('on');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => el.classList.remove('on'), 2200);
  }

  afterRender() {}

  quietUpdate() {}

  onAction(_data: DOMStringMap, _element: ActionElement): void | Promise<void> {}

  shouldUpdate(_hass: H | undefined) {
    return true;
  }

  sigOf(hass: HassStates | undefined, ids: readonly (string | undefined)[]) {
    return ids.map((id) => {
      const s = stateObj(hass, id);
      return s ? s.state + '~' + JSON.stringify(s.attributes) : 'x';
    }).join('|');
  }
}

/** Cards with a single render pass must supply both halves of invalidation. */
export abstract class BaseCard<C extends object, H extends CardHass = CardHass> extends SectionCard<C, H> {
  abstract signature(hass: H | undefined): string;
  abstract render(): string | void;

  update(hass: H | undefined) {
    if (!this.shouldUpdate(hass)) {
      this._sig = null;
      return;
    }
    let sig;
    try {
      sig = this.signature(hass);
    } catch {
      sig = Symbol(); // incomplete entity data, try a full render
    }
    if (sig !== this._sig) {
      this._sig = sig;
      try {
        this._draw();
      } catch (e) {
        this._sig = null;
        this.shadowRoot.innerHTML = `<div style="padding:16px;color:#f66">Card error: ${esc(e instanceof Error ? e.message : undefined)}</div>`;
        console.error(e);
      }
    } else this.quietUpdate();
  }

  _draw() {
    // Full pages can return a body, self-contained views render into the root directly.
    const body = this.render();
    if (body !== undefined) this.shadowRoot.innerHTML = `<style>${(this.constructor as typeof SectionCard).styles}${toastCss}</style>${body}<div class="toast"></div>`;
    this.afterRender();
  }
}

/**
 * Registers a card element and lists it in HA's card picker. Does nothing if the element
 * already exists, so loading the file twice is harmless.
 */
export function defineCard(tag: string, cardClass: CustomElementConstructor, info: CardInfo) {
  if (customElements.get(tag)) return;
  customElements.define(tag, cardClass);
  window.customCards = window.customCards || [];
  window.customCards.push({ type: tag, ...info });
}
