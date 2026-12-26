// House style: the Home Map look, shared by every full-page card. Dark navy page, quiet glass panels,
// one accent (sky blue), small uppercase labels, pill buttons. Each block is a plain CSS string; a card
// joins the blocks it uses with its own CSS. Use these colours and blocks rather than new ones.

import { twoTapCss } from './confirm-tap.ts';

/**
 * Size unit. Every size is a multiple of --u, and --u follows the screen size,
 * so a page scales as a whole from phone to wall tablet.
 */
export const u = (n: number) => `calc(var(--u)*${n})`;

/** A size on the floor plan: n plan units at the plan's current scale. */
export const k = (n: number) => `calc(var(--k)*${n}px)`;

/** Rules that count only while the card is `host`, like :host([wide]). A rule without a selector is for the card itself. */
export const onlyFor = (host: string, rules: string) =>
  rules.replace(/([^{}]*)(\{[^{}]*\})/g, (_, selector: string, body: string) => `${`${host} ${selector.trim()}`.trim()}${body}\n`).trim();

// --- Colours -----------------------------------------------------------------------------------

/** Page background under the sky gradient. */
export const NAVY = '#060b1c';
/** The accent: playing, running, picked, the main button. Text on it is SKY_INK. */
export const SKY = '#7dd3fc';
export const SKY_INK = '#062033';
/** A light solid button that isn't the main one, never what is picked; text on it is INK. */
export const PAPER = '#e9eef8';
export const INK = '#10162a';
/** Glass over the page. A page that can be bright sets a darker one as --glass, also for the cards inside its cards. */
export const GLASS = 'var(--glass,rgba(255,255,255,.07))';
/** Background of popups and sheets over the page. */
export const PANEL = 'rgba(14,20,44,.86)';

/** Tints for state: [background, border, text/icon] for each tone. */
const TONES = {
  sky: ['rgba(125,211,252,.24)', 'rgba(125,211,252,.7)', '#e0f5ff'],
  warn: ['rgba(245,182,110,.16)', 'rgba(245,182,110,.55)', '#f8cf9c'],
  bad: ['rgba(255,93,93,.22)', 'rgba(255,93,93,.65)', '#ffc2c2'],
  good: ['rgba(125,255,176,.12)', 'rgba(125,255,176,.45)', '#c4ffdc'],
};

/**
 * CSS rules giving `sel` + .sky/.warn/.bad/.good their tint (background, border, text). .on .live .run
 * are sky too (`on: false` leaves .on out), .arm (a two-tap confirm) is bad.
 */
export const toneCss = (sel: string, { on = true } = {}) =>
  ([
    [`${sel}.sky,${sel}.live,${sel}.run${on ? `,${sel}.on` : ''}`, TONES.sky],
    [`${sel}.warn`, TONES.warn],
    [`${sel}.bad,${sel}.arm`, TONES.bad],
    [`${sel}.good`, TONES.good],
  ] as const)
    .map(([s, [bg, line, fg]]) => `${s}{background:${bg};border-color:${line};color:${fg}}`)
    .join('');

// --- Page -------------------------------------------------------------------------------------

/** On narrow or portrait screens the unit is a little bigger, so text stays readable. */
export const portraitUnitCss = ':host{--u:clamp(5.6px,1.15vmin,7.2px)}';

/**
 * The height of HA's own top bar, which a full-page card leaves free: 0 when kiosk mode hides the bar (it sets its
 * own variable and leaves HA's at 56px).
 */
const headerHeight = (fallback = '0px') => `var(--kiosk-header-height,var(--header-height,${fallback}))`;

/**
 * The edges of a phone's screen: the top one with its camera and clock, and the bottom one with its home bar. HA's own variables, which
 * its apps fill in. HA keeps both free around a card. What a card fixes to the screen itself has to keep them free too.
 */
