// How the page fits phones, unfolded phones and tall screens.

import { BOTTOM_EDGE, CORNER, EDGE, FAINT, LOOSE, px, SHADE, TOP_EDGE, TRAY, k, pageHeight, u, withoutBlur } from '../../ui/styles.ts';
import { LOWEST_PLAN, PANEL_PEEK } from './layout.ts';

export const layoutCss = [
  // Side panel: scrolling, and the home's buttons
  `:host(.v2:not(.isport)) .side{overflow-y:auto;scrollbar-width:none;overscroll-behavior:contain}
  :host(.v2:not(.isport)) .side::-webkit-scrollbar{display:none}
  :host(.v2) .side>*{flex-shrink:0}`,
  `:host(.compact) .head{gap:10px;--u:4px}
  :host(.compact) .head :is(.hsep,.clock .h2){display:none}
  :host(.compact) .head .h1{font-size:calc(28px*var(--steady))}
  :host(.compact) .head .sum .s2{font-size:calc(12.5px*var(--calm))}
  :host(:is(.compact,.medium)) .head button.s1~.s2{display:none}
  :host(.compact) .fx,:host(:is(.compact,.narrow)) .spk .st{display:none!important}
  :host(.compact) .bd .lbl{top:50%;left:100%;transform:translateY(-50%);margin:0 0 0 4px}
  :host(.compact) .rchip{padding:4px}
  :host(.compact) .bd[data-kind=vacuum] .lbl{top:100%;left:50%;transform:translateX(-50%);margin:3px 0 0}
  :host(.compact) .head .sum .s2{white-space:normal;line-height:1.12;max-height:2.24em}
  :host(.compact) .rchip .n{font-size:max(13px,${k(18)})}
  :host(.compact) .rchip .v{font-size:max(12px,${k(16)})}
  :host(.compact) #over.small .rchip .n{font-size:max(12px,${k(18)})}
  :host(.compact) #over.small .rchip .v{font-size:max(11px,${k(16)})}
  :host(.narrow){--low:60px;--under:${TRAY}}
  :host(.narrow) .root{bottom:var(--low)}
  :host(.narrow) .head .panels{display:none}
  :host(.narrow) .low{display:flex;position:absolute;z-index:3;inset:auto 0 0;height:var(--low);align-items:start;
    padding:4px 6px;border:solid ${EDGE};border-width:1px 0 0;border-radius:0;box-shadow:none;background:${TRAY}f7;
    -webkit-backdrop-filter:none;backdrop-filter:none}
  :host(.narrow) .low button{flex:1;flex-direction:column;gap:3px;min-width:0;min-height:50px;padding:0;
    font-size:min(12px,calc(5.8vw/var(--text,1)));white-space:nowrap}
  .panels.snug>button{gap:${px(5)};padding:0 ${px(8)}}
  :host(.narrow) .low.snug>button{flex:1 1 auto;min-width:44px;padding:0 1px}
  .panels.signs>button:not([aria-current]){flex:1 1 ${px(44)};min-width:44px;padding:0}
  .panels.signs>button:not([aria-current]) span{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
  .panels.signs>[aria-current]{flex:1 0 auto}
  :host(.narrow) .low.signs>[aria-current]{flex:1 1 auto;min-width:0;padding:0 5px}
  .low.signs>[aria-current] span{max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:calc(1em*var(--fit,1))}
  :host(.narrow) .sheet{bottom:calc(var(--low) + var(--edge))}
  :host(.narrow) .toast{bottom:calc(var(--low) + 16px + ${BOTTOM_EDGE})}
  :host(.compact:not(.isport)) .main{flex-direction:column}
  :host(.compact:not(.isport)) .stage{flex:none;height:max(${LOWEST_PLAN}px,calc(var(--stH) - var(--tools)));container-type:inline-size}
  :host(.compact:not(.isport)) .side{flex:auto}
  :host(.compact) .wpop{position:fixed;inset:0!important;height:auto!important;
    padding-block:calc(${u(3)} + ${TOP_EDGE}) calc(${u(3)} + ${BOTTOM_EDGE})}
  :host(.compact:not(.isport)) .sheet{max-width:95%}
  @container (max-width:660px){
    :host(.medium) .clock .h2{display:none}
  }
  :host(.compact) :is(.bd,.spk){min-width:30px;min-height:30px}
  :host(.compact) :is(.bd,.spk) ha-icon{--mdc-icon-size:max(15px,${k(21)})}`,
  // Unfolded phones keep the horizontal plan and fixture controls in both orientations.
  `:host(.medium){--u:clamp(6px,.8vw,7px)}
  :host(.medium) .head{--u:4.5px;gap:8px}
  :host(.medium) .head .h1{font-size:calc(32px*var(--steady))}
  :host(.medium:not(.stacked)){--rail-width:calc(clamp(252px,31vw,292px)*var(--text,1))}
  :host(.v2.medium:not(.stacked)) .side{container-type:inline-size}
  :host(.medium:not(.stacked)) #rc-wx{--s:clamp(.72px,.36cqw,1px);padding:12px}
  :host(.medium) .rchip{padding:3px 5px}
  :host(.medium) .rchip .n{font-size:clamp(11px,${k(20)},14px)}
  :host(.medium) .rchip .v{font-size:clamp(11px,${k(18)},13px);height:auto}
  :host(.medium) #over.small .rchip :is(.n,.v){font-size:11px}
  :host(.medium) :is(.fx,.bd,.spk){--grown:calc(8px*(var(--text,1) - 1));min-width:calc(28px + var(--grown));min-height:calc(28px + var(--grown))}
  :host(.medium) :is(.fx,.bd,.spk) ha-icon{--mdc-icon-size:calc(14px + var(--grown))}
  :host(.medium:not(.stacked)) .rchip{padding:2px 4px;gap:0}
  :host(.medium:not(.stacked)) .rchip .n{font-size:clamp(9px,${k(24)},11px)}
  :host(.medium:not(.stacked)) .rchip .v{font-size:clamp(9px,${k(22)},11px)}
  :host(.stacked){--u:clamp(6px,1vw,8px)}
  :host(.stacked) .main{flex-direction:column}
  :host(.stacked) .stage{flex:none;aspect-ratio:var(--plan);max-height:calc(var(--stH) - var(--tools) - ${PANEL_PEEK.stacked}px)}
  :host(.stacked.narrow) .stage{max-height:calc(var(--stH) - var(--tools) - ${PANEL_PEEK.cramped}px)}
`,
  // Let the browser pan the entire card, including the gutters and header.
  `#rc-act{display:flex;flex-flow:row wrap;gap:${px(10)}}
  #rc-act .btn{flex:1 1 ${px(80)};min-width:min-content}
  :host(.v2:is(.medium,.compact,.isport)){height:${pageHeight('100dvh')}}
  :host(.v2:is(.medium,.compact,.isport)) .root{padding-top:0;overflow:auto;overscroll-behavior-y:contain;
    touch-action:pan-y pinch-zoom;scrollbar-width:none;--edge:calc(var(--u)*2.2)}
  :host(:is(.medium,.compact,.isport)) .head{position:sticky;top:0;z-index:4;margin-inline:calc(-1*var(--edge));padding:var(--edge);
    -webkit-backdrop-filter:blur(14px);backdrop-filter:blur(14px)}
  :host(.stacked.narrow) .head{padding-block:8px}
  ${withoutBlur(`:host(:is(.medium,.compact,.isport)) .head{background:${SHADE},var(--sky);background-size:100% ${pageHeight('100dvh')}}`)}
  :host(:is(.medium,.compact,.isport)) .main{flex:1 0 auto;overflow:visible}
  :host(.v2:is(.medium,.compact,.isport)) .side{overflow:visible}
  :host(.medium:not(.stacked)) .stage{position:sticky;top:var(--map-top);height:calc(var(--stH) - var(--tools))}`,
  // Where the side panel is below the plan, the home's buttons come first, low enough to leave room for the music.
  `:host(.v2:is(.isport,.stacked)) #rc-act .btn{flex-direction:row;gap:${px(8)};min-height:${px(56)}}`,
  // There the plan is pinned at the same place and size on every tab, and the panel slides over it like a sheet. On an
  // upright phone the plan is as high as it needs, and leaves room for the panel's first buttons. It goes from edge to edge of the
  // screen: what stands on it keeps clear of those (label-fit.ts).
  `:host(.v2.isport) .stage{flex:none;aspect-ratio:var(--plan);max-height:calc(var(--stH) - var(--tools) - ${PANEL_PEEK.isport}px)}
  :host(.v2:is(.isport,.stacked)) .stage{position:sticky;top:var(--map-top);width:calc(100% + 2*var(--edge) - var(--column));
    margin-inline:calc(var(--column) - var(--edge)) calc(-1*var(--edge))}
  :host(.v2:is(.isport,.stacked)) .stage>.floors{left:calc(var(--edge) - var(--column))}
  :host(.v2:is(.isport,.stacked)) .overlay{inset-inline:var(--edge)}
  :host(.v2:is(.isport,.stacked)) .main{gap:0}
  :host(.v2:is(.isport,.stacked)) .side{position:relative;z-index:3;flex:auto;margin:8px calc(-1*var(--edge)) 0;
    padding:18px var(--edge) 14px;border-radius:${CORNER} ${CORNER} 0 0;background:linear-gradient(#132137f5,#0e192cf9);
    --glass:#afcfff10;${LOOSE};
    border-top:1px solid #f0f7ff30;box-shadow:0 -7px 24px #06132666}
  :host(.isport) #rc-act .btn{padding-inline:5px}
  .grip{display:none}
  :host(.v2:is(.isport,.stacked)) .grip{display:block;position:absolute;z-index:1;top:-6px;left:50%;
    width:120px;height:26px;margin-left:-60px;border-radius:13px}
  .grip i{display:block;width:44px;margin:auto;border-radius:3px;background:${FAINT}}
  .grip i{height:8px;clip-path:polygon(0 65%,50% 0,100% 65%,100% 100%,50% 43%,0 100%)}
  .grip[aria-expanded=true] i{transform:rotate(180deg)}
  :host(.stacked.narrow) .main:has(>.floors) .stage{max-height:calc(var(--stH) - max(var(--tools),${PANEL_PEEK.cramped}px));margin-bottom:0}
  :host(.v2.stacked.narrow) .side{padding-top:${PANEL_PEEK.cramped}px}
  .main>.floors{position:relative;z-index:4;bottom:auto;align-self:flex-start;margin:14px 0 calc(-6px - var(--tools))}
  :host(:is(.compact,.medium)) .floors button{font-size:calc(15px*var(--calm))}
  :host(:is(.compact,.medium)) .floors:not(.column) button{padding:0 14px}
  .main>.floors+.side{padding-top:calc(var(--tools) + 14px)!important}
  .main>.floors+.side .grip{left:80%}`,
].join('');
