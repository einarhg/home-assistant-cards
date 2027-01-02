// How the page of the settings looks.

import { simulationCss } from '../preview.ts';
import { compareCss } from './compare.ts';
import { workspaceCss } from './workspace-styles.ts';
import { topicCss } from '../topics.ts';
import { firstDraftCss } from '../first/first-draft.ts';
import { formCss } from '../form-styles.ts';
import { textsCss } from '../texts-view.ts';
import { panelCss } from '../../../ui/panel.ts';
import { EDGE, GOOD, NAVY, SKY, SOFT, TEXT, TRAY, TYPE, WARN, px, pageHeight } from '../../../ui/styles.ts';
import { backCss } from './back.ts';
import { besideCss } from './beside.ts';
import { llmCss } from './llm.ts';
import { outcomeCss } from './outcome.ts';
import { reviewCss } from './review.ts';
import { statusCss } from './status.ts';
import { tasksCss } from './tasks.ts';

export const CSS = `${panelCss}
  main:has(.scroll){height:${pageHeight('100dvh', '56px')};grid-template-rows:minmax(0,1fr);padding-block:8px}
  :host([embedded]) main:has(.scroll){height:100%;padding:0}
  .scroll{overflow:auto;min-height:0;flex:1;padding:4px;margin-inline:-4px;scroll-padding:6px}
  /* One scroll area, for all that it says. The buttons stay at its lower edge, whatever is open above them. */
  .save{border-top:1px solid ${EDGE};padding-top:8px;display:flex;flex-direction:column;max-height:45%;overflow:auto;scroll-padding-bottom:64px}
  .save>*{flex:none}
  .save .row{overflow-wrap:anywhere;min-height:44px;color:${SKY};text-align:left}
  .save .check{margin:0;padding:4px 0}
  .save .check:empty{display:none}
  .save>nav{margin:0;padding-bottom:10px;position:sticky;bottom:0;z-index:1;background:${NAVY}}
  p{font-size:16px;line-height:1.5;margin:16px 0}
  a:not(.btn){color:${SKY}}
  ul{margin:10px 0;padding-left:20px;line-height:1.6;font-size:15px;overflow-wrap:anywhere}
  code{color:#f8cf9c}
  .wrong li{margin:6px 0}
  details{border-top:1px solid ${EDGE};padding:6px 0}
  summary{min-height:44px;display:flex;align-items:center;gap:10px;cursor:pointer;font-size:${TYPE.words};line-height:1.4}
  summary::-webkit-details-marker{display:none}
  :is(summary,input,textarea,select):focus-visible{outline:2px solid ${SKY};outline-offset:2px}
  .lookup input:focus-visible{outline:none}
  .lookup:has(input:focus-visible){outline:2px solid ${SKY};outline-offset:2px}
  summary b{margin-left:auto;background:${TRAY};border-radius:12px;padding:2px 10px;font-weight:550}
  textarea{width:100%;height:min(56vh,640px);margin-top:14px;padding:12px;border-radius:14px;
    border:1px solid #ffffff73;background:${TRAY};color:${TEXT};font:13px/1.5 ui-monospace,Consolas,monospace;
    white-space:pre;resize:vertical}
  details textarea{height:min(40vh,420px);margin:0 0 10px}
  .scroll>p:first-child,.scroll>textarea:first-child{margin-top:0}
  .scroll>textarea,.scroll>details>textarea[data-module]{display:block;tab-size:2;line-height:1.6;padding:16px;scroll-padding:16px}
  .scroll>textarea{margin-bottom:16px}
  .scroll>details:has(>textarea[data-module])>summary{min-height:52px;overflow-wrap:anywhere}
  .new{display:flex;flex-wrap:wrap;align-items:center;gap:10px}
  .scroll>.new:last-child{margin-bottom:0}
  .new span{flex:1 1 180px;min-width:0;overflow-wrap:anywhere}
  .new input{flex:1 1 160px;min-width:0;min-height:44px;padding:0 12px;border-radius:14px;
    border:1px solid #ffffff26;background:${TRAY};color:${TEXT};font:15px ui-monospace,Consolas,monospace}
  .check{min-height:28px;margin:10px 2px;font-size:14px;color:${GOOD}}
  .check:has(ul){color:inherit}
  nav{margin-top:14px}
  .new>.btn{max-width:100%;margin-left:auto;overflow-wrap:anywhere}
  @container(width < 440px){
    .scroll>.new>input,.scroll>.new>.btn{flex:1 0 100%}
  }
  h3{margin:22px 0 6px;font-size:${TYPE.small};font-weight:600;color:${SOFT}}
  details>details{margin-left:12px}
  summary::before,:is(.repair,.away,.more,.advanced,.request)>summary::after{
    content:'';display:block;flex:none;width:7px;height:7px;border:solid currentColor;border-width:0 2px 2px 0}
  summary::before{color:${SKY};transform:rotate(-45deg);margin-inline:2px 4px}
  details[open]>summary::before{transform:rotate(45deg)}
  .texts summary::before,.value summary::before{display:none}
  .repair>summary{color:${WARN}}
  :is(.repair,.away,.more,.advanced,.request)>summary{min-height:max(44px,${px(48)});font-size:${TYPE.words};font-weight:550;overflow-wrap:anywhere}
  :is(.repair,.away,.more,.advanced,.request)>summary::before{display:none}
  :is(.repair,.away,.more,.advanced,.request)>summary::after{color:${SOFT};transform:rotate(45deg);margin-inline:2px 4px}
  :is(.repair,.away,.more,.advanced,.request)[open]>summary::after{transform:rotate(225deg)}
  :is(.repair,.away,.more,.advanced,.request)>summary ha-icon{--mdc-icon-size:${px(20)};flex:none}
  :is(.repair,.away,.more,.advanced,.request){padding:0}
  .advanced>summary>span{flex:1}
  ${formCss}
  ${firstDraftCss}
  ${topicCss}
  ${tasksCss}
  ${textsCss}
  ${llmCss}
  ${backCss}
  ${besideCss}
  ${statusCss}
  ${reviewCss}
  ${outcomeCss}
  ${simulationCss}
  ${compareCss}
  ${workspaceCss}`;
