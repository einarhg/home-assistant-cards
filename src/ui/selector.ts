// The selector: one of several is picked, and a tap picks another. Tabs, floors, robots, how to clean, how far back a chart goes, speakers
// and filters are all this. It is a round rail, as high as a button, and what is picked lies in it like a drop: the same tint and edge that a
// button has when it is on. And the list to open, for more choices than fit beside each other: a button with a chevron.
//
//   .pick          the rail, with a button for each choice in it. The picked one has aria-pressed or aria-current
//   .pick.small    beside something that matters more
//   .pick.column   one below the other
//   <select>       looks the same everywhere, without a class

import { AZURE, INK, px, RAIL, RAIL_EDGE, round, ROUND, SKY, TEXT, TINT, TYPE } from './styles.ts';

/** A list's chevron. A <select> has no room for an icon inside it. */
const CHEVRON = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='${
  TEXT.replace('#', '%23')}' d='M7.4 8.6 12 13.2l4.6-4.6L18 10l-6 6-6-6z'/%3E%3C/svg%3E")`;
const PICKED = ':is([aria-pressed=true],[aria-current])';

export const selectorCss = `
  .pick{display:flex;flex-wrap:wrap;min-width:0;${round(RAIL)};border:0;box-shadow:inset 0 0 0 1px ${RAIL_EDGE}}
  .pick:empty{display:none}
  /* A finger has all of the rail's height. The drop is a little smaller, so it lies in the rail. */
  .pick>button{-webkit-appearance:none;appearance:none;position:relative;margin:0;flex:1 1 0;display:flex;align-items:center;justify-content:center;
    gap:${px(8)};min-width:min-content;min-height:${px(44)};padding:0 ${px(10)};border:${px(3)} solid transparent;border-radius:${ROUND};background:none;
    background-clip:padding-box;color:#cfe3f5;font-family:inherit;font-size:${TYPE.words};font-weight:500;line-height:1.2;white-space:nowrap;cursor:pointer;
    transition:background .3s,color .3s}
  .pick>button ha-icon{--mdc-icon-size:${px(20)};flex:none}
  .pick>button${PICKED}{${TINT};background-clip:padding-box;border-color:transparent;
    box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--c,${SKY}) 75%,transparent)}
  .pick>button:active{scale:.97}
  .pick>button:focus-visible{outline:2px solid ${SKY};outline-offset:2px;z-index:2}
  .pick>button:disabled,.pick.dis{opacity:.45;cursor:default}
  .pick.dis{pointer-events:none}
  .pick.small{flex:none;width:max-content;max-width:100%}
  .pick.small>button{flex:none;min-height:${px(32)};border-width:${px(2)};font-size:${TYPE.small}}
  /* Small to look at, and still large enough for a finger. */
  .pick.small>button::after{content:'';position:absolute;inset:${px(-8)} 0}
  .pick.column{flex-flow:column;border-radius:${px(22)}}
  select{-webkit-appearance:none;appearance:none;min-width:0;width:100%;height:${px(44)};padding:0 ${px(40)} 0 ${px(18)};${round(AZURE)};
    background:${CHEVRON} right ${px(14)} center/${px(20)} no-repeat,${AZURE};color:${TEXT};
    font-family:inherit;font-size:${TYPE.words};font-weight:500;cursor:pointer}
  select option{color:${INK};background:#fff}
  select:focus-visible{outline:2px solid ${SKY};outline-offset:2px}
  select:disabled{opacity:.45;cursor:default}
`;
