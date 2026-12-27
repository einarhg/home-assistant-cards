import { buttonCss } from './button.ts';
import { selectorCss } from './selector.ts';
import { CARD, INSET, LOOSE, NAVY, PANEL, px, SKY, SOFT, TEXT, TYPE, bottomEdgeCss, noBlurCss, pageHeight } from './styles.ts';

// Shared shell for the full-width Lovelace views. Container queries also support smaller cards.
export const panelCss = `
  :host{display:block;color:${TEXT};background:${NAVY};${LOOSE};
    font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif);font-variant-numeric:tabular-nums;
    container-type:inline-size}
  ${bottomEdgeCss}
  *{box-sizing:border-box}
  ${noBlurCss}
  :host([embedded]){background:transparent}
  :host([embedded]) main{display:block;min-height:0;padding:0;background:none}
  main{min-height:${pageHeight('100dvh', '56px')};padding:clamp(8px,4cqw,60px) clamp(8px,3cqw,34px);
    background:radial-gradient(ellipse at top,#1b2c43,transparent 80%);display:grid;align-content:safe center}
  article{margin:auto;width:min(100%,920px);padding:clamp(14px,3cqw,28px);${CARD};background:${PANEL}}
  :host([embedded]) article{padding:${INSET};background:var(--glass,${PANEL}99)}
  header,footer,h2{display:flex;align-items:center;gap:${px(10)}}
  header,footer{flex-wrap:wrap;justify-content:space-between}
  h2{font-size:${TYPE.page};font-weight:600;letter-spacing:-.02em;margin:0;--mdc-icon-size:${px(24)}}
  :host([embedded]) h2,h3{font-size:${TYPE.title}}
  h2 ha-icon{color:${SOFT}}
  footer,small,header span{font-size:${TYPE.small};color:${SOFT}}
  ${buttonCss}${selectorCss}
  a.btn{text-decoration:none}
  button{margin:0;padding:0;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer}
  /* A row that opens or switches something */
  .row{width:100%;padding:${px(8)} 0}
  button:not(.btn,.pick>button):focus-visible{outline:2px solid ${SKY};outline-offset:2px}
`;
