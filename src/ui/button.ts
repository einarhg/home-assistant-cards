// The button: everything somebody taps that isn't a selector (selector.ts), a level (level-bar.ts) or a room on the plan. A card says
// which one it is and gives it a place, never a colour, a corner or a size of its own.
//
//   .btn           a word, a symbol or both, on a card or on the page itself
//   .btn.go        what most people came for: all blue, one on a card
//   .btn.quiet     no ground: a way on, or one of many in a row, such as a player's
//   .btn.round     a symbol alone
//   .btn.tile      the symbol above the word, where a button is as large as its place
//   .btn.wide      the symbol, then the name with a line below it
//   .btn.large     for what is tapped most
//                  These three are larger than the others, and squared off a little
//   .on .warn …    it is on, or it warns (stateCss)
//   .dis, disabled it does nothing now

import { twoTapCss } from './confirm-tap.ts';
import { AZURE, CORNER, px, round, SKY, SKY_INK, SOFT, stateCss, TEXT, TYPE } from './styles.ts';

export const buttonCss = `${twoTapCss}
  .btn{-webkit-appearance:none;appearance:none;margin:0;display:inline-flex;align-items:center;justify-content:center;gap:${px(8)};flex:none;
    min-width:0;min-height:${px(44)};padding:${px(4)} ${px(14)};${round(AZURE)};color:${TEXT};
    font-family:inherit;font-size:${TYPE.words};font-weight:500;line-height:1.2;text-align:center;cursor:pointer;
    transition:background .3s,border-color .3s,color .3s,opacity .3s,scale .12s}
  .btn ha-icon{--mdc-icon-size:${px(20)};flex:none;color:var(--ac,inherit)}
  .btn>span{min-width:0;overflow-wrap:anywhere}
  .btn>b:empty{display:none}
  .btn small{display:block;font-size:${TYPE.small};font-weight:400;color:${SOFT}}
  .btn:active{scale:.95}
  .btn:focus-visible{outline:2px solid ${SKY};outline-offset:2px}
  .btn.large{min-height:${px(56)}}
  .btn.round{width:${px(44)};height:${px(44)};padding:0;border-radius:50%}
  .btn.round.large{width:${px(56)};height:${px(56)}}
  .btn.large ha-icon{--mdc-icon-size:${px(24)}}
  .btn.tile{flex-direction:column;gap:${px(6)};min-height:${px(72)};padding:${px(8)} ${px(6)}}
  .btn.tile ha-icon{--mdc-icon-size:${px(24)}}
  .btn.wide{justify-content:flex-start;gap:${px(12)};min-height:${px(56)};padding-inline:${px(18)};text-align:left}
  .btn.quiet{border-color:transparent;background:none;-webkit-backdrop-filter:none;backdrop-filter:none;color:${SKY}}
  .btn.quiet.round{color:${TEXT}}
  .btn.go{border-color:transparent;background:${SKY};color:${SKY_INK};font-weight:600}
  .btn:is(.tile,.wide,.large):not(.round){border-radius:${CORNER}}
  ${stateCss('.btn')}
  .btn.quiet:is(.on,[aria-pressed=true]){border-color:transparent;background:none}
  .btn:is(.go,.on,.run,.warn,.bad,.arm) small{color:inherit;opacity:.85}
  .btn:is(:disabled,.dis){opacity:.45;pointer-events:none}
  /* A row of them, all as wide as each other. */
  .btns{display:flex;flex-wrap:wrap;gap:${px(8)}}
  .btns>.btn{flex:1 1 0;min-width:min-content}
`;
