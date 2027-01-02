// How the window of status-part.ts looks. The window has these styles in it: the settings are still there when they leave no map to show.

import { BOTTOM_EDGE, CARD, EDGE, frost, listCss, INSET, PANEL, px, SKY, SOFT, TEXT, TOP_EDGE, TYPE } from '../../ui/styles.ts';
import { buttonCss } from '../../ui/button.ts';

export const statusCss = `
  .status{padding:0;color:${TEXT};width:min(94vw,680px);max-height:min(84dvh,calc(100dvh - ${TOP_EDGE} - ${BOTTOM_EDGE}));
    overflow:hidden;${CARD};background:${PANEL}}
  .status>header>ha-icon{color:${SKY};margin-right:${px(12)}}
  .status>header>span{flex:1;overflow-wrap:anywhere}
  .status[open]{display:flex;flex-direction:column}
  .status::backdrop{background:#04081499;backdrop-filter:${frost(6)}}
  .status>header{flex:none;display:flex;align-items:center;justify-content:space-between;font-size:${TYPE.title};font-weight:600;
    padding:${px(8)} ${px(8)} ${px(8)} ${INSET}}
  .status .inside{flex:0 1 auto;min-height:0;overflow:auto}
  ${listCss}${buttonCss}
  .status .warning-list h3{display:flex;align-items:center;gap:${px(8)};margin:0;
    padding:${px(12)} ${INSET} ${px(2)};font-size:${TYPE.small};font-weight:600;color:${SOFT}}
  .status .li{width:100%;padding:${px(8)} ${INSET};text-align:left}
  .status .li:active{background:#ffffff14}
  .status .li:focus-visible{outline:2px solid ${SKY};outline-offset:-3px}
  .status .li small{display:block;margin-top:${px(2)};font-size:${TYPE.small};line-height:1.4;color:${SOFT}}
  .status :is(.to-settings,.to-devices,.to-photos,.to-motion)>ha-icon:first-child,.status [aria-checked=true]>ha-icon:last-child{color:${SKY}}
  .status :is(.to-photos,.to-motion)>ha-icon:last-child{--mdc-icon-size:${px(34)}}
  .status :is(.to-settings,.to-devices,.to-photos,.to-motion){flex:none;font-weight:600;border-top:1px solid ${EDGE}}
  .status.settings{width:min(96vw,1140px);height:min(92dvh,940px);max-height:none}
  .status home-settings-card{flex:1;min-height:0;overflow:auto}
  @media(max-width:640px),(max-height:520px){
    .status.settings{width:100vw;max-width:none;height:100dvh;border:0;border-radius:0;padding:${TOP_EDGE} 0 ${BOTTOM_EDGE}}
  }
`;