export const TOP_EDGE = 'var(--safe-area-inset-top,0px)';
export const BOTTOM_EDGE = 'var(--safe-area-inset-bottom,0px)';

/** The height that HA leaves for a full-page card: the screen without HA's top bar and without its edges. */
export const pageHeight = (screen: '100vh' | '100dvh', fallback?: string) =>
  `calc(${screen} - ${headerHeight(fallback)} - ${TOP_EDGE} - ${BOTTOM_EDGE})`;

/** In the bottom edge, below a full-page card, HA shows its own background. This paints it in the card's colour, or in --under. */
export const bottomEdgeCss = `:host(:not([embedded])){box-shadow:0 ${BOTTOM_EDGE} var(--under,${NAVY})}`;

/**
 * For whoever asks for less motion: nothing moves without an end, and what moves once is there at once. Whatever it says shows without it,
 * in a colour, a symbol or words. In every card, so a new animation needs no rule of its own.
 */
export const stillCss = '@media(prefers-reduced-motion:reduce){*,::before,::after{animation:none!important}}';

/** Sizes include padding and border. */
export const boxSizingCss = '*{box-sizing:border-box}';

/** Takes the browser's own look off `controls` (e.g. 'button'), so they look like the rest of the card. */
export const controlResetCss = (controls = 'button') =>
  `${controls}{font-family:inherit;color:inherit;-webkit-appearance:none;appearance:none;border:0;margin:0;padding:0;cursor:pointer;background:none}`;

/** The page box: font, colours, no text selection; `extra` adds to :host (size, unit). */
const hostCss = (extra: string) =>
  `:host{display:block;position:relative;${extra};color:#fff;background:${NAVY};overflow:hidden;
    font-family:var(--paper-font-body1_-_font-family,Roboto,-apple-system,sans-serif);
    -webkit-tap-highlight-color:transparent;user-select:none;-webkit-user-select:none}
  ${bottomEdgeCss}
    `;

/** Darkens the sky towards its edges. */
export const SHADE = 'radial-gradient(120% 90% at 50% 40%,rgba(0,0,0,0),rgba(0,0,0,.45))';

/** Sky background layers (.bg, set by the card, and .shade over it). */
export const backgroundCss = `
  .bg,.shade{position:absolute;top:0;left:0;right:0;bottom:0}
  .bg{transition:background 2s}
  .shade{background:${SHADE}}
`;

/** Rules for browsers without good backdrop blur (Firefox). */
export const withoutBlur = (rules: string) => `@supports (-moz-appearance:none){${rules}}`;
/** They get plain glass. */
export const noBlurCss = withoutBlur('*{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}');

/**
 * Full-screen card that fills the view and does not scroll (Home Map, room panel): host box with --u:1vmin, resets,
 * background layers.
 */
export const screenCss = (controls = 'button') => `
  ${hostCss(`--u:1vmin;height:${pageHeight('100vh')};min-height:300px`)}
  ${boxSizingCss}
  ha-icon{display:inline-flex;flex:none}
  ${controlResetCss(controls)}
  ${backgroundCss}
  ${noBlurCss}
`;

/**
 * Full-page card that scrolls: host box, resets, background layers and the centred page column (.wrap).
 *   maxWidth    width of the page column in px
 *   controls    the elements whose browser look is reset
 *   portraitAt  screen width (px) below which portraitUnitCss applies; null when the card's own media query has it
 */
export const pageCss = (
  { maxWidth = 1500, controls = 'button', portraitAt = 760 }: {
    maxWidth?: number;
    controls?: string;
    portraitAt?: number | null;
  } = {},
) => `
  ${hostCss(`--u:clamp(3.4px,1vmin,7.2px);min-height:${pageHeight('100vh', '56px')}`)}
  ${boxSizingCss}
  ha-icon{--mdc-icon-size:${u(4)};display:inline-flex;flex:none}
  ${controlResetCss(controls)}
  ${backgroundCss}
  ${noBlurCss}
  @media(max-width:760px){.wrap :is(.chip,.rb,.pill,.lvb,.seg button,.pw){min-height:44px}.wrap :is(.rb,.pw){min-width:44px}}
  .wrap{position:relative;max-width:${maxWidth}px;margin:0 auto;padding:${u(2.4)};display:flex;flex-direction:column;gap:${u(2)}}
  ${portraitAt ? `@media (max-width:${portraitAt}px),(orientation:portrait){${portraitUnitCss}}` : ''}
`;

