// What the fancy cards share: their base class and the look of the hero, washer, climate and
// rooms cards. These are small dashboard cards (each in an <ha-card>) with animated pictures.

import { BaseCard } from '../../ui/base-card.ts';
import type { HassServices } from '../../core/ha.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';

/** Basics and animations of the hero, washer, climate and rooms cards. */
export const fancyCss = `
    :host{display:block}
    *{box-sizing:border-box}
    .card{position:relative;overflow:hidden;border-radius:24px;color:var(--primary-text-color,#fff);
      font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
    ha-icon{--mdc-icon-size:20px}
    @keyframes spin{to{transform:rotate(360deg)}}
    @keyframes drift{from{transform:translateX(-120px)}to{transform:translateX(920px)}}
    @keyframes fall{from{transform:translateY(-30px)}to{transform:translateY(290px)}}
    @keyframes twinkle{0%,100%{opacity:.25}50%{opacity:1}}
    @keyframes pulse{0%,100%{opacity:.25;transform:scale(1)}50%{opacity:.7;transform:scale(1.04)}}
    @keyframes flicker{0%,100%{opacity:1}50%{opacity:.75}}
  `;

interface FancyHass extends PlayerHass, HassServices {
  locale?: { language?: string };
}

/** On a dashboard `device` says which appliance, robot or player, by its ID; the first one unless set. */
export interface FancyOptions { device?: string; name?: string }

export abstract class FancyCard extends BaseCard<FancyOptions, FancyHass> {
  static override actionKey = 'act';
  protected override get defaults(): FancyOptions { return {}; }

  override getCardSize() {
    return 4;
  }

  /** Without a place for a toast: it is a small card among others. */
  protected override frame(body: Html | string) {
    return typeof body === 'string' ? super.frame(body) : html`<style>${(this.constructor as typeof FancyCard).styles}</style>${body}`;
  }
}
