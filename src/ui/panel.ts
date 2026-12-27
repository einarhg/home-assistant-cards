import { EDGE, FROST, GLASS, NAVY, PANEL, PICKED, SKY, SKY_INK, SOFT, TEXT, TRAY, bottomEdgeCss, noBlurCss, pageHeight } from './styles.ts';

// Shared shell for the full-width Lovelace views. Container queries also support smaller cards.
export const panelCss = `
  :host{display:block;color:${TEXT};background:${NAVY};
    font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif);font-variant-numeric:tabular-nums;
    container-type:inline-size}
  ${bottomEdgeCss}
  *{box-sizing:border-box}
  :host([embedded]){background:transparent}
  :host([embedded]) main{display:block;min-height:0;padding:0;background:none}
  main{min-height:${pageHeight('100dvh', '56px')};padding:clamp(8px,4cqw,60px) clamp(8px,3cqw,34px);
    background:radial-gradient(ellipse at top,#1b2c43,transparent 80%);display:grid;align-content:safe center}
  ${noBlurCss}
  article{margin:auto;width:min(100%,920px);background:${PANEL};border:1px solid ${EDGE};border-radius:22px;
    padding:clamp(14px,3cqw,32px);box-shadow:0 10px 28px #02061240}
  :host([embedded]) article{background:${GLASS};${FROST};box-shadow:none}
  header,footer,h2,button{display:flex;align-items:center;gap:10px}
  header,footer{flex-wrap:wrap;justify-content:space-between}
  h2{font-size:clamp(21px,4cqw,29px);font-weight:550;letter-spacing:-.03em;margin:0}
  h2 ha-icon{color:${SKY}}
  footer,small,header span{font-size:14px;color:${SOFT}}
  button{font:inherit;color:inherit;background:transparent;border:0;justify-content:center;padding:0;cursor:pointer;min-width:0}
  button:focus-visible{outline:2px solid ${SKY};outline-offset:1px}
  button:disabled{cursor:default;opacity:.46}
  .toast{--u:7px}
  nav{display:flex;flex-wrap:wrap;padding:4px;gap:4px;border-radius:16px;background:${TRAY};box-shadow:inset 0 0 0 1px ${EDGE}}
  nav button{flex:1 0 0;min-width:min-content;padding:0 6px;white-space:nowrap;min-height:48px;border-radius:12px;font-size:16px;font-weight:500}
  button:hover:enabled:not([aria-pressed=true],.primary){background-image:linear-gradient(#ffffff0f,#ffffff0f)}
  nav button[aria-pressed=true]{${PICKED}}
  nav button.primary:enabled{background:${SKY};color:${SKY_INK};font-weight:600}
  @container(max-width:540px){nav button{font-size:13px;gap:3px;padding:0 4px}nav button ha-icon{display:none}footer,small,header span{font-size:12px}}
`;
