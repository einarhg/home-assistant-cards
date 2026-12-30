// The CSS of the music library window. On its own it fills a wall panel, and is drawn at that scale.

import { LARGE, paced } from '../../ui/beat.ts';
import { buttonCss } from '../../ui/button.ts';
import { selectorCss } from '../../ui/selector.ts';
import { boxSizingCss, controlResetCss, EDGE, FAINT, LOOSE, NAVY, PANEL, px, SOFT, stillCss, TEXT, toastCss, TYPE, WELL } from '../../ui/styles.ts';

export const CSS = [
  `:host{position:absolute;top:0;left:0;right:0;bottom:0;z-index:4;display:block;--s:calc(1vmin*.26667);color:${TEXT};
    font-family:var(--paper-font-body1_-_font-family,Roboto,-apple-system,sans-serif);
    -webkit-tap-highlight-color:transparent}`,
  boxSizingCss,
  `ha-icon{--mdc-icon-size:${px(20)};display:inline-flex}`,
  controlResetCss(),
  buttonCss, selectorCss, toastCss,
  `.wrap{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;
    padding:${px(8)} ${px(10)} 0;background:linear-gradient(${NAVY},${PANEL})}`,
  '.top{display:flex;align-items:center;flex:none}.top .pick{flex:none}',
  `.ttl{flex:1;min-width:0;margin:0 ${px(10)};font-size:${TYPE.title};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.tabs{flex:none;flex-wrap:nowrap;overflow-x:auto;margin-top:${px(8)};scrollbar-width:none}`,
  `.tabs>button{flex:1 0 auto;padding:0 ${px(12)}}`,
  `.sbar{display:flex;align-items:center;flex:none;margin-top:${px(8)};padding:0 ${px(12)};height:${px(46)};border-radius:${px(12)};background:${WELL};
    border:1px solid #ffffff66}`,
  `.sbar input{flex:1;min-width:0;background:none;border:0;outline:none;color:${TEXT};font-size:max(16px,${TYPE.words});margin:0 ${px(8)};
    font-family:inherit;-webkit-appearance:none;appearance:none}`,
  `.sbar:focus-within{outline:2px solid ${TEXT};outline-offset:-2px}`,
  `.sbar input::placeholder{color:${FAINT}}`,
  `.sbar button{width:${px(32)};height:${px(44)};color:${SOFT}}`,
  `.dhead{display:flex;align-items:center;flex:none;gap:${px(8)};margin-top:${px(8)}}`,
  `.dhead .th{width:${px(50)};height:${px(50)};padding-top:0;flex:none}`,
  `.dhead .dn{flex:1;min-width:0;font-size:${TYPE.words};font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  `.mi{width:${px(20)};height:${px(20)};fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}
  .mi .f{fill:currentColor;stroke-width:1.2}`,
  `.list{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;margin-top:${px(8)};padding-bottom:${px(19)}}`,
  `.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${px(10)}}`,
  '@media (orientation:landscape){.grid{grid-template-columns:repeat(5,minmax(0,1fr))}}',
  '.tile{position:relative;min-width:0}',
  ':is(.tile,.cover,.tt,.row){text-align:left}:is(button.tile,.cover,button.tt){display:block;width:100%}',
  `.th{position:relative;width:100%;padding-top:100%;border-radius:${px(12)};overflow:hidden;background:#ffffff1a;transition:transform .12s}`,
  `.th ha-icon{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);--mdc-icon-size:${px(38)};opacity:.45}`,
  '.th img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;display:block}',
  '.tile.round .th{border-radius:50%}',
  ':is(button.tile,.cover):active .th{transform:scale(.95)}',
  `.tname{font-size:${TYPE.small};font-weight:600;margin-top:${px(4)};line-height:1.2;max-height:2.4em;overflow:hidden}`,
  `.more{position:absolute;top:${px(5)};right:${px(5)};width:${px(34)};height:${px(34)};border-radius:50%;
    background:${NAVY}d9;display:flex;align-items:center;justify-content:center}`,
  `.row{display:flex;align-items:center;width:100%;padding:${px(5)} ${px(2)};border-bottom:1px solid ${EDGE}}`,
  `.row .th{width:${px(42)};height:${px(42)};padding-top:0;flex:none}`,
  `.row .th ha-icon{--mdc-icon-size:${px(22)}}`,
  `.rt{flex:1;min-width:0;margin-left:${px(10)}}`,
  `.rt b{display:block;font-size:${TYPE.words};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.rt span{display:block;font-size:${TYPE.small};color:${SOFT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.row>ha-icon{color:${SOFT};margin-left:${px(6)}}`,
  '.row:active{background:rgba(255,255,255,.08)}',
  `.gh{font-size:${TYPE.words};font-weight:600;margin:${px(13)} 0 ${px(6)}}`,
  '.gh:first-child{margin-top:0}',
  `.msg{text-align:center;color:${SOFT};font-size:${TYPE.words};padding:${px(38)} ${px(15)}}`,
  `.spin{width:${px(34)};height:${px(34)};margin:${px(38)} auto;border-radius:50%;border:${px(4)} solid rgba(255,255,255,.2);
    border-top-color:#fff;animation:${paced('sp', 1, LARGE)}}`,
  '@keyframes sp{to{transform:rotate(360deg)}}',
  `.moreb{display:flex;margin:${px(13)} auto 0}`,
  '.toast{position:absolute;bottom:14px;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis}',
  '.toast.err{background:#a5232c}',
  stillCss,
].join('');

/** Over a page: no frame, large covers, and buttons that stand out from what is behind them. */
export const EMBEDDED_CSS = `
  :host{position:relative;inset:auto;--s:1px;${LOOSE};z-index:0}
  .wrap{padding:0;background:none}
  .bar{display:flex;align-items:center;gap:8px;flex:none;padding-right:var(--close,0)}
  .bar .ttl{margin:0 4px;font-size:16px}
  .bar .pick{flex:0 1 520px}
  .bar .pick>button{flex:1 1 auto;padding:0 4px}
  .bar .sbar{flex:1;min-width:0;margin:0;background:${NAVY}eb}
  .list{margin-top:14px;padding:2px 2px 28px;scrollbar-width:none;overscroll-behavior:contain;
    -webkit-mask:linear-gradient(#000 calc(100% - 36px),#0000);mask:linear-gradient(#000 calc(100% - 36px),#0000)}
  .grid{grid-template-columns:repeat(auto-fill,minmax(var(--cover,138px),1fr));gap:18px 16px}
  .th{box-shadow:0 4px 14px #0006}
  .tt{padding-top:7px;min-height:44px;text-shadow:0 1px 4px ${NAVY},0 0 12px ${NAVY}}
  .tname{position:relative;margin:0;font-weight:500;line-height:1.3;white-space:nowrap;text-overflow:ellipsis}
  .cover{position:relative}
  .cover .go{position:absolute;right:8px;bottom:8px;display:grid;place-items:center;width:32px;height:32px;border-radius:50%;background:${NAVY}d9;
    --mdc-icon-size:18px}
  .cover .mi{width:18px;height:18px}
  .tt[data-a]{text-shadow:0 1px 4px #061326,0 0 10px #061326}
  .tt[data-a] .tname{width:fit-content;max-width:100%;padding-right:16px}
  .tname ha-icon{position:absolute;top:0;right:-2px;--mdc-icon-size:17px;color:${FAINT}}
  .tby{font-size:13px;line-height:1.3;color:${SOFT};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .tile.round{text-align:center}
  @media(max-width:599px){.bar .pick>button{font-size:13px;padding:0 2px}}
`;
