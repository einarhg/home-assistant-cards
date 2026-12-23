// The Home Map’s page: the parts every card shares, the top bar with its tabs, and the menu of views.

import {
  SKY, SKY_INK, actionButtonCss, blinkKeyframes, cardCss, chipsCss, headerCss, listCss, pillCss, primaryButtonCss, roundButtonCss,
  screenCss, segmentedCss, sheetCss, smokeCss, toastCss, u,
} from '../../ui/styles.ts';

export const pageCss = [
  // Page
  screenCss(),
  // Alarm glow, header, chips and the plan area
  `.alarm{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 ${u(18)} ${u(4)} rgba(255,40,40,.9);transition:opacity .4s}`,
  `.root{position:absolute;inset:0;padding:${u(2.2)};display:flex;flex-direction:column;gap:${u(1.8)}}`,
  cardCss({ titles: false }),
  pillCss,
  primaryButtonCss,
  roundButtonCss,
  sheetCss,
  listCss,
  `.warnings{padding:0;color:white;background:rgba(14,20,44,.97);border:1px solid #ffffff30;border-radius:${u(3)};
    width:min(92vw,${u(66)});max-height:80vh;overflow:auto;box-shadow:0 16px 64px #0008}`,
  '.warnings::backdrop{background:#04081499;backdrop-filter:blur(6px)}',
  `.warnings header{display:flex;align-items:center;justify-content:space-between;font-size:max(18px,${u(3.2)});font-weight:500;padding:${u(2)} ${u(2.5)}}`,
  `.warnings .li{width:100%;text-align:left;min-height:44px;font-size:max(15px,${u(2.4)});padding:${u(1.8)} ${u(2.5)}}`,
  '.warnings .li:active{background:#ffffff18}.warnings .li>ha-icon{--mdc-icon-size:1.3em}',
  smokeCss,
  toastCss,
  blinkKeyframes,
  headerCss,
  chipsCss,
  segmentedCss,
  actionButtonCss,
  // The top bar. The tabs stay in the middle while there is room; the summary gives way first.
  `:host{--rail-width:clamp(308px,29vw,410px);--edge:${u(2.2)};--tools:50px;--low:0px;--map-accent:${SKY}}
  .head{container-type:inline-size;flex:none;flex-wrap:nowrap;--u:clamp(4.5px,.7vmin,7px);gap:clamp(8px,1vw,16px)}
  .head .h1{font-size:clamp(38px,6vmin,60px)}
  .head .h2{font-size:clamp(12px,1.55vmin,16px)}
  .head .sum{flex:1 1 0;gap:3px}
  .head .sum .s1{font-size:clamp(14px,1.9vmin,20px)}
  .head .sum .s2{font-size:clamp(13px,1.6vmin,17px)}
  .head .chips{flex:1 1 0;flex-wrap:nowrap}
  .head .chip{min-height:46px;min-width:46px;padding:0 13px;gap:8px;justify-content:center;font-size:15px}
  .head .chip ha-icon,.panels ha-icon{--mdc-icon-size:21px}
  .panels{display:flex;flex:none;align-items:center;gap:2px;padding:4px;border-radius:18px;background:rgba(6,15,41,.55);border:1px solid #d8edff1c}
  .panels button{display:flex;align-items:center;justify-content:center;gap:8px;min-width:44px;min-height:46px;
    padding:0 clamp(12px,1.2vw,20px);border-radius:14px;font-size:15px;font-weight:550;color:#d3e4ff}
  .panels button[aria-current]{background:var(--map-accent);color:${SKY_INK}}
  .panels button:hover:not([aria-current]){background:#ffffff18}
  .panels button:focus-visible{outline:2px solid var(--map-accent);outline-offset:2px}
  .low{display:none}
  @container (max-width:1240px){.head .chips{flex:none}}
  @container (max-width:1060px){.panels button{flex-direction:column;gap:2px;padding:0 10px;min-width:62px;font-size:12px}}`,
  '.chip ha-icon{color:var(--cc,inherit)}',
  '.chip b{font-weight:600}.chip b:empty{display:none}.chip.al:active{scale:.95}',
  `.chip.layer-toggle{position:absolute;bottom:calc(-1 * var(--tools));left:0;width:44px;height:44px;flex:none;padding:0;justify-content:center}
  .layer-toggle ha-icon,.layers ha-icon{--mdc-icon-size:21px}
  .layer-toggle:has(+ .layers :not([data-view=lighting]).on){color:#7dd3fc}
  .layers{position:fixed;inset:auto;margin:0;padding:5px;width:188px;max-height:calc(100dvh - 140px);overflow:auto;
    border-radius:18px;color:white;background:#10182e;border:1px solid #ffffff30;box-shadow:0 10px 32px #0006}
  .layers button{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 12px;border-radius:13px;font-size:15px}
  .layers button:hover{background:#ffffff12}
  .layers button.on{background:#7dd3fc24;color:#7dd3fc;font-weight:600}
  .layers button.on::after{content:"✓";margin-left:auto}
  .layers button:focus-visible,.layer-toggle:focus-visible{outline:2px solid #7dd3fc}`,
].join('');
