// How the window of status-part.ts looks. The window has these styles in it: the settings are still there when they leave no map to show.

import { closeCss } from '../../ui/close.ts';
import { BOTTOM_EDGE, EDGE, listCss, PANEL, SKY, SOFT, TEXT, TOP_EDGE, u } from '../../ui/styles.ts';

export const statusCss = `
  .status{padding:0;color:${TEXT};background:${PANEL};border:1px solid ${EDGE};border-radius:${u(3)};width:min(94vw,520px);max-height:84vh;
    overflow:hidden;box-shadow:0 10px 28px #02061266}
  .status[open]{display:flex;flex-direction:column}
  .status::backdrop{background:#04081499;backdrop-filter:blur(6px)}
  .status>header{flex:none;display:flex;align-items:center;justify-content:space-between;font-size:max(18px,${u(3.2)});font-weight:600;
    padding:${u(2)} ${u(2.5)}}
  .status .inside{flex:0 1 auto;min-height:0;overflow:auto}
  ${listCss}
  .status .li{width:100%;text-align:left;min-height:44px;font-size:max(15px,${u(2.4)});padding:${u(1.8)} ${u(2.5)}}
  .status .li:active{background:#ffffff14}
  .status button:focus-visible{outline:2px solid ${SKY};outline-offset:-3px}
  .status .li>ha-icon{--mdc-icon-size:1.3em}
  .status small{display:block;margin-top:.4em;font-size:.85em;line-height:1.4;color:${SOFT}}
  .status .to-settings{flex:none;border-top:1px solid ${EDGE}}
  ${closeCss}
  .status.settings{width:min(94vw,920px);height:min(92dvh,940px);max-height:none}
  .status home-settings-card{flex:1;min-height:0;overflow:auto}
  @media(max-width:640px),(max-height:520px){
    .status.settings{width:100vw;max-width:none;height:100dvh;border:0;border-radius:0;padding:${TOP_EDGE} 0 ${BOTTOM_EDGE}}
  }
`;