// --- Animations -------------------------------------------------------------------------------

export const spinKeyframes = '@keyframes spin{to{transform:rotate(360deg)}}';
export const pulseKeyframes = '@keyframes pulse{0%,100%{opacity:.25}50%{opacity:.75}}';
export const blinkKeyframes = '@keyframes blink{0%,100%{opacity:1}50%{opacity:.55}}';

/** Spinning, pulsing and blinking. */
export const animationsCss = spinKeyframes + pulseKeyframes + blinkKeyframes;

// --- Panels and text --------------------------------------------------------------------------

/** Glass surface (.glass); `.card` is a padded glass panel. */
export const glassCss = `
  .glass,.card{background:${GLASS};border:1px solid rgba(255,255,255,.12);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
`;

/**
 * Glass card (.card) and its title row (.ttl: icon + name left, a hint or small buttons right). A popup leaves --close there for
 * its own button.
 * `titles: false` leaves the title row out.
 */
export const cardCss = ({ titles = true } = {}) => `
  ${glassCss}
  .card{position:relative;border-radius:${u(3.4)};padding:${u(2.2)} ${u(2.6)};min-width:0}
${
  titles
    ? `  .ttl{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:${u(1)};min-height:${u(4.4)};
      font-size:${u(2.5)};font-weight:600;margin-bottom:${u(1.6)};padding-right:var(--close,0)}
  .ttl>span:first-child{display:flex;align-items:center;gap:${u(1.2)};min-width:0}
  .ttl>span:first-child ha-icon{--mdc-icon-size:${u(3.2)};opacity:.7}
  .ttl>span+span,.ttl .hint{font-size:${u(1.9)};font-weight:400;opacity:.6}
`
    : ''
}`;

/** Small uppercase label above a group (.lbl); a second child sits on the right. */
export const labelCss = `
  .lbl{display:flex;align-items:center;justify-content:space-between;gap:${u(1)};font-size:${u(1.7)};
    text-transform:uppercase;letter-spacing:.12em;opacity:.55;margin:${u(2)} 0 ${u(1)}}
  .lbl:first-child{margin-top:0}
`;

/** Big number (.num, with a small unit in <small>) and a muted line under it (.sub). */
export const textCss = `
  .num{font-size:${u(6)};font-weight:300;line-height:1;font-variant-numeric:tabular-nums}
  .num small{font-size:.4em;opacity:.65;margin-left:.1em}
  .sub{font-size:${u(2)};opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
`;

// --- Header -----------------------------------------------------------------------------------

/**
 * The top bar: no bar behind it, a large thin title or clock (.h1) with a soft shadow and a line under it (.h2);
 * .h1.name for a page's name instead of a clock (a little smaller), then status chips on the right. .hsep and .sum: a
 * divider and a two-line summary (.s1 .s2) after the title.
 */
