import { plexCss } from '../../shared/plex.ts';
import { profile } from '../../shared/profile.ts';
// The map card's CSS, in the order the live card had it. Sizes: u(n) follows the screen (the house style
// unit); k(n) follows the plan, whose scale --k the card sets so the plan fits, so things drawn on the
// map keep their size on it.

import { drumCss } from '../../shared/laundry/styles.ts';
import { levelBarCss, levelBarRowCss } from '../../shared/level-bar.ts';
import { playerCss } from '../../shared/music.ts';
import { blinkKeyframes, listCss, spinKeyframes, cardCss, chipsCss, headerCss, pillCss, primaryButtonCss, roundButtonCss, screenCss, sheetCss, smokeCss, toastCss, u } from '../../shared/styles.ts';

/** A size on the plan: n plan units at the plan's current scale. */
const k = (n: number) => `calc(var(--k)*${n}px)`;

export const CSS = [
  // Page
  screenCss(),
  // Alarm glow, header, chips and the plan area
  `.alarm{position:absolute;inset:0;pointer-events:none;opacity:0;box-shadow:inset 0 0 ${u(18)} ${u(4)} rgba(255,40,40,.9);transition:opacity .4s}`,
  `.root{position:absolute;inset:0;padding:${u(2.2)};display:flex;flex-direction:column;gap:${u(1.8)}}`,
  cardCss({ titles: false }),
  pillCss,
  primaryButtonCss,
  roundButtonCss,
  sheetCss,
  listCss,
  `.warnings{padding:0;color:white;background:rgba(14,20,44,.97);border:1px solid #ffffff30;border-radius:${u(3)};width:min(92vw,${u(66)});max-height:80vh;overflow:auto;box-shadow:0 16px 64px #0008}`,
  '.warnings::backdrop{background:#04081499;backdrop-filter:blur(6px)}',
  `.warnings header{display:flex;align-items:center;justify-content:space-between;font-size:max(18px,${u(3.2)});font-weight:500;padding:${u(2)} ${u(2.5)}}`,
  `.warnings .li{width:100%;text-align:left;min-height:44px;font-size:max(15px,${u(2.4)});padding:${u(1.8)} ${u(2.5)}}`,
  '.warnings .li:active{background:#ffffff18}.warnings .li>ha-icon{--mdc-icon-size:1.3em}',
  smokeCss,
  toastCss,
  blinkKeyframes,
  headerCss,
  chipsCss,
  // top bar: the shared one; the lock chip's icon takes its colour (--cc), the alert chip shows only when there is an alert
  // it holds more than the other panels (a summary and up to four chips) and the plan needs the room, so it is drawn smaller, with a smaller clock, on one row
  `.head{flex:0 0 auto;flex-wrap:nowrap;--u:max(.7vmin,3.4px)}`,
  `.head .h1{font-size:${u(12)}}`,
  '.head .chips{flex:0 0 auto;flex-wrap:nowrap}',
  '.chip ha-icon{color:var(--cc,inherit)}',
  '.chip.al{flex:0 1 auto;min-width:0}',
  '.chip .tx{min-width:0;overflow:hidden}',
  '.chip .a{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
  '.chip.lk,.chip.gn{cursor:pointer}',
  '.chip.lk:active,.chip.gn:active,.chip.dn:active,.chip.al:active{scale:.95}',
  '.chip.al{cursor:pointer}',
  `.chip.layer-toggle{width:44px;height:44px;flex:none;padding:0;justify-content:center}
  .layer-toggle ha-icon,.layers ha-icon{--mdc-icon-size:21px}
  .layer-toggle:has(+ .layers :not([data-view=lighting]).on){color:#7dd3fc}
  .layers{position:fixed;inset:auto;margin:0;padding:5px;width:188px;max-height:calc(100dvh - 140px);overflow:auto;border-radius:18px;color:white;background:#10182e;border:1px solid #ffffff30;box-shadow:0 10px 32px #0006}
  .layers button{display:flex;align-items:center;gap:10px;width:100%;min-height:44px;padding:0 12px;border-radius:13px;font-size:15px}
  .layers button:hover{background:#ffffff12}
  .layers button.on{background:#7dd3fc24;color:#7dd3fc;font-weight:600}
  .layers button.on::after{content:"✓";margin-left:auto}
  .layers button:focus-visible,.layer-toggle:focus-visible{outline:2px solid #7dd3fc}`,
  '.stage{flex:1 1 auto;position:relative;min-height:0}',
  '.plan{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%)}',
  'svg.map{position:absolute;inset:0;width:100%;height:100%;overflow:visible}',
  '.over{position:absolute;inset:0;pointer-events:none}',
  '.over>*{pointer-events:auto;position:absolute;transform:translate(-50%,-50%)}',
  `button.sum{text-align:left;justify-content:center;min-height:44px}
  button.sum:hover,.quick-temp{color:#a7daff}
  .quick-temp{display:none}
  :host(:is(.compact,.isport)) .clock:has(.quick-temp){position:relative;padding-bottom:17px}
  :host(:is(.compact,.isport)) .quick-temp{display:flex;position:absolute;inset:0;min-height:44px;align-items:end;font-size:13px}
  .cinema{display:grid;place-items:center;width:38px;height:max(44px,${k(180)});color:#c6e2ff}
  .cinema ha-icon{display:grid;place-items:center;background:#101930ec;border:1px solid #addaff88;border-radius:50%;width:24px;height:24px;--mdc-icon-size:15px}
  .cinema:hover ha-icon{background:#34516e}
  .over>[data-backlight]{margin-top:min(-28px,${k(-78)})}
  :host(.isport) .cinema{height:38px;width:max(44px,${k(180)})}
  :host(.isport) .over>[data-backlight]{margin:0 0 0 min(-28px,${k(-78)})}`,
  '.floor{fill:rgba(255,255,255,.045);stroke:none;cursor:pointer;transition:fill .5s}',
  '.floor.sel{fill:rgba(140,190,255,.14)}',
  // Fade the alpha with the fill. A separate fill-opacity would jump to 1 on exit.
  `.plan.sensors .floor{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 38%,transparent)}
  .plan.sensors .floor.sel{fill:color-mix(in srgb,var(--reading,rgba(255,255,255,.09)) 58%,transparent)}
  .plan.sensors .glow,.plan.sensors .fx{opacity:0;pointer-events:none}
  .sensors :is(.bulbs,.bulbh,.radglow,.tvl,.vtrail,.vdot,.wxp,.steam,.shower,.spk,.bd){display:none}
  .sensors .curt{pointer-events:none}
  .rchip.sm .v{display:none}
  .sensors .rchip{background:rgba(10,16,36,.78)}
  .sensors .rchip.sm{opacity:.72}
  .sensors .rchip .v{font-size:max(13px,${k(18)});font-weight:600;opacity:1;height:auto}
  @media(prefers-reduced-motion:reduce){.plan :is(.floor,.glow,.fx){transition:none}}`,
  // Furniture, walls, windows and doors
  '.f{fill:none;stroke:rgba(225,235,255,.32);stroke-width:2;stroke-linejoin:round;stroke-linecap:round}',
  '.f.solid{fill:rgba(255,255,255,.045)}',
  '.f.thin{stroke:rgba(225,235,255,.2);stroke-width:1.5}',
  '.f.rug{fill:rgba(255,255,255,.025);stroke:rgba(225,235,255,.16);stroke-dasharray:2 6}',
  '.f.plant{stroke:rgba(120,220,150,.55)}',
  '.f.bbq{fill:rgba(20,20,28,.35);stroke:rgba(225,235,255,.28)}',
  '.f.bars{stroke:rgba(255,175,120,.4);stroke-width:2}',
  '.f.seat{fill:rgba(24,30,54,.92);stroke:rgba(225,235,255,.4)}',
  '.bd.wait{color:#ffb347;border-color:rgba(255,179,71,.75);background:rgba(255,150,60,.22);animation:waitp 4s ease-in-out infinite}',
  '@keyframes waitp{0%,100%{box-shadow:0 0 0 rgba(255,170,60,0)}50%{box-shadow:0 0 calc(var(--k)*18px) rgba(255,170,60,.7)}}',
  '.f.knob{stroke:rgba(225,235,255,.5);stroke-width:1.6;fill:rgba(255,255,255,.07)}',
  '.f.pot{fill:rgba(170,130,100,.16);stroke:rgba(225,200,175,.3)}',
  '.soil{fill:rgba(40,30,25,.25)}',
  '.lf{fill:rgba(130,185,145,.22);stroke:rgba(190,230,200,.38);stroke-width:1.2;stroke-linejoin:round}',
  '.vn{fill:none;stroke:rgba(225,240,230,.22);stroke-width:1}',
  '.f.ghost{fill:rgba(255,255,255,.03);stroke:rgba(225,235,255,.42);stroke-dasharray:7 7}',
  '.tv{stroke:rgba(20,24,40,.9);stroke-width:7;stroke-linecap:round}',
  '.wo{fill:none;stroke:#e9f0ff;stroke-width:11;stroke-linecap:square;stroke-linejoin:miter;opacity:.92}',
  '.wi{fill:none;stroke:#e9f0ff;stroke-width:7;stroke-linecap:square;opacity:.8}',
  '.win1{fill:none;stroke:rgba(130,205,255,.22);stroke-width:10}',
  '.win2{fill:none;stroke:rgba(170,225,255,.95);stroke-width:2}',
  '.rail{fill:none;stroke:rgba(255,255,255,.5);stroke-width:3;stroke-dasharray:1 9;stroke-linecap:round}',
  '.leaf{stroke:rgba(255,255,255,.75);stroke-width:3.5;stroke-linecap:round;transition:stroke .4s}',
  '.swing{fill:none;stroke:rgba(255,255,255,.28);stroke-width:1.5;stroke-dasharray:3 5}',
  '.door-open .leaf{stroke:#ffb347}',
  '.door-open .swing{stroke:rgba(255,179,71,.7)}',
  `#dr-${profile.plan.frontDoor || 'front'} .leaf{transform-box:fill-box;transform-origin:100% 50%;transition:transform .9s cubic-bezier(.3,.7,.3,1),stroke .4s}`,
  `#dr-${profile.plan.frontDoor || 'front'}.door-open .leaf{transform:rotate(-90deg)}`,
  `#dr-${profile.plan.frontDoor || 'front'} .swing{opacity:0;transition:opacity .6s}`,
  `#dr-${profile.plan.frontDoor || 'front'}.door-open .swing{opacity:1}`,
  // Light glow and the speaker rings
  '.glow{mix-blend-mode:screen;pointer-events:none;transition:opacity .65s ease-in-out}',
  '.lm{transition:opacity 1.2s}',
  '.bulbs{fill:none;stroke-width:6;stroke-linecap:round;stroke-dasharray:0 16;stroke:rgba(255,255,255,.18);transition:stroke .8s}',
  '.wsh path{fill:none;stroke:rgba(0,0,0,.2);stroke-linecap:square}',
  '.bulbh{fill:none;stroke-width:15;stroke-linecap:round;stroke-dasharray:0 16;stroke:transparent;transition:stroke .8s}',
  '.spk .ring{position:absolute;inset:-1px;border-radius:50%;border:calc(var(--k)*1.5px) solid rgba(125,211,252,.55);opacity:0;pointer-events:none}',
  '.spk.on .ring{animation:ring 3.6s ease-out infinite}',
  '.spk.on .ring.r2{animation-delay:1.8s}',
  '@keyframes ring{0%{transform:scale(1);opacity:.7}100%{transform:scale(3.4);opacity:0}}',
  // Music: the shared player (side panel and popup); the popup's box and its row of speakers
  playerCss,
  plexCss,
  `#rc-mu .plex{margin:0;gap:10px;font-size:clamp(13px,4cqw,16px)}
  #rc-mu .plex img{height:clamp(84px,31cqw,120px)}
  #rc-mu .plex strong{font-size:1.12em}
  #rc-mu .transport button{display:grid;place-items:center}
  #rc-mu .transport button:disabled{opacity:.35}
  #rc-mu [data-plex=playback]{background:#ffbb63;color:#171923}`,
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
  ':host(.v2.isport) .sum,:host(.v2.isport) .hsep,:host(.v2.isport) .chip.al .tx{display:none}',
  ':host(.v2:not(.isport)) .side{display:flex;flex:0 0 calc(var(--u)*40);flex-direction:column;gap:calc(var(--u)*1.2);min-height:0}',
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
  '.wx-hrs{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:calc(var(--u)*.3);padding:calc(var(--u)*1) 0;border-top:1px solid rgba(255,255,255,.08);border-bottom:1px solid rgba(255,255,255,.08)}',
  '.wx-h{display:flex;flex-direction:column;align-items:center;gap:calc(var(--u)*.45);font-size:calc(var(--u)*1.3)}',
  '.wx-h span{opacity:.65}',
  '.wx-h b{font-weight:600;font-size:calc(var(--u)*1.5)}',
  '.wx-h ha-icon{--mdc-icon-size:calc(var(--u)*2.4)}',
  '.wx-h i{font-style:normal;color:#7dd3fc;font-size:calc(var(--u)*1.15);height:calc(var(--u)*1.4);line-height:calc(var(--u)*1.4)}',
  '.wx-days{display:flex;flex-direction:column;gap:calc(var(--u)*.5)}',
  '.wx-d{display:grid;grid-template-columns:calc(var(--u)*6.4) calc(var(--u)*2.8) calc(var(--u)*3.4) minmax(0,1fr) calc(var(--u)*3.4);align-items:center;gap:calc(var(--u)*1);font-size:calc(var(--u)*1.55)}',
  '.wx-d ha-icon{--mdc-icon-size:calc(var(--u)*2.4)}',
  '.wx-lo{opacity:.6;text-align:right}',
  '.wx-hi{font-weight:600}',
  '.wx-bar{position:relative;height:calc(var(--u)*.6);border-radius:calc(var(--u)*.3);background:rgba(255,255,255,.1)}',
  '.wx-bar i{position:absolute;top:0;bottom:0;border-radius:calc(var(--u)*.3);background:linear-gradient(90deg,#7dd3fc,#fcd38d);min-width:calc(var(--u)*.6)}',
  ':host(.v2.isport) .main{flex-direction:column}',
  ':host(.v2.isport) .stage{flex:0 0 auto;height:var(--stH,60vh)}',
  ':host(.v2.isport) .side{display:flex;flex-direction:column;gap:calc(var(--u)*1.2);--u:min(9px,calc(100vw / 44));padding-bottom:calc(var(--u)*1)}',
  '@keyframes sfade{from{opacity:0}to{opacity:1}}',
  // Side panel: vacuum button, music card, buttons
  '#rc-vac{padding:0;background:none;border:0;overflow:visible}',
  `.rc .rc-vb{width:100%;min-height:${u(7.6)};padding:${u(1.2)} ${u(2)} ${u(1.2)} ${u(1.3)};text-align:left;font-weight:400}`,
  '.rc-vb .rc-grow{display:flex;flex-direction:column;gap:calc(var(--u)*.25)}',
  '.rc-vi{flex:0 0 auto;width:calc(var(--u)*4.8);height:calc(var(--u)*4.8);border-radius:50%;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.14);transition:background .4s}',
  '.rc-vi ha-icon{--mdc-icon-size:calc(var(--u)*2.6)}',
  '.rc-vb.go .rc-vi{background:rgba(6,32,51,.12)}',
  '.rc-vt{font-size:calc(var(--u)*1.85);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-vs{font-size:calc(var(--u)*1.4);opacity:.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-vb .rc-vc{flex:0 0 auto;--mdc-icon-size:calc(var(--u)*2.6);opacity:.8}',
  '.rc-h{font-size:calc(var(--u)*1.95);font-weight:600}',
  '.rc-k{font-size:calc(var(--u)*1.3);letter-spacing:.08em;text-transform:uppercase;opacity:.62;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-s{font-size:calc(var(--u)*1.55);opacity:.7;font-weight:400;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-h.sm{font-size:calc(var(--u)*1.7)}',
  // Radiators, curtains, hot tub
  '.rad{stroke:rgba(200,215,240,.75);stroke-width:7;stroke-dasharray:3 2;transition:stroke 2s}',
  '.radglow{opacity:0;transition:opacity 2s;pointer-events:none}',
  '.heat .rad{stroke:#e8a773}',
  '.heat .radglow{animation:warm 12s ease-in-out infinite}',
  '@keyframes warm{0%,100%{opacity:.42}50%{opacity:.62}}',
  '.curt{stroke:#d9c7ff;stroke-width:7;stroke-linecap:round;stroke-dasharray:3 3;transition:d .8s;opacity:.85}',
  '.tub{fill:url(#water);opacity:.25;transition:opacity 1s}',
  '.tub.on{opacity:.9;animation:ripple 5s ease-in-out infinite}',
  '@keyframes ripple{0%,100%{opacity:.78}50%{opacity:1}}',
  '.steam{opacity:0;transition:opacity 1s}',
  '.shower{opacity:0;transition:opacity 3s;pointer-events:none}',
  '.shower .mist{fill:rgba(225,240,255,.16);stroke:none;animation:mist 9s ease-in-out infinite}',
  '@keyframes mist{0%,100%{opacity:.7}50%{opacity:1}}',
  '.steam.on{opacity:1}',
  '.steam path{fill:none;stroke:rgba(255,255,255,.35);stroke-width:3;stroke-linecap:round;animation:steam 6s ease-in-out infinite}',
  '.steam path:nth-child(2){animation-delay:-2s}',
  '.steam path:nth-child(3){animation-delay:-4s}',
  '@keyframes steam{0%{opacity:0;transform:translateY(8px)}40%{opacity:.8}100%{opacity:0;transform:translateY(-22px)}}',
  // Room chips, light buttons and badges on the map
  `.rchip{display:flex;flex-direction:column;align-items:center;justify-content:center;box-sizing:border-box;min-width:${k(136)};padding:0 ${k(19)};height:${k(52)};border-radius:${k(26)};cursor:pointer;background:rgba(10,16,36,.42);border:1px solid rgba(255,255,255,.14);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);line-height:1.1;transition:border-color .4s,background .4s}`,
  `.rchip.sm{height:${k(34)};min-width:${k(112)}}`,
  `.rchip .n{font-size:${k(16)};font-weight:600;letter-spacing:.02em;white-space:nowrap;display:flex;align-items:center;position:relative;padding:0 ${k(13)}}`,
  `.rchip .v{font-size:${k(13.5)};opacity:.8;white-space:nowrap;font-variant-numeric:tabular-nums;height:${k(16)};margin-top:${k(1)}}`,
  `.rchip .dot{position:absolute;left:0;top:50%;margin:${k(-3.5)} 0 0 0;width:${k(7)};height:${k(7)};border-radius:50%;background:#7dffb0;box-shadow:0 0 ${k(8)} #7dffb0;opacity:0;transition:opacity .6s}`,
  '.rchip.occ .dot{opacity:1;animation:breathe 4s ease-in-out infinite}',
  '.rchip.sel{border-color:rgba(160,205,255,.8);background:rgba(40,70,130,.5)}',
  '@keyframes breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.35)}}',
  `.fx{width:${k(36)};height:${k(36)};border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;background:rgba(10,16,36,.55);border:1px solid rgba(255,255,255,.18);color:rgba(255,255,255,.55);transition:opacity .65s,background .5s,color .5s,box-shadow .5s,border-color .5s}`,
  `.fx ha-icon{--mdc-icon-size:${k(19)}}`,
  `.fx.on{background:rgba(var(--lc),.9);color:#1a1208;border-color:rgba(255,255,255,.7);box-shadow:0 0 ${k(18)} rgba(var(--lc),.75)}`,
  '.fx.na{opacity:.35}',
  `.bd{width:${k(40)};height:${k(40)};border-radius:${k(13)};display:flex;align-items:center;justify-content:center;cursor:pointer;background:rgba(10,16,36,.6);border:1px solid rgba(255,255,255,.2);color:#fff;transition:background .5s,border-color .5s}`,
  `.bd ha-icon{--mdc-icon-size:${k(21)}}`,
  '.bd.good{color:#7dffb0}',
  '.bd.warn{color:#ffb347;border-color:rgba(255,179,71,.6)}',
  '.bd.bad{color:#ff5d5d;border-color:#ff5d5d;animation:blink 1s infinite}',
  '.bd.act{background:rgba(90,170,255,.45);border-color:rgba(160,210,255,.8)}',
  '.bd.hot{background:rgba(255,140,90,.45);border-color:rgba(255,190,140,.8)}',
  `.bd .lbl{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:${k(3)};font-size:${k(10.5)};white-space:nowrap;opacity:.8;font-variant-numeric:tabular-nums;background:rgba(10,16,36,.55);padding:${k(1)} ${k(6)};border-radius:${k(8)};height:${k(15)};line-height:${k(13)}}`,
  spinKeyframes,
  drumCss,
  `.bd .washer{width:${k(23)};height:${k(28)}}`,
  '@media(prefers-reduced-motion:reduce){.washer .drum.on{animation:none}}',
  '.roam{animation:roam 46s ease-in-out infinite}',
  '@keyframes roam{0%,100%{transform:translate(-50%,-50%)}20%{transform:translate(calc(-50% + var(--k)*120px),calc(-50% + var(--k)*230px))}40%{transform:translate(calc(-50% + var(--k)*260px),calc(-50% + var(--k)*420px))}60%{transform:translate(calc(-50% + var(--k)*60px),calc(-50% + var(--k)*540px))}80%{transform:translate(calc(-50% - var(--k)*150px),calc(-50% + var(--k)*260px))}}',
  '@keyframes roamp{0%,100%{transform:translate(-50%,-50%)}20%{transform:translate(calc(-50% + var(--k)*230px),calc(-50% - var(--k)*120px))}40%{transform:translate(calc(-50% + var(--k)*420px),calc(-50% - var(--k)*260px))}60%{transform:translate(calc(-50% + var(--k)*540px),calc(-50% - var(--k)*60px))}80%{transform:translate(calc(-50% + var(--k)*260px),calc(-50% + var(--k)*150px))}}',
  ':host(.isport) .roam{animation-name:roamp}',
  // Room sheet, smoke banner, toast and the laundry popup
  `.sheet{position:absolute;z-index:5;transform:translateX(110%);display:flex;flex-direction:column;padding:0;overflow:hidden;transition:transform .45s cubic-bezier(.2,.8,.2,1),opacity .35s;opacity:0;pointer-events:none}`,
  '.sheet.open{transform:none;opacity:1;pointer-events:auto}',
  `.sh-head{flex:0 0 ${u(10)};display:flex;align-items:center;gap:${u(1.6)};padding:0 ${u(2.4)};border-bottom:1px solid rgba(255,255,255,.1)}`,
  `.sh-head ha-icon{--mdc-icon-size:${u(4)}}`,
  `.sh-head .ttl{flex:1;min-width:0;font-size:${u(3.4)};font-weight:500;line-height:1.15}`,
  `.sh-head .sub{font-size:${u(1.8)};opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`,
  `.sh-body{flex:1;overflow-y:auto;padding:${u(1.8)} ${u(2.4)} ${u(2.4)};display:flex;flex-direction:column;gap:${u(1.8)};scrollbar-width:none}`,
  '.sh-body::-webkit-scrollbar{display:none}',
  `.sec{border-radius:${u(2.6)};background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.09);padding:${u(1.6)} ${u(1.8)}}`,
  `.sec .h{font-size:${u(1.7)};text-transform:uppercase;letter-spacing:.14em;opacity:.55;margin-bottom:${u(1.2)}}`,
  `.clim{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:${u(1.6)}}`,
  '.sec[data-shortcut]{cursor:pointer}.sec button.h{display:flex;align-items:center;gap:5px;color:#a7daff;opacity:1;--mdc-icon-size:16px}',
  '.sheet .movie-link{display:flex;align-items:center;justify-content:center;gap:8px;min-height:44px;color:#c6e2ff;font-size:15px}',
  `.clim .big{font-size:${u(6.4)};font-weight:300;line-height:1;font-variant-numeric:tabular-nums}`,
  `.clim .big small{font-size:${u(2.4)};opacity:.6}`,
  `.clim .st{font-size:${u(1.9)};opacity:.75;display:flex;align-items:center;gap:${u(.8)};height:${u(2.6)}}`,
  `.clim .st ha-icon{--mdc-icon-size:${u(2.6)}}`,
  '.clim.heat .st{color:#ffb27a}',
  '.clim.heat .st ha-icon{animation:warmi 7s ease-in-out infinite}',
  '@keyframes warmi{0%,100%{opacity:.45}50%{opacity:1}}',
  `.tgt{display:flex;align-items:center;gap:${u(1)}}`,
  `.tgt .val{width:${u(10)};text-align:center;font-size:${u(3.4)};font-variant-numeric:tabular-nums}`,
  `.rb{width:${u(6.4)};height:${u(6.4)}}`,
  `.rb ha-icon{--mdc-icon-size:${u(3.2)}}`,
  // light rows: the shared level bar, a little taller, its icon well the on/off button
  levelBarRowCss,
  `.sec .lvb{--lvb-h:${u(7.4)}}.sec .lvb+.lvb{margin-top:${u(0.8)}}`,
  `.scn{display:flex;flex-wrap:wrap;gap:${u(1)}}`,
  `.sheet .pill{height:${u(5.2)};padding:0 ${u(1.6)};font-size:${u(1.9)}}`,
  `.kv{display:flex;align-items:center;justify-content:space-between;height:${u(6.4)};gap:${u(1.4)};font-size:${u(2.1)}}`,
  `.kv .k{display:flex;align-items:center;gap:${u(1.2)};opacity:.85;min-width:0;white-space:nowrap}`,
  `.kv .k ha-icon{--mdc-icon-size:${u(3.2)}}`,
  `.btns{display:flex;gap:${u(.8)}}`,
  `.btns .pill{min-width:${u(9)}}`,
  `.mini{width:${u(12)};height:${u(1.2)};border-radius:${u(.6)};background:rgba(255,255,255,.14);overflow:hidden}`,
  '.mini i{display:block;height:100%;width:var(--p);background:#d9c7ff}',
  `.smoke.banner{inset:${u(15)} auto auto 50%;transform:translateX(-50%);padding:${u(1.6)} ${u(3)};border-radius:${u(3)};font-size:${u(2.6)};display:none;flex-direction:row;gap:${u(1.2)};animation:none}`,
  `.banner ha-icon{--mdc-icon-size:${u(3.6)}}`,
  ':host(.alarmon) .alarm{opacity:1;animation:blink 1.2s infinite}',
  ':host(.alarmon) .banner{display:flex}',
  `.wpop{position:absolute;z-index:8;display:none}.x{position:static;flex:none}`,
  '.wpop.open{display:flex}',
  `.wcol{display:flex;flex-direction:column;align-items:flex-end;gap:${u(1.2)};width:min(100%,${u(100)});max-height:100%}`,
  `.wbox{width:100%;overflow-y:auto;scrollbar-width:none;border-radius:${u(3.4)}}`,
  '#wpop .wcol{max-width:480px}',
  '.wbox::-webkit-scrollbar{display:none}',
  // Vacuum trail and dot, header buttons, TV, speaker, snow and rain
  '.vtrail{fill:none;stroke:rgba(120,210,255,.6);stroke-width:4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:1 7}',
  '.floor.vac{fill:rgba(110,200,255,.13)}',
  '.vdot{width:calc(var(--k)*28px);height:calc(var(--k)*28px);border-radius:50%;background:rgba(120,205,255,.92);color:#062033;display:flex;align-items:center;justify-content:center;box-shadow:0 0 calc(var(--k)*16px) rgba(110,200,255,.85);opacity:0;transition:left 3s linear,top 3s linear,opacity .6s}',
  '.vdot.on{opacity:1}',
  '.vdot ha-icon{--mdc-icon-size:calc(var(--k)*17px)}',
  '.over>.vdot{pointer-events:none}',
  ':host(.isport) .chip.gn span{display:none}',
  '.tv{transition:stroke .8s,filter .8s}',
  '.tv.on{stroke:#3d6390}',
  '.tvl{opacity:0;transition:opacity 1.5s}',
  '.tvl.on{opacity:1}',
  '.tvl.on path{animation:tvfl 11s ease-in-out infinite}',
  '@keyframes tvfl{0%,100%{opacity:1}23%{opacity:.8}41%{opacity:.95}58%{opacity:.74}77%{opacity:.9}}',
  '.spk{width:calc(var(--k)*34px);height:calc(var(--k)*34px);border-radius:50%;display:flex;align-items:center;justify-content:center;cursor:pointer;background:rgba(10,16,36,.55);border:1px solid rgba(255,255,255,.18);color:rgba(255,255,255,.6);transition:background .5s,color .5s,box-shadow .5s}',
  '.spk ha-icon{--mdc-icon-size:calc(var(--k)*19px)}',
  '.spk.on{background:rgba(125,211,252,.85);color:#06202e;box-shadow:0 0 calc(var(--k)*16px) rgba(125,211,252,.7)}',
  '.spk.paused{color:#7dd3fc}',
  '.spk .st{position:absolute;top:100%;left:50%;transform:translateX(-50%);margin-top:calc(var(--k)*3px);max-width:calc(var(--k)*170px);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:calc(var(--k)*10.5px);background:rgba(10,16,36,.6);padding:calc(var(--k)*1px) calc(var(--k)*7px);border-radius:calc(var(--k)*8px);color:#fff}',
  '.wxp .sn,.wxp .rn{display:none}',
  '.wxp.snow .sn{display:block;fill:rgba(255,255,255,.75);animation:fallL linear infinite}',
  '.wxp.rain .rn{display:block;stroke:rgba(170,215,255,.36);stroke-width:1.3;stroke-linecap:round;animation:fallL linear infinite}',
  '.wxp.rain .rn:nth-of-type(3n){display:none}',
  ':host(.isport) .wxp .sn,:host(.isport) .wxp .rn{animation-name:fallP}',
  '@keyframes fallL{from{transform:translate(0,-210px)}to{transform:translate(0,40px)}}',
  '@keyframes fallP{from{transform:translate(210px,0)}to{transform:translate(-40px,0)}}',
  '.vdot .nose{position:absolute;inset:calc(var(--k)*-8px);transform:rotate(var(--h,0deg));transition:transform 1s,opacity .4s;opacity:0;pointer-events:none}',
  '.vdot.hd .nose{opacity:1}',
  '.vdot .nose::before{content:"";position:absolute;left:50%;top:0;transform:translateX(-50%);border-left:calc(var(--k)*5px) solid transparent;border-right:calc(var(--k)*5px) solid transparent;border-bottom:calc(var(--k)*7px) solid rgba(160,220,255,.95)}',
  '.vtrail.old{opacity:0;transition:opacity 90s linear}',
  // Side panel extras: scrolling, light rows, room "All off", music progress, lock pill
  ':host(.v2:not(.isport)) .side{overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain}:host(.v2:not(.isport)) .side::-webkit-scrollbar{display:none}:host(.v2) .side>.rc{flex-shrink:0}#rc-li{flex:1 0 auto}',
  '.rc-lg{display:flex;flex-direction:column;gap:calc(var(--u)*.7)}',
  levelBarCss('.rc-lr', '.rc-li'),
  '.rc-lr{flex:0 0 auto;display:grid;grid-template-columns:calc(var(--u)*4.4) minmax(0,1fr) auto;align-items:center;gap:calc(var(--u)*1.2);min-height:calc(var(--u)*6.2);padding:calc(var(--u)*.6) calc(var(--u)*1.5) calc(var(--u)*.6) calc(var(--u)*1.1)}',
  '.rc-lm{display:flex;flex-direction:column;gap:calc(var(--u)*.3);min-width:0}',
  '.rc-lr .rc-ln{font-size:calc(var(--u)*1.65);font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
  '.rc-lf{display:flex;flex-wrap:wrap;gap:calc(var(--u)*.35);margin-left:calc(var(--u)*-.45)}',
  '.rc .rc-fx{width:calc(var(--u)*2.8);height:calc(var(--u)*2.8);border-radius:50%;display:flex;align-items:center;justify-content:center;opacity:.42;transition:background .3s,opacity .3s}',
  '.rc-fx ha-icon{--mdc-icon-size:calc(var(--u)*1.7)}',
  '.rc .rc-fx.on{opacity:1;color:rgb(var(--fc,255,200,140));background:rgba(var(--fc,255,200,140),.2)}.rc .rc-fx.na{opacity:.15}',
  '.rc-lp{font-size:calc(var(--u)*1.75);font-weight:600;font-variant-numeric:tabular-nums;min-width:calc(var(--u)*4.8);text-align:right;opacity:.5}.rc-lr.on .rc-lp{opacity:1}',
  // side panel scrolls as a whole when it is taller than the screen; phone: weather card hidden
  ':host(.v2.isport) #rc-wx{display:none}@media (max-width:1100px){:host(.v2:not(.isport)) .chip.al .tx{display:none}}',
  // "All off" in a room's Lights section
  '.sec .h:has(.h-off){display:flex;align-items:center;justify-content:space-between}',
  '.h-off{font:inherit;font-size:calc(var(--u)*1.4);font-weight:600;letter-spacing:0;text-transform:none;color:inherit;background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.16);border-radius:999px;padding:calc(var(--u)*.45) calc(var(--u)*1.4);cursor:pointer;transition:opacity .3s}',
  '.h-off:active{scale:.94}.h-off.none{opacity:.4}',
  `:host(.compact) .head{flex-wrap:wrap;gap:5px;--u:4px}
  :host(.compact) .head .chips{flex-wrap:wrap;flex:1 1 auto;justify-content:flex-end;gap:4px}
  :host(.compact) .head .chip{min-height:44px;min-width:44px;justify-content:center;font-size:13px;padding:5px 9px}
  :host(.compact) .head :is(.sum,.hsep,.gn span,.al .tx,.clock .h2){display:none}
  :host(.compact) .head .h1{font-size:26px}
  :host(.compact) .fx{display:none!important}
  :host(.compact) .rchip{min-width:0;height:auto;padding:4px;border-radius:10px}
  :host(.compact) .rchip .n{font-size:12px;padding:0}
  :host(.compact) .rchip .dot{display:none}
  :host(.compact) .rchip.occ .dot{display:block;position:static;flex:none;width:5px;height:5px;margin:0 5px 0 0}
  :host(.compact) .rchip .v{font-size:11px;height:auto}
  :host(.compact) .sheet{--u:clamp(6px,1vmin,8px)}
  :host(.compact) .sheet :is(button,.lvb){min-height:44px;min-width:44px}
  :host(.compact) .sheet .lvb{grid-template-columns:44px minmax(0,1fr) auto}
  :host(.compact) .sheet .lvb-n{font-size:14px}
  :host(.compact:not(.isport)) .main{flex-direction:column}
  :host(.compact:not(.isport)) .stage{flex:none;height:max(240px,calc(100dvh - var(--header-height,0px) - 90px))}
  :host(.compact:not(.isport)) .side{flex:auto;--u:7px}
  :host(.compact) .wpop{position:fixed;inset:0!important;height:auto!important}
  :host(.compact:not(.isport)) .sheet{max-width:95%}
  :host(.compact) .bd,:host(.compact) .spk{min-width:26px;min-height:26px}
  @media(max-width:480px){
    :host(.compact) .head .dn .tx{display:none}
    :host(.compact) .head .h1{font-size:22px}
    :host(.compact) .head .chips{flex:1 1 0}
  }`,
  // Unfolded phones keep the horizontal plan and fixture controls in both orientations.
  `:host(.medium){--u:clamp(6px,.8vw,7px)}
  :host(.medium) .head{--u:4.5px;gap:8px}
  :host(.medium) .head .h1{font-size:32px}
  :host(.medium) .head .chip{min-height:44px}
  :host(.medium) .head :is(.gn span,.al .tx){display:none}
  :host(.v2.medium:not(.stacked)) .side{flex-basis:31%;container-type:inline-size}
  :host(.medium:not(.stacked)) .side>.rc{--u:clamp(5px,2.5cqw,7px)}
  :host(.medium) .rchip{height:auto;min-width:0;padding:3px 5px;border-radius:10px}
  :host(.medium) .rchip .n{font-size:11px}
  :host(.medium) .rchip .v{font-size:11px;height:auto}
  :host(.medium) :is(.fx,.bd,.spk){min-width:22px;min-height:22px}
  :host(.medium) :is(.fx,.bd,.spk) ha-icon{--mdc-icon-size:14px}
  :host(.medium:not(.stacked)) .rchip .n{font-size:clamp(9px,${k(24)},11px)}
  :host(.medium:not(.stacked)) .rchip .v{font-size:clamp(9px,${k(22)},11px)}
  :host(.stacked){--u:clamp(6px,1vw,8px)}
  :host(.stacked) .main{flex-direction:column}
  :host(.stacked) .stage{flex:none;width:100%;aspect-ratio:${profile.plan.view.w}/${profile.plan.view.h}}
  :host(.v2.stacked) .side{flex:none;--u:8px;padding-bottom:env(safe-area-inset-bottom)}
  :host(.stacked) .rc-lg{display:grid;grid-template-columns:repeat(2,minmax(0,1fr))}
  :host(.stacked) .rc-lr{min-height:56px}
  :host(.stacked) .sh-body{overscroll-behavior:contain}`,
  // Let the browser pan the entire card, including the gutters and header.
  `#rc-mu .pl{max-width:none}
  :host(.v2:is(.medium,.compact,.isport)){height:calc(100dvh - var(--header-height,0px))}
  :host(.v2:is(.medium,.compact,.isport)) .root{padding-top:0;overflow:auto;overscroll-behavior-y:contain;touch-action:pan-y pinch-zoom;scrollbar-width:none;--edge:calc(var(--u)*2.2)}
  :host(:is(.medium,.compact,.isport)) .head{position:sticky;top:0;z-index:4;padding-block:var(--edge);background:#060b1c}
  :host(:is(.medium,.compact,.isport)) .main{flex:1 0 auto;overflow:visible}
  :host(.v2:is(.medium,.compact,.isport)) .side{overflow:visible}
  :host(.medium:not(.stacked)) .stage{position:sticky;top:var(--map-top);height:var(--stH)}`,
].join('');
