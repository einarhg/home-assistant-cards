// The CSS of the music library window.

import { TRAY } from '../../ui/panel.ts';
import { SKY, SKY_INK, boxSizingCss, controlResetCss, u } from '../../ui/styles.ts';

export const CSS = [
  `:host{position:absolute;top:0;left:0;right:0;bottom:0;z-index:4;display:block;--u:1vmin;color:#fff;
    font-family:var(--paper-font-body1_-_font-family,Roboto,-apple-system,sans-serif);
    -webkit-tap-highlight-color:transparent}`,
  boxSizingCss,
  `ha-icon{--mdc-icon-size:${u(5)};display:inline-flex}`,
  controlResetCss(),
  `.wrap{position:absolute;top:0;left:0;right:0;bottom:0;display:flex;flex-direction:column;
    padding:${u(2.2)} ${u(2.2)} 0;background:linear-gradient(180deg,rgba(8,12,30,.97),rgba(16,24,52,.97))}`,
  '.top{display:flex;align-items:center;flex:none}',
  `.ib{width:${u(12)};height:${u(12)};border-radius:50%;background:rgba(255,255,255,.12);display:flex;align-items:center;justify-content:center;flex:none}`,
  `.ib ha-icon{--mdc-icon-size:${u(6.5)}}`,
  `.ttl{flex:1;min-width:0;margin:0 ${u(2.4)};font-size:${u(5)};font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.seg{display:flex;flex:none;background:rgba(255,255,255,.1);border-radius:${u(6)};padding:${u(0.6)}}`,
  `.seg button{padding:${u(1.8)} ${u(3)};border-radius:${u(5)};font-size:${u(3.2)};font-weight:600;opacity:.75}`,
  `.seg button.on{background:${SKY};color:${SKY_INK};opacity:1}`,
  `.tabs{display:flex;flex:none;overflow-x:auto;margin-top:${u(2)};padding-bottom:${u(0.6)};-webkit-overflow-scrolling:touch}`,
  `.tab{display:flex;align-items:center;flex:none;padding:${u(2)} ${u(3.2)};margin-right:${u(1.4)};
    border-radius:${u(6)};background:rgba(255,255,255,.1);font-size:${u(3.4)};font-weight:600;white-space:nowrap}`,
  `.tab ha-icon{margin-right:${u(1.2)};--mdc-icon-size:${u(4.8)}}`,
  `.tab.on{background:${SKY};color:${SKY_INK}}`,
  `.sbar{display:flex;align-items:center;flex:none;margin-top:${u(2)};padding:0 ${u(3)};height:${u(11)};
    border-radius:${u(6)};background:rgba(255,255,255,.12)}`,
  `.sbar input{flex:1;min-width:0;background:none;border:0;outline:none;color:#fff;font-size:${u(4)};margin:0 ${u(2)};
    font-family:inherit;-webkit-appearance:none;appearance:none}`,
  '.sbar input::placeholder{color:rgba(255,255,255,.5)}',
  '.sbar button{opacity:.7}',
  `.dhead{display:flex;align-items:center;flex:none;margin-top:${u(2)};padding:${u(1.6)};border-radius:${u(3.4)};background:rgba(255,255,255,.08)}`,
  `.dhead .th{width:${u(13)};height:${u(13)};padding-top:0;flex:none;border-radius:${u(2)}}`,
  `.dhead .dn{flex:1;min-width:0;margin:0 ${u(2.4)};font-size:${u(4)};font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}`,
  `.pbtn{display:flex;align-items:center;flex:none;padding:${u(2.2)} ${u(3.4)};margin-left:${u(1.4)};
    border-radius:${u(6)};background:#fff;color:#111;font-weight:700;font-size:${u(3.3)}}`,
  '.pbtn.alt{background:rgba(255,255,255,.16);color:#fff}',
  `.pbtn ha-icon{margin-right:${u(1)};--mdc-icon-size:${u(5)}}`,
  '.mi{fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}.mi .f{fill:currentColor;stroke-width:1.2}',
  '.pbtn .mi{width:1.25em;height:1.25em;display:inline-block;vertical-align:-.25em;margin-right:.3em}',
  `.list{flex:1;min-height:0;overflow-y:auto;-webkit-overflow-scrolling:touch;margin-top:${u(2)};padding-bottom:${u(5)}}`,
  `.grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:${u(2.6)} ${u(2.4)}}`,
  '@media (orientation:landscape){.grid{grid-template-columns:repeat(5,minmax(0,1fr))}}',
  '.tile{position:relative;min-width:0;cursor:pointer}',
  `.th{position:relative;width:100%;padding-top:100%;border-radius:${u(2.6)};overflow:hidden;background:rgba(255,255,255,.1);transition:transform .12s}`,
  `.th ha-icon{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);--mdc-icon-size:${u(10)};opacity:.45}`,
  '.th img{position:absolute;top:0;left:0;width:100%;height:100%;object-fit:cover;display:block}',
  '.tile.round .th{border-radius:50%}',
  '.tile:active .th{transform:scale(.95)}',
  `.tname{font-size:${u(3.1)};font-weight:600;margin-top:${u(1.2)};line-height:1.2;max-height:2.4em;overflow:hidden}`,
  `.more{position:absolute;top:${u(1.2)};right:${u(1.2)};width:${u(9)};height:${u(9)};border-radius:50%;
    background:rgba(0,0,0,.6);display:flex;align-items:center;justify-content:center}`,
  `.more ha-icon{--mdc-icon-size:${u(5)}}`,
  `.row{display:flex;align-items:center;width:100%;padding:${u(1.4)} ${u(0.6)};border-bottom:1px solid rgba(255,255,255,.07);cursor:pointer}`,
  `.row .th{width:${u(11)};height:${u(11)};padding-top:0;flex:none;border-radius:${u(1.6)}}`,
  `.row .th ha-icon{--mdc-icon-size:${u(6)}}`,
  `.rt{flex:1;min-width:0;margin-left:${u(2.4)}}`,
  `.rt b{display:block;font-size:${u(3.6)};font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.rt span{display:block;font-size:${u(3)};opacity:.65;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.row>ha-icon{opacity:.6;margin-left:${u(1.4)}}`,
  '.row:active{background:rgba(255,255,255,.08)}',
  `.gh{font-size:${u(3.8)};font-weight:700;margin:${u(3.4)} 0 ${u(1.6)}}`,
  '.gh:first-child{margin-top:0}',
  `.msg{text-align:center;opacity:.7;font-size:${u(3.8)};padding:${u(10)} ${u(4)}}`,
  `.spin{width:${u(9)};height:${u(9)};margin:${u(10)} auto;border-radius:50%;border:${u(1)} solid rgba(255,255,255,.2);
    border-top-color:#fff;animation:sp 1s linear infinite}`,
  '@keyframes sp{to{transform:rotate(360deg)}}',
  `.moreb{display:block;margin:${u(3.4)} auto 0;padding:${u(2.4)} ${u(6)};border-radius:${u(6)};
    background:rgba(255,255,255,.12);font-weight:600;font-size:${u(3.4)}}`,
  `.toast{position:absolute;left:50%;bottom:${u(4)};transform:translateX(-50%);padding:${u(2.2)} ${u(4.4)};
    border-radius:${u(6)};background:rgba(255,255,255,.96);color:#111;font-weight:600;font-size:${u(3.4)};opacity:0;
    transition:opacity .3s;pointer-events:none;white-space:nowrap;max-width:90%;overflow:hidden;text-overflow:ellipsis;
    box-shadow:0 ${u(1)} ${u(4)} rgba(0,0,0,.4)}`,
  '.toast.on{opacity:1}',
  '.toast.err{background:#e5484d;color:#fff}',
].join('');

