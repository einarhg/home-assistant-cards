// What the fancy cards share: their base class and the look of the hero, washer, climate and
// rooms cards. These are small dashboard cards (each in an <ha-card>) with animated pictures.

import { buttonCss } from '../../ui/button.ts';
import { CARD_EDGE, CORNER, FROST, PANEL } from '../../ui/styles.ts';
import { BaseCard } from '../../ui/base-card.ts';
import type { HassServices } from '../../core/ha.ts';
import type { HassWebSocket } from '../../core/history.ts';
import type { PlayerHass } from '../../devices/player/player.ts';

/** Basics and animations of the hero, washer, climate and rooms cards. */
export const fancyCss = `
    :host{display:block;font-variant-numeric:tabular-nums}
    *{box-sizing:border-box}
    .card,.cell,.rt{position:relative;${CARD_EDGE};border-radius:var(--ha-card-border-radius,${CORNER});
      color:var(--primary-text-color,#fff);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif);
      background:color-mix(in srgb,var(--card-background-color,${PANEL}) 92%,transparent);
      -webkit-backdrop-filter:${FROST};backdrop-filter:${FROST}}
    .card{overflow:hidden}
    ha-icon{--mdc-icon-size:20px}
    @keyframes spin{to{transform:rotate(360deg)}}
    @keyframes drift{from{transform:translateX(-120px)}to{transform:translateX(920px)}}
    @keyframes fall{from{transform:translateY(-30px)}to{transform:translateY(290px)}}
    @keyframes twinkle{0%,100%{opacity:.25}50%{opacity:1}}
    @keyframes pulse{0%,100%{opacity:.25;transform:scale(1)}50%{opacity:.7;transform:scale(1.04)}}
    @keyframes flicker{0%,100%{opacity:1}50%{opacity:.75}}
  `;

/** A device colour on a dashboard tile describes the drawing. Only the button's state colours its face. */
export const fancyControls = `${fancyCss}${buttonCss}
  .btn{--c:initial}`;

interface FancyHass extends PlayerHass, HassServices, HassWebSocket {
  locale?: { language?: string };
}

/** On a dashboard `device` says which appliance, robot or player, by its ID; the first one unless set. */
export interface FancyOptions { collection?: string; device?: string; name?: string }

export abstract class FancyCard extends BaseCard<FancyOptions, FancyHass> {
  static override actionKey = 'act';
  protected override get defaults(): FancyOptions { return {}; }

  override getCardSize() {
    return 4;
  }
}
