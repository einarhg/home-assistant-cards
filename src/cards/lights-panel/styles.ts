// The lights panel's CSS: the shared house style, then its own parts (room cards, light tiles, the
// adjust sheet's colour controls).

import { levelBarRowCss } from '../../shared/level-bar.ts';
import { cardCss, chipsCss, headerCss, labelCss, pageCss, pillCss, roundButtonCss, selectCss, sheetCss, toastCss, u } from '../../shared/styles.ts';

export const CSS = [
  pageCss({ maxWidth: 1600, controls: 'button,select' }),
  cardCss({ titles: false }),
  headerCss,
  chipsCss,
  labelCss,
  pillCss,
  roundButtonCss,
  levelBarRowCss,
  selectCss,
  sheetCss,
  toastCss,
  // Room cards: header row (icon, name, adjust, power), brightness, scenes, light tiles
  `.rooms{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,${u(80)}),1fr));gap:${u(2)};align-items:start}`,
  '.room{transition:border-color .4s}',
  '.room.on{border-color:color-mix(in srgb,var(--g) 35%,rgba(255,255,255,.12))}',
  `.rh{display:flex;align-items:center;gap:${u(1.4)}}`,
  `.ri{width:${u(7.6)};height:${u(7.6)};border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08);flex:none;transition:background .4s,box-shadow .4s}`,
  `.ri ha-icon{--mdc-icon-size:${u(3.6)};opacity:.7}`,
  `.room.on .ri{background:color-mix(in srgb,var(--g) 28%,transparent);box-shadow:0 0 ${u(1.8)} color-mix(in srgb,var(--g) 35%,transparent)}`,
  '.room.on .ri ha-icon{opacity:1;color:var(--g)}',
  '.rt{flex:1;min-width:0;cursor:pointer}',
  `.rt b{display:block;font-size:${u(2.8)};font-weight:600}`,
  `.rt span{font-size:${u(2)};opacity:.65}`,
  `.pw{width:${u(7.6)};height:${u(7.6)};border-radius:50%;background:rgba(255,255,255,.1);color:rgba(255,255,255,.6);display:flex;align-items:center;justify-content:center;flex:none;transition:background .4s,color .4s,box-shadow .4s,scale .12s}`,
  `.pw ha-icon{--mdc-icon-size:${u(3.6)}}`,
  `.pw.on{background:var(--g);color:#1a1208;box-shadow:0 0 ${u(2.4)} color-mix(in srgb,var(--g) 60%,transparent)}`,
  '.pw:active{scale:.9}',
  // brightness, warmth and colour: the shared level bar
  `.room>.lvb{margin-top:${u(1.8)}}.sheet .lvb{margin-top:${u(1.6)}}`,
  `.scn{display:grid;grid-template-columns:repeat(auto-fill,minmax(${u(20)},1fr));gap:${u(0.8)};margin-top:${u(1.6)}}`,
  '.scn .pill{width:100%}',
  '.sc ha-icon{opacity:.8}',
  // Light tiles: a fill as wide as the brightness, the bulb in a round well
  `.lts{display:grid;grid-template-columns:repeat(auto-fill,minmax(${u(24)},1fr));gap:${u(0.8)};margin-top:${u(1.6)}}`,
  `.lt{position:relative;display:flex;align-items:center;gap:${u(1.2)};min-height:${u(7)};padding:${u(0.8)} ${u(0.8)} ${u(0.8)} ${u(1.1)};border-radius:${u(2.2)};background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);cursor:pointer;min-width:0;transition:background .4s,border-color .4s,scale .12s}`,
  '.lt:active{scale:.96}',
  '.lt.on{background:linear-gradient(90deg,color-mix(in srgb,var(--g) 26%,transparent),color-mix(in srgb,var(--g) 8%,transparent));border-color:color-mix(in srgb,var(--g) 38%,transparent)}',
  '.lt.na{opacity:.4}',
  `.dot{width:${u(4.6)};height:${u(4.6)};border-radius:50%;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08);transition:background .4s,box-shadow .4s}`,
  `.dot ha-icon{--mdc-icon-size:${u(2.6)};opacity:.6}`,
  `.lt.on .dot{background:color-mix(in srgb,var(--g) 30%,transparent);box-shadow:0 0 ${u(1.8)} color-mix(in srgb,var(--g) 40%,transparent)}`,
  '.lt.on .dot ha-icon{color:var(--g);opacity:1}',
  '.lx{flex:1;min-width:0}',
  `.ln{font-size:${u(2)};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.lp{font-size:${u(1.7)};opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.lt .tb{width:${u(5)};height:${u(5)};background:none}`,
  `.lt .tb ha-icon{--mdc-icon-size:${u(2.8)};opacity:.65}`,
  // Adjust sheet: header, white and colour buttons, effect list
  `.sh{display:flex;align-items:center;gap:${u(1.4)};padding-right:${u(7)}}`,
  `.sh .rt b{font-size:${u(3.2)}}`,
  `.sheet .lbl{margin-top:${u(2.4)}}`,
  `.sw{display:flex;flex-wrap:wrap;gap:${u(1)};margin-top:${u(1.2)}}`,
  `.swb{width:${u(6.4)};height:${u(6.4)};border-radius:50%;border:2px solid rgba(255,255,255,.25);transition:scale .12s}`,
  '.swb:active{scale:.88}',
  `.wb{display:flex;gap:${u(0.8)};margin-top:${u(1.2)}}`,
  `.wb button{flex:1;height:${u(5.4)};border-radius:${u(2.7)};font-size:${u(2)};font-weight:600;color:#111}`,
  `.selw{margin-top:${u(1)}}`,
  `.filters{display:flex;flex-wrap:wrap;gap:7px}
  .filters button{min-height:44px;padding:0 15px;background:#142442a6;border:1px solid #c2dfff26;border-radius:15px;font-size:15px}
  .filters button[aria-pressed=true]{background:#7dd3fc;color:#062033;font-weight:600}
  .filters button:hover{border-color:#7dd3fc}
  .rooms{grid-template-columns:repeat(auto-fit,minmax(min(100%,400px),1fr))}
  .rooms.focused{grid-template-columns:minmax(0,960px);justify-content:center}
  .rooms .room[hidden]{display:none}
  .wrap .room.on{background:radial-gradient(ellipse at top left,color-mix(in srgb,var(--g) 16%,transparent),transparent 68%),#101d34dc;border-color:color-mix(in srgb,var(--g) 38%,transparent)}
  .room .rh .rb,.room .pw,.room .scn .pill,.room .tb{min-width:44px;min-height:44px}
  .room .rt b{font-size:20px}.room .rt span,.room .lp{font-size:13px}
  .room .ln,.room .scn .pill{font-size:14px}
  .room .lvb{--lvb-h:52px;border-radius:15px}
  .room .lt{border-radius:15px;min-height:58px}
  @container(max-width:620px){.filters{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}.filters button{flex:none}
  .head .chips{display:grid;grid-template-columns:1fr 1fr;width:100%}.wrap .head .chip{padding:7px;justify-content:center}}
  `,
].join('');
