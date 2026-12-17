// House style CSS (the Living Room panel look), shared by the full-page cards.
// Each block is a plain CSS string; a card joins the blocks it uses with its own CSS.

/**
 * Size unit. Every size is a multiple of --u, and --u follows the screen size,
 * so a page scales as a whole from phone to wall tablet.
 */
export const u = (n) => `calc(var(--u)*${n})`;

/** On narrow or portrait screens the unit is a little bigger, so text stays readable. */
export const portraitUnitCss = ':host{--u:clamp(3.4px,1.15vmin,7.2px)}';

/** Sizes include padding and border. */
export const boxSizingCss = '*{box-sizing:border-box}';

/** Takes the browser's own look off `controls` (e.g. 'button'), so they look like the rest of the card. */
export const controlResetCss = (controls = 'button') =>
  `${controls}{font-family:inherit;color:inherit;-webkit-appearance:none;appearance:none;border:0;margin:0;padding:0;cursor:pointer;background:none}`;

/**
 * Full-page card: host box, resets, sky background layers (.bg .shade) and the centred page column (.wrap).
 *   maxWidth    width of the page column in px
 *   controls    the elements whose browser look is reset
 *   portraitAt  screen width (px) below which portraitUnitCss applies; null when the card's own media query has it
 */
export const pageCss = ({ maxWidth = 1500, controls = 'button', portraitAt = 760 } = {}) => `
  :host{display:block;position:relative;--u:clamp(3.4px,1vmin,7.2px);min-height:calc(100vh - var(--header-height,56px));color:#fff;background:#060b1c;overflow:hidden;
    font-family:var(--paper-font-body1_-_font-family,Roboto,-apple-system,sans-serif);-webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
  ${boxSizingCss}
  ha-icon{--mdc-icon-size:${u(5)};display:inline-flex}
  ${controlResetCss(controls)}
  .bg,.shade{position:absolute;top:0;left:0;right:0;bottom:0}
  .shade{background:linear-gradient(rgba(0,0,0,.18),rgba(0,0,0,.5))}
  .wrap{position:relative;max-width:${maxWidth}px;margin:0 auto;padding:${u(3)};display:flex;flex-direction:column;gap:${u(2.4)}}
  ${portraitAt ? `@media (max-width:${portraitAt}px),(orientation:portrait){${portraitUnitCss}}` : ''}
`;

export const spinKeyframes = '@keyframes spin{to{transform:rotate(360deg)}}';
export const pulseKeyframes = '@keyframes pulse{0%,100%{opacity:.25}50%{opacity:.75}}';

/** Spinning and pulsing animations. */
export const animationsCss = `
  ${spinKeyframes}
  ${pulseKeyframes}
`;

/** Glass card (.card) and its title row (.ttl: icon + name left, hint right). `titleGap`: space between them, in units; `titles: false` leaves the title row out. */
export const cardCss = ({ titleGap, titles = true } = {}) => `
  .card{position:relative;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);border-radius:${u(3.4)};-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);padding:${u(2.4)};min-width:0}
${
  titles
    ? `  .ttl{display:flex;align-items:center;justify-content:space-between;${titleGap ? `gap:${u(titleGap)};` : ''}font-size:${u(3.2)};opacity:.85;margin-bottom:${u(1.8)}}
  .ttl span{display:flex;align-items:center;gap:${u(1.2)}}
  .ttl ha-icon{--mdc-icon-size:${u(4.4)}}
`
    : ''
}`;

/** Page title: big title (.h1) and subtitle (.h2), with room on the right (.top). */
export const titleCss = `
  .top{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:${u(1.6)}}
  .h1{font-size:${u(7)};font-weight:300;letter-spacing:${u(-0.2)};text-shadow:0 ${u(0.4)} ${u(2)} rgba(0,0,0,.4)}
  .h2{font-size:${u(3.1)};opacity:.7;margin-top:${u(0.4)}}
`;

/** Status chips (.chip in .chips, with .warn .live .good). */
export const chipsCss = `
  .chips{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:${u(1.2)}}
  .chip{display:flex;align-items:center;gap:${u(1)};padding:${u(1.3)} ${u(2.4)};border-radius:${u(6)};background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.2);font-size:${u(3.1)};font-weight:500;white-space:nowrap}
  .chip ha-icon{--mdc-icon-size:${u(4.4)}}
  .chip.warn{background:rgba(255,170,60,.3);border-color:rgba(255,190,100,.7)}
  .chip.live{background:rgba(60,190,255,.3);border-color:rgba(120,215,255,.7)}
  .chip.good{background:rgba(70,220,140,.28);border-color:rgba(120,240,170,.6)}
`;

/** Page header: title on the left, status chips on the right. */
export const headerCss = titleCss + chipsCss;

/**
 * Glass action button (.abtn): icon over label; .row puts them side by side.
 *   iconSize  in units
 *   accent    icons take the button's --ac colour (white when not set)
 */
export const actionButtonCss = ({ iconSize = 6, accent = false } = {}) => `
  .abtn{position:relative;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:${u(0.8)};border-radius:${u(3.4)};background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);padding:${u(1.8)} ${u(1)};font-size:${u(3.1)};font-weight:600;transition:transform .12s,background .2s;text-align:center;min-height:${u(15)}}
  .abtn ha-icon{--mdc-icon-size:${u(iconSize)}${accent ? ';color:var(--ac,#fff)' : ''}}
  .abtn:active{transform:scale(.95);background:rgba(255,255,255,.26)}
  .abtn.row{flex-direction:row;min-height:${u(11)};gap:${u(1.4)}}
  .abtn.row ha-icon{--mdc-icon-size:${u(5)}}
`;

/** A switched-on action button (.abtn.on) lights up. */
export const actionButtonOnCss = `
  .abtn.on{background:rgba(80,200,255,.28);border-color:rgba(120,215,255,.8);box-shadow:0 0 ${u(3)} rgba(80,200,255,.4)}
`;

/** Segmented choice (.seg with buttons; the picked one has .on; .dis greys it out). */
export const segmentedCss = `
  .seg{flex:1;display:flex;background:rgba(255,255,255,.1);border-radius:${u(6)};padding:${u(0.6)};min-width:0}
  .seg button{flex:1;min-width:0;padding:${u(1.9)} ${u(0.6)};border-radius:${u(5)};font-size:${u(3)};font-weight:600;opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;transition:background .2s}
  .seg button.on{background:#fff;color:#111;opacity:1}
  .seg.dis{opacity:.4;pointer-events:none}
`;

/** Short message at the bottom of the screen (see BaseCard.toast). */
export const toastCss = `
  .toast{position:fixed;left:50%;bottom:${u(5)};transform:translateX(-50%);z-index:11;padding:${u(2.2)} ${u(4.4)};border-radius:${u(6)};background:rgba(255,255,255,.96);color:#111;font-weight:600;font-size:${u(3.4)};
    opacity:0;transition:opacity .3s;pointer-events:none;white-space:nowrap;box-shadow:0 ${u(1)} ${u(4)} rgba(0,0,0,.4)}
  .toast.on{opacity:1}
`;
