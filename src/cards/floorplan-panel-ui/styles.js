// CSS for the dashboard parts (the map card puts it in its shadow root through _uiCss()).

export const UI_CSS = [
  ':host(.v2:not(.isport)) .side{overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain}:host(.v2:not(.isport)) .side::-webkit-scrollbar{display:none}:host(.v2) .side>.rc{flex-shrink:0}#rc-li{flex:1 0 auto}',
  '.rc-lg{display:flex;flex-direction:column;gap:calc(var(--u)*.7)}',
  '.rc-lr{position:relative;flex:0 0 auto;display:grid;grid-template-columns:calc(var(--u)*4.4) minmax(0,1fr) auto;align-items:center;gap:calc(var(--u)*1.2);min-height:calc(var(--u)*6.2);padding:calc(var(--u)*.6) calc(var(--u)*1.5) calc(var(--u)*.6) calc(var(--u)*1.1);box-sizing:border-box;border-radius:calc(var(--u)*2);background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.07);overflow:hidden;cursor:pointer;touch-action:pan-y;user-select:none;-webkit-user-select:none;transition:border-color .4s}',
  '.rc-lr.on{border-color:rgba(var(--lc),.38)}',
  '.rc-lr>b{position:absolute;left:0;top:0;bottom:0;width:var(--lp,0%);background:linear-gradient(90deg,rgba(var(--lc),.12),rgba(var(--lc),.34));box-shadow:inset -2px 0 0 rgba(var(--lc),.8);transition:width .35s;pointer-events:none}',
  '.rc-lr:not(.on)>b{box-shadow:none}.rc-lr.drag>b{transition:none}.rc-lr>span{position:relative}',
  '.rc-li{width:calc(var(--u)*4.4);height:calc(var(--u)*4.4);border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.08);transition:background .4s,box-shadow .4s}',
  '.rc-li ha-icon{--mdc-icon-size:calc(var(--u)*2.3);opacity:.6}',
  '.rc-lr.on .rc-li{background:rgba(var(--lc),.28);box-shadow:0 0 calc(var(--u)*1.8) rgba(var(--lc),.35)}.rc-lr.on .rc-li ha-icon{opacity:1;color:rgb(var(--lc))}',
  '.rc-lm{display:flex;flex-direction:column;gap:calc(var(--u)*.3);min-width:0}',
  '.rc-lr .rc-ln{font-size:calc(var(--u)*1.65);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-lf{display:flex;flex-wrap:wrap;gap:calc(var(--u)*.35);margin-left:calc(var(--u)*-.45)}',
  '.rc .rc-fx{width:calc(var(--u)*2.8);height:calc(var(--u)*2.8);border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.42;transition:background .3s,opacity .3s}',
  '.rc-fx ha-icon{--mdc-icon-size:calc(var(--u)*1.7)}',
  '.rc .rc-fx.on{opacity:1;color:rgb(var(--fc,255,200,140));background:rgba(var(--fc,255,200,140),.2)}.rc .rc-fx.na{opacity:.15}',
  '.rc-lp{font-size:calc(var(--u)*1.75);font-weight:600;font-variant-numeric:tabular-nums;min-width:calc(var(--u)*4.8);text-align:right;opacity:.5}.rc-lr.on .rc-lp{opacity:1}',
  // side panel scrolls as a whole when it is taller than the screen; phone: weather card hidden
  ':host(.v2.isport) #rc-wx{display:none}:host(.v2.isport) #heatb,:host(.v2.isport) #alloff{display:none!important}:host(.v2.isport) .chips{margin-left:auto}@media (max-width:1100px){:host(.v2:not(.isport)) .chip.al .tx{display:none}}',
  // "All off" in a room's Lights section
  '.sec .h:has(.h-off){display:flex;align-items:center;justify-content:space-between}',
  '.h-off{font:inherit;font-size:calc(var(--u)*1.4);font-weight:600;letter-spacing:0;text-transform:none;color:inherit;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:calc(var(--u)*.45) calc(var(--u)*1.4);cursor:pointer;transition:opacity .3s}',
  '.h-off:active{scale:.94}.h-off.none{opacity:.4}',
  '.mp{display:flex;flex-direction:column;gap:calc(var(--u)*.55)}.mp.off{visibility:hidden}.mp-bar{position:relative;height:calc(var(--u)*.6);border-radius:calc(var(--u)*.3);background:rgba(255,255,255,.14);cursor:pointer}.mp-bar:before{content:"";position:absolute;left:0;right:0;top:calc(var(--u)*-1.2);bottom:calc(var(--u)*-1.2)}.mp-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:inherit;background:#7dd3fc;width:0;transition:width 1s linear}.mp-t{display:flex;justify-content:space-between;font-size:calc(var(--u)*1.25);opacity:.6;font-variant-numeric:tabular-nums}',
  ':host(.v2) .chip.lk{cursor:pointer;transition:background .3s,border-color .3s}:host(.v2) .chip.lk:active{scale:.95}:host(.v2) .chip.lk.arm{background:rgba(245,182,110,.3);border-color:rgba(245,182,110,.75);color:#ffe2bf}',
].join('');