export const headerCss = `
  .head{position:relative;display:flex;align-items:center;flex-wrap:wrap;gap:${u(1.4)} ${u(3)};min-width:0}
  .h1{font-size:${u(14)};font-weight:200;letter-spacing:-.03em;line-height:.95;font-variant-numeric:tabular-nums;
    white-space:nowrap;text-shadow:0 ${u(0.4)} ${u(2)} rgba(0,0,0,.4)}
  .h1.name{font-size:${u(9.5)};font-weight:300;letter-spacing:-.02em}
  .h2{font-size:${u(3.2)};opacity:.8;margin-top:${u(0.9)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .head .chips{margin-left:auto}
  .hsep{flex:0 0 1px;align-self:stretch;margin:${u(1.4)} 0;background:rgba(255,255,255,.18)}
  .sum{display:flex;flex-direction:column;gap:${u(0.8)};flex:1 1 ${u(18)};min-width:0}
  .sum .s1{font-size:${u(3.2)};font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sum .s2{display:flex;align-items:center;gap:${u(1)};font-size:${u(2.5)};opacity:.75;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sum .s2 ha-icon{--mdc-icon-size:${u(3.2)}}
`;

/** Status chips (.chip in .chips; tones .sky/.live .warn .bad .good). A chip with data-a is a button. */
export const chipsCss = `
  .chips{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:${u(1.2)};min-width:0}
  .chip{display:flex;align-items:center;gap:${u(1.1)};padding:${u(1.2)} ${u(2.2)};border-radius:${u(6)};
    background:rgba(255,255,255,.13);border:1px solid rgba(255,255,255,.2);
    color:#fff;font:inherit;font-size:${u(2.9)};font-weight:500;line-height:1.2;white-space:nowrap;transition:background .3s,border-color .3s,scale .12s}
  .chip ha-icon{--mdc-icon-size:${u(4)};flex:none}
  .chip.sky,.chip.live,.chip.run,.chip.on{background:rgba(60,190,255,.3);border-color:rgba(120,215,255,.7)}
  .chip.warn{background:rgba(255,170,60,.3);border-color:rgba(255,190,100,.7)}
  .chip.bad{background:rgba(255,90,90,.32);border-color:rgba(255,140,140,.75)}
  .chip.good{background:rgba(70,220,140,.28);border-color:rgba(120,240,170,.6)}
  .chip[data-a]{cursor:pointer}
  .chip[data-a]:active{scale:.95}
`;

// --- Buttons and inputs -----------------------------------------------------------------------

/** Pill button (.pill): small text button; .sm smaller; tones .sky .warn .bad .good; .paper light solid; .go sky solid. */
export const pillCss = `
  .pill{display:inline-flex;align-items:center;justify-content:center;gap:${u(0.8)};height:${u(5.8)};min-width:0;
    padding:0 ${u(2.2)};border-radius:${u(2.9)};border:1px solid transparent;
    background:rgba(255,255,255,.1);font-size:${u(2.1)};font-weight:600;white-space:nowrap;flex:none;
    transition:background .3s,border-color .3s,opacity .3s,scale .12s}
  .pill ha-icon{--mdc-icon-size:${u(3)};flex:none}
  .pill>span{overflow:hidden;text-overflow:ellipsis}
  .pill.sm{height:${u(4.6)};padding:0 ${u(1.7)};font-size:${u(1.8)}}
  .pill:active{scale:.94}
  ${toneCss('.pill')}
  .pill.paper{background:${PAPER};color:${INK}}
  .pill.go{background:${SKY};color:${SKY_INK}}
  .pill.dash{background:none;border:1px dashed rgba(255,255,255,.3)}
`;

/** Round icon button (.rb): .on sky, .dis greyed out. Cards set other sizes with width/height. */
export const roundButtonCss = `
  .rb{width:${u(7.6)};height:${u(7.6)};border-radius:50%;background:rgba(255,255,255,.1);display:flex;
    align-items:center;justify-content:center;flex:none;font-size:${u(4)};line-height:1;
    transition:background .3s,color .3s,scale .12s}
  .rb ha-icon{--mdc-icon-size:${u(3.6)}}
  .rb:active{scale:.9}
  .rb.on{background:${SKY};color:${SKY_INK}}
  .rb.arm{background:rgba(255,93,93,.6);box-shadow:0 0 0 ${u(0.5)} rgba(255,93,93,.35)}
  .rb.dis{opacity:.35;pointer-events:none}
`;

