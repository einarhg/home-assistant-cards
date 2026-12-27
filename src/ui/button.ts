// The button: everything somebody taps that isn't a selector (selector.ts), a level (level-bar.ts) or a room on the plan. A card says
// which one it is and gives it a place, never a colour, a corner or a size of its own.
//
//   .btn           a word, a symbol or both, on a card or on the page itself
//   .btn.go        what most people came for: all blue, one on a card
//   .btn.quiet     a text link, or a flatter round key in a player's transport
//   .btn.round     a symbol alone
//   .btn.tile      the symbol above the word, where a button is as large as its place
//   .btn.wide      the symbol, then the name with a line below it
//   .btn.large     for what is tapped most
//                  These three are larger than the others, and squared off a little
//   .on .warn …    it is on, or it warns (stateCss)
//   .dis, disabled it does nothing now

import { twoTapCss } from './confirm-tap.ts';
import { controlCss, FACE, FACE_TEXT, px, round, SKY, SKY_INK, stateCss, TYPE } from './styles.ts';

export const buttonCss = `${twoTapCss}${controlCss('.btn')}
  .btn{-webkit-appearance:none;appearance:none;margin:0;display:inline-flex;align-items:center;justify-content:center;gap:${px(8)};flex:none;
    min-width:0;min-height:${px(44)};padding:${px(4)} ${px(14)};${round(FACE)};color:${FACE_TEXT};
    font-size:${TYPE.words};line-height:1.2;text-align:center}
  .btn ha-icon{--mdc-icon-size:${px(20)};flex:none;color:var(--ac,inherit)}
  .btn>span{min-width:0;overflow-wrap:anywhere}
  .btn>b:empty{display:none}
  .btn small{display:block;font-size:${TYPE.small};font-weight:400;color:#c2d2e5}
  .btn.large{min-height:${px(56)}}
  .btn.round{width:${px(44)};height:${px(44)};padding:0;border-radius:50%}
  .btn.round.large{width:${px(56)};height:${px(56)}}
  .btn.large ha-icon{--mdc-icon-size:${px(24)}}
  .btn.tile{flex-direction:column;gap:${px(6)};min-height:${px(72)};padding:${px(8)} ${px(6)}}
  .btn.tile ha-icon{--mdc-icon-size:${px(24)}}
  .btn.wide{justify-content:flex-start;gap:${px(12)};min-height:${px(56)};padding-inline:${px(18)};text-align:left}
  .btn.quiet{box-shadow:none}
  .btn.quiet:not(.round){border-color:transparent;background:none;-webkit-backdrop-filter:none;backdrop-filter:none;color:${SKY}}
  .btn.go{border-color:#a5e5ff;background:linear-gradient(#97dfff,#75ccfa);color:${SKY_INK};box-shadow:none}
  .btn:is(.tile,.wide,.large):not(.round){border-radius:${px(19)}}
  ${stateCss('.btn')}
  .btn:is(.go,.on,.run,.warn,.bad,.arm) small{color:inherit}
  .btn:is(:disabled,.dis){opacity:.45;pointer-events:none}
  /* A row of them, all as wide as each other. */
  .btns{display:flex;flex-wrap:wrap;gap:${px(8)}}
  .btns>.btn{flex:1 1 0;min-width:min-content}
`;
