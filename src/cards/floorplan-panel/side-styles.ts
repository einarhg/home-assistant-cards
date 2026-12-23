// The side panel: music, the weather and the robot’s button.

import { playerCss } from '../../features/music/music.ts';
import { u } from '../../ui/styles.ts';

export const sideCss = [
  // Music: the shared player (side panel and popup); the popup's box and its row of speakers
  playerCss,
  '#rc-mu{padding:0;background:none;border:0;-webkit-backdrop-filter:none;backdrop-filter:none}',
  '.mu-row{display:flex;gap:calc(var(--u)*1);overflow-x:auto;scrollbar-width:none;min-height:calc(var(--u)*4.6)}',
  '.mu-row::-webkit-scrollbar{display:none}',
  '.mu-row ha-icon{--mdc-icon-size:calc(var(--u)*2.4)}',
  '.mu-row .playing ha-icon{color:#7dd3fc}',
  '.fx:active,.bd:active,.spk:active,.rchip:active,.chip[data-more]:active{scale:.92}',
  '.mu-row button.pend{animation:blink 1s infinite}',
  // Summary header and side panel
  '.side{display:none}',
  '.main{flex:1 1 auto;display:flex;gap:calc(var(--u)*1.8);min-height:0}',
  ':host(.v2:not(.isport)) .side{display:flex;flex:0 0 var(--rail-width);flex-direction:column;gap:calc(var(--u)*1.2);min-height:0}',
  `.rc{flex:0 0 auto;padding:${u(1.6)} ${u(2)};display:flex;flex-direction:column;gap:${u(1.3)};min-height:0}`,
  '.rc.grow{flex:1 1 auto}',
  '.rc button:active{scale:.94}',
  '.rc-row{display:flex;align-items:center;gap:calc(var(--u)*1.4)}',
  '.rc-hd{display:flex;align-items:center;justify-content:space-between;gap:calc(var(--u)*1)}',
  '.rc-grow{flex:1 1 auto;min-width:0}',
  // Weather card and phone layout
  '#rc-wx{overflow:hidden}',
  '.wx-now{display:flex;align-items:center;gap:calc(var(--u)*1.4);cursor:pointer}',
  '.wx-now>ha-icon{--mdc-icon-size:calc(var(--u)*5);flex:0 0 auto}',
  '.wx-t{font-size:calc(var(--u)*4.6);font-weight:300;line-height:1;flex:0 0 auto}',
  '.wx-c{font-size:calc(var(--u)*1.75);font-weight:600}',
  `.wx-hrs{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:calc(var(--u)*.3);padding:calc(var(--u)*1) 0;
    border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid rgba(255,255,255,.08)}`,
  '.wx-h{display:flex;flex-direction:column;align-items:center;gap:calc(var(--u)*.45);font-size:calc(var(--u)*1.3)}',
  '.wx-h span{opacity:.65}',
  '.wx-h b{font-weight:600;font-size:calc(var(--u)*1.5)}',
  '.wx-h ha-icon{--mdc-icon-size:calc(var(--u)*2.4)}',
  '.wx-h i{font-style:normal;color:#7dd3fc;font-size:calc(var(--u)*1.15);height:calc(var(--u)*1.4);line-height:calc(var(--u)*1.4)}',
  '.wx-days{display:flex;flex-direction:column;gap:calc(var(--u)*.5)}',
  `.wx-d{display:grid;
    grid-template-columns:calc(var(--u)*6.4) calc(var(--u)*2.8) calc(var(--u)*3.4) minmax(0,1fr) calc(var(--u)*3.4);
    align-items:center;gap:calc(var(--u)*1);font-size:calc(var(--u)*1.55)}`,
  '.wx-d ha-icon{--mdc-icon-size:calc(var(--u)*2.4)}',
  '.wx-lo{opacity:.6;text-align:right}',
  '.wx-hi{font-weight:600}',
  '.wx-bar{position:relative;height:calc(var(--u)*.6);border-radius:calc(var(--u)*.3);background:rgba(255,255,255,.1)}',
  '.wx-bar i{position:absolute;top:0;bottom:0;border-radius:calc(var(--u)*.3);background:linear-gradient(90deg,#7dd3fc,#fcd38d);min-width:calc(var(--u)*.6)}',
  ':host(.v2.isport) .main{flex-direction:column}',
  ':host(.v2.isport) .stage{flex:0 0 auto;height:calc(var(--stH,60vh) - var(--tools))}',
  ':host(.v2.isport) .side{display:flex;flex-direction:column;gap:calc(var(--u)*1.2);--u:min(9px,calc(100vw / 44));padding-bottom:calc(var(--u)*1)}',
  '@keyframes sfade{from{opacity:0}to{opacity:1}}',
  // Side panel: vacuum button, music card, buttons
  '#rc-vac{padding:0;background:none;border:0;overflow:visible}',
  `.rc .rc-vb{width:100%;min-height:${u(7.6)};padding:${u(1.2)} ${u(2)} ${u(1.2)} ${u(1.3)};text-align:left;font-weight:400}`,
  '.rc-vb .rc-grow{display:flex;flex-direction:column;gap:calc(var(--u)*.25)}',
  `.rc-vi{flex:0 0 auto;width:calc(var(--u)*4.8);height:calc(var(--u)*4.8);border-radius:50%;display:flex;
    align-items:center;justify-content:center;background:rgba(255,255,255,.14);transition:background .4s}`,
  '.rc-vi ha-icon{--mdc-icon-size:calc(var(--u)*2.6)}',
  '.rc-vb.go .rc-vi{background:rgba(6,32,51,.12)}',
  '.rc-vt{font-size:calc(var(--u)*1.85);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-vs{font-size:calc(var(--u)*1.4);opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-vb .rc-vc{flex:0 0 auto;--mdc-icon-size:calc(var(--u)*2.6);opacity:.8}',
  '.rc-h{font-size:calc(var(--u)*1.95);font-weight:600}',
  '.rc-k{font-size:calc(var(--u)*1.3);letter-spacing:.08em;text-transform:uppercase;opacity:.62;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-s{font-size:calc(var(--u)*1.55);opacity:.7;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-h.sm{font-size:calc(var(--u)*1.7)}',
].join('');