/** Glass action tile (.abtn): icon over label (in its --ac colour), a <small> line; .row side by side; tones. */
export const actionButtonCss = `${twoTapCss}
  .abtn{position:relative;display:flex;align-items:center;justify-content:center;flex-direction:column;gap:${u(0.8)};
    min-height:${u(13)};padding:${u(1.6)} ${u(1)};border-radius:${u(3)};text-align:center;
    background:${GLASS};border:1px solid rgba(255,255,255,.12);font-size:${u(2.2)};font-weight:600;
    transition:background .3s,border-color .3s,box-shadow .3s,scale .12s}
  .abtn ha-icon{--mdc-icon-size:${u(4.6)};color:var(--ac,#fff)}
  .abtn small{display:block;font-size:${u(1.8)};font-weight:400;opacity:.65}
  .abtn:active{scale:.95}
  .abtn.row{flex-direction:row;min-height:${u(9)};gap:${u(1.2)}}
  .abtn.row ha-icon{--mdc-icon-size:${u(3.6)}}
  ${toneCss('.abtn')}
  .abtn.on,.abtn.run{box-shadow:0 0 ${u(2.4)} rgba(125,211,252,.3)}
  :is(.abtn,.pb,.pill):disabled{opacity:.5;cursor:default}
`;

/**
 * Main button (.pb): a big glass button with an icon in a round well (.pb-i), a title and a muted line.
 * .go is the sky-blue "start" look; .warn and .bad tint it.
 */
export const primaryButtonCss = `
  .pb{display:flex;align-items:center;justify-content:center;gap:${u(1.4)};min-height:${u(9.6)};padding:${u(1.2)} ${u(2.6)};border-radius:${u(3.4)};
    background:linear-gradient(180deg,rgba(255,255,255,.2),rgba(255,255,255,.09));
    border:1px solid rgba(255,255,255,.24);
    box-shadow:inset 0 1px 0 rgba(255,255,255,.25),0 ${u(0.6)} ${u(1.8)} rgba(0,0,0,.22);
    font-size:${u(2.5)};font-weight:600;white-space:nowrap;transition:background .4s,color .4s,border-color .4s,box-shadow .4s,scale .12s}
  .pb ha-icon{--mdc-icon-size:${u(3.6)}}
  .pb:active{scale:.97}
  .pb.go{background:linear-gradient(180deg,#a5e3fd,#6fc9f3);color:${SKY_INK};border-color:rgba(190,235,255,.9);
    box-shadow:inset 0 1px 0 rgba(255,255,255,.55),0 ${u(0.6)} ${u(2.2)} rgba(125,211,252,.4)}
  .pb.warn{background:linear-gradient(180deg,rgba(245,182,110,.42),rgba(245,182,110,.22));border-color:rgba(245,182,110,.6)}
  .pb.bad{background:linear-gradient(180deg,rgba(255,93,93,.5),rgba(255,93,93,.28));border-color:rgba(255,93,93,.7)}
`;

/** Segmented choice (.seg with buttons; the picked one has .on; .dis greys it out). Words that don't fit in one row take another. */
export const segmentedCss = `
  .seg{flex:1;display:flex;flex-wrap:wrap;background:rgba(255,255,255,.08);border-radius:${u(3)};padding:${u(0.5)};min-width:0}
  .seg button{flex:1 0 0;min-width:min-content;height:${u(5)};padding:0 ${u(0.6)};border-radius:${u(2.5)};font-size:${u(2)};
    font-weight:600;opacity:.7;white-space:nowrap;transition:background .3s,color .3s}
  .seg button.on{background:${SKY};color:${SKY_INK};opacity:1}
  .seg.dis{opacity:.4;pointer-events:none}
`;

