import { NAVY, SKY, SKY_INK, bottomEdgeCss, pageHeight } from './styles.ts';

/** A card on these pages; a dark tray of choices in it. */
export const CARD = 'linear-gradient(130deg,#202942,#11192e)';
export const TRAY = '#080f218f';

// Shared shell for the full-width Lovelace views. Container queries also support smaller cards.
export const panelCss = `
  :host{display:block;color:#f5f6ff;background:${NAVY};
    font-family:var(--paper-font-body1_-_font-family,Roboto,sans-serif);font-variant-numeric:tabular-nums;
    container-type:inline-size}
  ${bottomEdgeCss}
  *{box-sizing:border-box}
  :host([embedded]){background:transparent}
  :host([embedded]) main{display:block;min-height:0;padding:0;background:none}
  :host([embedded]) article{box-shadow:none}
  main{min-height:${pageHeight('100dvh', '56px')};padding:clamp(8px,4cqw,60px) clamp(8px,3cqw,34px);
    background:radial-gradient(ellipse at top,#1e2a48,transparent 80%);display:grid;align-content:safe center}
  article{margin:auto;width:min(100%,920px);background:${CARD};border:1px solid #ffffff1c;border-radius:26px;
    padding:clamp(14px,3cqw,32px);box-shadow:0 15px 60px #0003}
  header,footer,h2,button{display:flex;align-items:center;gap:10px}
  header,footer{flex-wrap:wrap;justify-content:space-between}
  h2{font-size:clamp(21px,4cqw,29px);font-weight:550;letter-spacing:-.03em;margin:0}
  h2 ha-icon{color:#9ccaff}
  footer,small,header span{font-size:14px;color:#b4c1da}
  button{font:inherit;color:inherit;background:transparent;border:0;justify-content:center;padding:0;cursor:pointer;min-width:0}
  button:focus-visible{outline:2px solid #98d6ff;outline-offset:1px}
  button:disabled{cursor:default;opacity:.46}
  .toast{--u:7px}
  nav{display:flex;flex-wrap:wrap;padding:4px;gap:4px;border-radius:17px;background:${TRAY}}
  nav button{flex:1 0 0;min-width:min-content;padding:0 6px;white-space:nowrap;min-height:48px;border-radius:13px;font-size:16px;font-weight:500}
  button:hover:enabled:not([aria-pressed=true],.primary){background:#ffffff0c}
  nav button[aria-pressed=true],nav button.primary:enabled{background:${SKY};color:${SKY_INK}}
  @container(max-width:540px){nav button{font-size:13px;gap:3px;padding:0 4px}nav button ha-icon{display:none}footer,small,header span{font-size:12px}}
`;