/** As part of a page: the page's own card is round it. */
export const EMBEDDED_CSS = `
  :host{--u:4.2px;z-index:0}
  .wrap{padding:0;background:none}
  .bar{display:flex;align-items:center;gap:8px;flex:none}
  .bar .ttl{margin:0 4px;font-size:16px}
  .bar button{flex:none;width:52px;height:52px;border-radius:17px;background:${TRAY};color:#acd7ff;display:grid;place-items:center;--mdc-icon-size:24px}
  .bar button[aria-pressed=true]{background:${SKY};color:${SKY_INK}}
  .bar .go{background:${SKY};color:${SKY_INK}}
  .bar .mi{width:24px;height:24px}
  .bar nav{flex:1;min-width:0;display:flex;padding:4px;gap:4px;border-radius:17px;background:${TRAY}}
  .bar nav button{flex:1 1 auto;width:auto;min-width:0;height:44px;padding:0 4px;border-radius:13px;background:none;
    color:inherit;font-size:14px;font-weight:500}
  .bar nav button[aria-pressed=true]{background:${SKY}}
  .bar .sbar{flex:1;min-width:0;height:52px;margin:0;padding:0 14px;border-radius:17px;background:${TRAY}}
  .bar .sbar input{font-size:16px}
  .bar .sbar button{width:32px;height:44px;background:none;color:inherit}
  .list{margin-top:14px;padding:2px 2px 28px;scrollbar-width:none;
    -webkit-mask:linear-gradient(#000 calc(100% - 36px),#0000);mask:linear-gradient(#000 calc(100% - 36px),#0000)}
  .grid{grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:16px 14px}
  .th{border-radius:12px}
  .tt{padding-top:7px;min-height:44px}
  .tname{position:relative;margin:0;font-weight:500;line-height:1.3;white-space:nowrap;text-overflow:ellipsis}
  .tt[data-a] .tname{width:fit-content;max-width:100%;padding-right:16px}
  .tname ha-icon{position:absolute;top:0;right:-2px;--mdc-icon-size:17px;color:#8ea0c4}
  .tby{font-size:13px;line-height:1.3;color:#a9b7d2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .round{text-align:center}
  .msg{padding:24px 0;font-size:15px}
  .toast{bottom:14px}
  :host([shelf]){position:static}
  :host([shelf]) .wrap{position:relative}
  :host([shelf]) .list{flex:none;display:flex;gap:12px;min-height:151px;margin:12px -15px 0;padding:3px 15px 0;overflow:auto hidden;-webkit-mask:none;mask:none}
  :host([shelf]) .grid{display:contents}
  :host([shelf]) :is(.tile,.row){flex:0 0 104px;width:104px}
  :host([shelf]) .row{display:block;padding:0;border:0}
  :host([shelf]) .row .th{width:100%;height:auto;padding-top:100%;border-radius:12px}
  :host([shelf]) .rt{margin:7px 0 0}
  :host([shelf]) .rt b{font-size:13px;font-weight:500;line-height:1.3}
  :host([shelf]) .rt span{font-size:13px;line-height:1.3;color:#a9b7d2;opacity:1}
  :host([shelf]) :is(.gh,.row>ha-icon){display:none}
  :host([shelf]) :is(.msg,.spin){margin:auto}
  :host([shelf]) .moreb{flex:none;align-self:center;margin:0}
  @media(max-width:599px){
    .bar nav button{font-size:13px;padding:0 2px}
    :host([shelf]) .list{min-height:129px;margin-top:10px}
    :host([shelf]) .tt{min-height:32px}
    :host([shelf]) :is(.tile,.row){flex-basis:94px;width:94px}
    :host([shelf]) :is(.tby,.rt span){display:none}
  }
`;