/** Thin progress bar (.bar with an <i> filled to its width; colour on the <i>). */
export const barCss = `
  .bar{height:${u(0.8)};border-radius:${u(0.4)};background:rgba(255,255,255,.12);overflow:hidden}
  .bar i{display:block;height:100%;border-radius:inherit;background:${SKY}}
`;

/** Drop-down (.selw holding a <select> and a chevron ha-icon). */
export const selectCss = `
  .selw{position:relative}
  .selw select{width:100%;height:${u(6.4)};padding:0 ${u(6)} 0 ${u(2)};border-radius:${u(2.6)};
    background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.12);font-size:${u(2.2)};font-weight:600}
  .selw select option{color:${INK};background:#fff}
  .selw select:disabled{opacity:.45}
  .selw ha-icon{position:absolute;right:${u(1.8)};top:50%;transform:translateY(-50%);pointer-events:none;opacity:.7;--mdc-icon-size:${u(3.2)}}
`;

/** List row (.li): icon, text, something on the right; rows are split by a hairline. */
export const listCss = `
  .li{display:flex;align-items:center;gap:${u(1.4)};min-height:${u(6.4)};padding:${u(0.8)} 0;border-bottom:1px solid rgba(255,255,255,.07);font-size:${u(2.2)}}
  .li:last-child{border-bottom:0}
  .li>ha-icon{--mdc-icon-size:${u(3.2)};opacity:.75;flex:none}
  .li>span{flex:1;min-width:0}
  .li.warn>ha-icon{color:#f8cf9c;opacity:1}
  .li.bad>ha-icon{color:#ff8a8a;opacity:1}
`;

/** Popup sheet (.sheet) over a dimmed page (.ov). Without blur the sheet is solid: what is behind it would be readable. */
export const sheetCss = `
  .ov{position:fixed;top:0;left:0;right:0;bottom:0;z-index:20;display:flex;align-items:center;justify-content:center;
    padding:${u(3)};background:rgba(4,8,20,.55);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
  .sheet{position:relative;width:min(94vw,${u(100)});max-height:92vh;overflow-y:auto;scrollbar-width:none;border-radius:${u(3.4)};padding:${u(2.6)};
    background:${PANEL};border:1px solid rgba(255,255,255,.16);-webkit-backdrop-filter:blur(18px);
    backdrop-filter:blur(18px);box-shadow:0 ${u(2)} ${u(6)} rgba(0,0,0,.45)}
  ${withoutBlur('.sheet{background:rgb(14,20,44)}')}
  .sheet::-webkit-scrollbar{display:none}
`;

/** A small card has no unit of its own. */
const tu = (n: number) => `calc(var(--u,7px)*${n})`;
/** Short message at the bottom of the screen (see BaseCard.toast). */
export const toastCss = `
  .toast{position:fixed;left:50%;bottom:calc(${tu(4)} + ${BOTTOM_EDGE});transform:translate(-50%,${tu(3)});z-index:30;
    width:max-content;max-width:calc(100vw - 16px);padding:${tu(1.4)} ${tu(2.8)};border-radius:${tu(2.8)};background:rgba(10,16,36,.9);color:#fff;
    border:1px solid rgba(255,255,255,.14);
    font-size:${tu(2.2)};text-align:center;opacity:0;transition:opacity .3s,transform .3s;pointer-events:none;box-shadow:0 ${tu(1)} ${tu(4)} rgba(0,0,0,.4)}
  .toast.on{opacity:1;transform:translate(-50%,0)}
`;

/** Full-screen warning of danger, such as smoke (.danger: big icon and a <b> line), blinking red over everything. */
export const dangerCss = `
  .danger{position:absolute;top:0;left:0;right:0;bottom:0;z-index:9;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:${u(2)};padding:${u(2)};background:rgba(200,20,20,.9);font-weight:700;
    animation:blink 1s ease-in-out infinite}
  .danger ha-icon{--mdc-icon-size:${u(18)}}
  .danger b{font-size:${u(7)};text-align:center;overflow-wrap:anywhere}
`;
