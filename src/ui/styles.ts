// House style: the colours, the sizes and the card, shared by every page. What people tap is in button.ts, selector.ts and level-bar.ts.
// Each block is a plain CSS string; a card joins the blocks it uses with its own CSS, which places them. It has no colour, corner or size of
// text of its own.

import { breath, endless, LARGE } from './beat.ts';

/**
 * Size unit. Every size is a multiple of --u, and --u follows the screen size,
 * so a page scales as a whole from phone to wall tablet.
 */
export const u = (n: number) => `calc(var(--u)*${n})`;

/** A size on the floor plan: n plan units at the plan's current scale. */
export const k = (n: number) => `calc(var(--k)*${n}px)`;

/**
 * One pixel of a part, at the scale of its page: a page that grows with its screen says how large that is as --s. All parts are drawn with
 * it, so they have the same proportions on a phone, on a large screen and on the wall.
 */
export const px = (n: number) => `calc(var(--s,1px)*${n})`;

/** The sizes of text. A title is a card's, a page is a page's on the wall, a number is what somebody looks for from across the room. */
export const TYPE = { small: px(13), words: px(15), title: px(19), page: px(26), number: px(36), large: px(46) } as const;

/** Rules that count only while the card is `host`, like :host([wide]). A rule without a selector is for the card itself. */
export const onlyFor = (host: string, rules: string) =>
  rules.replace(/([^{}]*)(\{[^{}]*\})/g, (_, selector: string, body: string) => `${`${host} ${selector.trim()}`.trim()}${body}\n`).trim();

// --- Colours -----------------------------------------------------------------------------------

/** The page below everything. */
export const NAVY = '#0b1424';
/** A window, and the colour that a card's glass has. */
export const PANEL = '#15243a';
/** Dark, for a field to type in, which has corners. */
export const WELL = '#08101e8c';
/** The same without anything showing through: along an edge of the screen. */
export const TRAY = '#101e32';
/** The edge of a card, and the lines between its rows. */
export const EDGE = '#f0f7ff1c';
/** Text, what adds to it, and what is off or matters least. */
export const TEXT = '#f5f8fc';
export const SOFT = '#c1cfe0';
export const FAINT = '#9eadc3';
/** The accent: a link, what plays or runs, and a card's main button, the only thing all in this colour. Text on it is SKY_INK. */
export const SKY = '#7dd3fc';
export const SKY_INK = '#09243c';
/** Dark text on something light. */
export const INK = '#10162a';
/** Fine, needs a look, danger, and heating. */
export const GOOD = '#79d9a5';
export const WARN = '#f5b66e';
export const BAD = '#ff8585';
export const HEAT = '#ffa35c';

/** The glass of every card. A page that can be bright sets darker glass as --glass. */
export const GLASS = `var(--glass,${PANEL}99)`;
/** Behind it everything is blurred, or it would run through the words on it. */
export const frost = (n: number) => `var(--blur,blur(${n}px))`;
export const FROST = frost(12);
/** Glass without blur is nearly solid where weather moves behind it, or that would run right behind the letters. */
export const SOLID_GLASS = '--glass:rgba(21,36,58,.93)';
/**
 * For what stands on the page itself. A button or a selector there needs glass below it, and one on a card doesn't: --tile and --frost say
 * which it is, so that neither has to know.
 */
export const LOOSE = `--tile:${GLASS};--frost:${FROST}`;

/** The corner of a card. */
export const CORNER = px(20);
/** A card, wherever it is: a panel's, a sheet, a room's tile, a window. No card has another one in it, only lines. */
export const CARD_EDGE = 'border:1px solid #d1e6ff24;box-shadow:0 5px 18px #05112617,inset 0 1px 0 #e4f4ff09';
export const CARD = `--tile:transparent;--frost:none;background:${GLASS};-webkit-backdrop-filter:${FROST};backdrop-filter:${FROST};
    ${CARD_EDGE};border-radius:${CORNER}`;
/** The space between its edge and what is in it. */
export const INSET = px(16);
export const TITLE = `font-size:${TYPE.title};letter-spacing:-.018em;font-weight:600`;

/**
 * The shape says what can be tapped: a button, a selector, a list to open and a level have no corners. A larger button is squared off a little
 * or it would look like a balloon.
 */
