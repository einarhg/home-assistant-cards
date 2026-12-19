// What the fancy cards share: their base class and the look of the hero, washer, climate and
// rooms cards. These are small dashboard cards (each in an <ha-card>) with animated pictures.

import { BaseCard } from '../../shared/base-card.ts';
import type { HassServices } from '../../shared/ha.ts';
import type { PlayerHass } from '../../shared/music/model.ts';

/** Basics and animations of the hero, washer, climate and rooms cards. */
export const fancyCss = `
    :host{display:block}
    *{box-sizing:border-box}
    .card{position:relative;overflow:hidden;border-radius:24px;color:var(--primary-text-color,#fff);font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif)}
    ha-icon{--mdc-icon-size:20px}
    @keyframes spin{to{transform:rotate(360deg)}}
    @keyframes drift{from{transform:translateX(-120px)}to{transform:translateX(920px)}}
    @keyframes fall{from{transform:translateY(-30px)}to{transform:translateY(290px)}}
    @keyframes twinkle{0%,100%{opacity:.25}50%{opacity:1}}
    @keyframes pulse{0%,100%{opacity:.25;transform:scale(1)}50%{opacity:.7;transform:scale(1.04)}}
    @keyframes wave{from{transform:translateX(0)}to{transform:translateX(-80px)}}
    @keyframes rise{0%{transform:translateY(0);opacity:0}20%{opacity:.8}100%{transform:translateY(-46px);opacity:0}}
    @keyframes flicker{0%,100%{opacity:1}50%{opacity:.75}}
  `;

interface FancyHass extends PlayerHass, HassServices {
  locale?: { language?: string };
}

export abstract class FancyCard<C extends object> extends BaseCard<C, FancyHass> {
  static override actionKey = 'act';

  override getCardSize() {
    return 4;
  }
}
