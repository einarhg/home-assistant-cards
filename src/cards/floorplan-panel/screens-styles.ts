// The screen beside the plan (Lights, Climate, Media), and the Media tab's layout: the player and Movie night side
// by side, the player's cover above its title where there is less room, and one column on a phone.

import { playerPageCss } from '../../shared/music.ts';
import { u } from '../../shared/styles.ts';

const page = (rules: string) => rules.trim().split('\n').map((rule) => `.media .pl.page ${rule.trim()}`).join('\n');

export const screensCss = `
  .screen{display:none;position:relative;flex:1 1 0;min-height:0;container-type:size}
  :host(.away) .main{display:none!important}
  :host(.away) .screen{display:block}
  .screen>*{position:absolute;inset:0}
  ${playerPageCss}
  .media{display:grid;grid-template-columns:minmax(0,1fr) minmax(340px,33%);gap:clamp(20px,4vw,72px);align-items:center;overflow:auto;scrollbar-width:none;padding-left:clamp(0px,3vw,52px)}
  .media:not(:has(.film)){grid-template-columns:1fr}
  .play{--page-u:clamp(4.4px,.92vmin,9px);min-width:0}
  .play .sources{width:min(100%,280px);margin-bottom:${u(3)}}
  .play .sources button{height:44px;font-size:15px;display:flex;align-items:center;justify-content:center;gap:8px}
  .play .sources ha-icon{--mdc-icon-size:20px}
  ${page(`
    .pl-in{column-gap:clamp(20px,4vw,64px)}
    .pl-art{width:min(${u(58)},23vw);margin:0}
    .pl-ctl{gap:clamp(4px,1.4vw,28px)}
    :is(.pl-k,.pl-times){font-size:max(13px,${u(1.9)})}
    :is(.pl-ctl,.pl-vol) button{min-width:46px;min-height:46px}`)}
  @container(min-width:600px) and (max-width:1360px){
    .play{--page-u:clamp(4.4px,.78cqh,8px)}
    ${page(`
      .pl-in{grid-template-columns:minmax(0,1fr);grid-template-areas:"art" "tt" "prog" "ctl" "vol"}
      .pl-art{width:min(38cqh,30vw);justify-self:center;margin-bottom:18px}
      .pl-ctl{justify-content:space-between}
      .pl-prog{margin-top:14px}`)}
  }
  @container(min-width:600px) and (max-width:780px){
    .play{--page-u:4.6px}
    .media{grid-template-columns:1fr;align-content:space-evenly;gap:18px;padding:0 8px}
    .media>.film{width:min(100%,560px);justify-self:center}
    ${page(`
      .pl-in{grid-template-columns:auto minmax(0,1fr);grid-template-areas:"art tt" "art prog" "art ctl" "art vol";column-gap:28px}
      .pl-art{width:min(26cqh,36vw);margin:0}`)}
  }
  @container(max-width:599px){
    .media{grid-template-columns:1fr;align-items:start;gap:22px;padding:0 4px 12px}
    ${page(`
      .pl-in{grid-template-columns:minmax(0,1fr);grid-template-areas:"art" "tt" "prog" "ctl" "vol"}
      .pl-art{width:min(58cqw,38cqh);justify-self:center;margin-bottom:14px}
      .pl-prog{margin-top:12px}`)}
  }
`;