export const ROUND = px(28);
/** Raised buttons and lists share a slate face lit from above. A rail is recessed into the card or the glass below it. */
export const FACE = 'linear-gradient(180deg,#d5edff22,#b1d8ff09) padding-box,#263953cb';
export const RAIL = 'linear-gradient(#04102485,#04102485),var(--tile,transparent)';
export const FACE_TEXT = '#f4f8ff';
export const LIFT = '0 2px 4px #06102024';
export const round = (ground: typeof FACE | typeof RAIL) => `border-radius:${ROUND};background:${ground};
    ${ground === FACE ? `border:1px solid #d3e8ff35;border-top-color:#e9f5ff65;box-shadow:${LIFT}` : 'border:1px solid #dceeff1c'};
    -webkit-backdrop-filter:var(--frost,none);backdrop-filter:var(--frost,none)`;

/** Shared type, focus and feedback. Pressing a control must still be visible when motion is reduced. */
export const controlCss = (sel: string) => `
  ${sel}{font-family:inherit;font-weight:550;letter-spacing:0;cursor:pointer;
    transition:color .18s,background-color .18s,scale .11s,border-color .18s,filter .18s}
  ${sel}:focus-visible{outline:2px solid #dcf2ff;outline-offset:2px}
  @media(hover:hover){${sel}:not(:disabled,.dis):hover{filter:brightness(1.16)}}
  ${sel}:not(:disabled):active{scale:.97;filter:brightness(.93)}
  @media(prefers-reduced-motion:reduce){${sel}{transition:none}}`;

/** On, picked, running or warning. The rail draws this edge inside the hit area. */
export const ACTIVE = '#81d6ff';
export const TINT_EDGE = `color-mix(in srgb,var(--c,${ACTIVE}) 78%,transparent)`;
export const TINT = `background:color-mix(in srgb,var(--c,${ACTIVE}) 24%,#101f36);border-color:${TINT_EDGE};box-shadow:none;
    color:var(--c,${ACTIVE})`;
/** The classes that say so. */
const LIVE = '.on,[aria-pressed=true],.run,.sky,.live,.warn,.heat,.bad,.arm,.good';
/** Rules for the states of `sel`. An element with a colour of its own, such as a lamp's switch, says it as --c in its style. */
export const stateCss = (sel: string) => `
  ${sel}.warn{--c:${WARN}}${sel}.heat{--c:${HEAT}}${sel}:is(.bad,.arm){--c:${BAD}}${sel}.good{--c:${GOOD}}
  ${sel}:is(${LIVE}){${TINT}}`;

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
export const stillCss = `@media(prefers-reduced-motion:reduce){*,::before,::after{animation:none!important}}
  :host([still]) *,:host([still]) ::before,:host([still]) ::after{animation:none!important;transition:none!important}`;

/** Sizes include padding and border. */
export const boxSizingCss = '*{box-sizing:border-box}';

/** Takes the browser's own look off `controls` (e.g. 'button'), so they look like the rest of the card. */
export const controlResetCss = (controls = 'button') =>
  `${controls}{font-family:inherit;color:inherit;-webkit-appearance:none;appearance:none;border:0;margin:0;padding:0;cursor:pointer;background:none}`;

/** The page box: font, colours, no text selection; `extra` adds to :host (size, unit). */
const hostCss = (extra: string) =>
  `:host{display:block;position:relative;${extra};font-variant-numeric:tabular-nums;color:${TEXT};background:${NAVY};overflow:hidden;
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

const NO_BLUR = '@supports (-moz-appearance:none)';
/** Rules for browsers without good backdrop blur (Firefox), and for a card that is set to plain glass. */
export const withoutBlur = (rules: string) => `${NO_BLUR}{${rules}}`;
/** A card's CSS when it is set to plain glass: with those rules in every browser. Its own --blur does the rest, also for the cards within it. */
export const plainGlass = (css: string) =>
  `${css.split(NO_BLUR).join('@media all')}:host{${SOLID_GLASS}}::backdrop{backdrop-filter:none!important}`;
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
 * Full-page card that scrolls: host box, resets and background layers.
 *   controls    the elements whose browser look is reset
 *   portraitAt  screen width (px) below which portraitUnitCss applies; null when the card's own media query has it
 */
export const pageCss = (
  { controls = 'button', portraitAt = 760 }: {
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
  ${portraitAt ? `@media (max-width:${portraitAt}px),(orientation:portrait){${portraitUnitCss}}` : ''}
`;

// --- Animations -------------------------------------------------------------------------------

export const spinKeyframes = '@keyframes spin{to{transform:rotate(360deg)}}';
/** The light round a bulb. */
export const PULSE = breath('pulse', 0.4, 0.62);
/** For what needs somebody now. */
export const BLINK = endless('blink', LARGE, 'opacity:1', [0.5, 'opacity:.55'], [0.5, 'opacity:1']);

/** Spinning, pulsing and blinking. */
export const animationsCss = spinKeyframes + PULSE.keyframes + BLINK.keyframes;

// --- Panels and text --------------------------------------------------------------------------

/** A card (.card) and its title row (.ttl: icon and name left, a hint or small buttons right). A popup leaves --close there for its own button. */
export const cardCss = `
  .card{position:relative;min-width:0;padding:${INSET};${CARD}}
  .ttl{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:${px(8)};min-height:${px(28)};
    font-size:${TYPE.words};font-weight:600;margin-bottom:${px(12)};padding-right:var(--close,0)}
  .ttl>span:first-child{display:flex;align-items:center;gap:${px(10)};min-width:0}
  .ttl>span:first-child ha-icon{--mdc-icon-size:${px(20)};color:${SOFT}}
  .ttl>span+span{font-size:${TYPE.small};font-weight:400;color:${SOFT}}
`;

/** The name of what follows (.lbl). */
export const labelCss = `
  .lbl{display:block;font-size:${TYPE.small};color:${SOFT};margin:${px(12)} 0 ${px(6)}}
  .lbl:first-child{margin-top:0}
`;

// --- Header -----------------------------------------------------------------------------------

/**
 * The top bar: no bar behind it, a large thin title or clock (.h1) with a soft shadow and a line under it (.h2);
 * .h1.name for a page's name instead of a clock (a little smaller), then status chips on the right. .hsep and .sum: a
 * divider and a two-line summary (.s1 .s2) after the title.
 */
export const headerCss = `
  .head{position:relative;display:flex;align-items:center;flex-wrap:wrap;gap:${u(1.4)} ${u(3)};min-width:0}
  .h1{font-size:${u(14)};font-weight:300;letter-spacing:-.04em;line-height:.95;font-variant-numeric:tabular-nums;
    white-space:nowrap;text-shadow:0 1px 7px ${NAVY}40}
  .h1.name{font-size:${u(9.5)};letter-spacing:-.02em}
  .h2{font-size:${u(3.2)};opacity:.9;margin-top:${u(0.9)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .head .chips{margin-left:auto}
  .hsep{flex:0 0 1px;align-self:stretch;margin:${u(1.4)} 0;background:rgba(255,255,255,.18)}
  .sum{display:flex;flex-direction:column;gap:${u(0.8)};flex:1 1 ${u(18)};min-width:0}
  .sum .s1{font-size:${u(3.2)};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sum .s2{display:flex;align-items:center;gap:${u(1)};font-size:${u(2.5)};opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .sum .s2 ha-icon{--mdc-icon-size:${u(3.2)}}
`;

/** What goes on in the home (.chip in .chips): words on the page, in the colour of what they are about. One that leads somewhere is a button (.btn). */
export const chipsCss = `
  .chips{display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:${px(8)};min-width:0}
  .chip{display:flex;align-items:center;gap:${px(8)};min-height:${px(44)};padding:0 ${px(4)};font-size:${TYPE.words};font-weight:500;line-height:1.2;
    white-space:nowrap}
  .chip ha-icon{--mdc-icon-size:${px(20)};flex:none}
  .chip.warn{color:${WARN}}.chip.bad{color:${BAD}}.chip.good{color:${GOOD}}.chip:is(.on,.run,.sky,.live){color:${SKY}}
`;

/** Thin progress bar (.bar with an <i> filled to its width; its colour is on the <i>). */
export const barCss = `
  .bar{height:${px(6)};border-radius:${px(3)};background:#ffffff24;overflow:hidden}
  .bar i{display:block;height:100%;border-radius:inherit;background:${SKY}}
`;

/** List row (.li): icon, text, something on the right. A thin line is between two of them. */
export const listCss = `
  .li{display:flex;align-items:center;gap:${px(12)};min-height:${px(52)};padding:${px(8)} 0;border-bottom:1px solid ${EDGE};font-size:${TYPE.words}}
  .li:last-child{border-bottom:0}
  .li>ha-icon{--mdc-icon-size:${px(20)};color:${SOFT};flex:none}
  .li>span{flex:1;min-width:0}
  .li.warn>ha-icon:first-child{color:${WARN}}
  .li.bad>ha-icon:first-child{color:${BAD}}
`;

/** A sheet (.sheet), and the dimmed page (.ov) below a popup. Without blur a sheet is solid: what is behind it would be readable. */
export const sheetCss = `
  .ov{position:fixed;top:0;left:0;right:0;bottom:0;z-index:20;display:flex;align-items:center;justify-content:center;
    padding:${u(3)};background:rgba(4,8,20,.55);-webkit-backdrop-filter:${frost(6)};backdrop-filter:${frost(6)}}
  .sheet{${CARD};background:${PANEL}db}
  ${withoutBlur(`.sheet{background:${PANEL}}`)}
`;

/** Short message at the bottom of the screen (see BaseCard.toast). */
export const toastCss = `
  .toast{position:fixed;left:50%;bottom:calc(${px(28)} + ${BOTTOM_EDGE});transform:translate(-50%,${px(20)});z-index:30;
    width:max-content;max-width:calc(100vw - 16px);padding:${px(12)} ${px(20)};border-radius:${px(12)};background:${PANEL};color:${TEXT};
    border:1px solid ${EDGE};font-size:${TYPE.words};text-align:center;opacity:0;transition:opacity .3s,transform .3s;pointer-events:none;
    box-shadow:0 6px 20px rgba(2,6,18,.4)}
  .toast.on{opacity:1;transform:translate(-50%,0)}
`;

/** Full-screen warning of danger, such as smoke (.danger: big icon and a <b> line), over everything. The red behind its words blinks, and they don't. */
export const dangerCss = `
  .danger{position:absolute;top:0;left:0;right:0;bottom:0;z-index:9;display:flex;flex-direction:column;
    align-items:center;justify-content:center;gap:${u(2)};padding:${u(2)};background:${NAVY}e6;font-weight:700}
  .danger::before{content:'';position:absolute;inset:0;z-index:-1;border-radius:inherit;background:rgba(200,20,20,.9);animation:${BLINK.run}}
  .danger ha-icon{--mdc-icon-size:${u(18)}}
  .danger b{font-size:${u(7)};text-align:center;overflow-wrap:anywhere}
`;
