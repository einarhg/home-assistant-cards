// How the page of the settings looks.

import { simulationCss } from '../preview.ts';
import { compareCss } from './compare.ts';
import { workspaceCss } from './workspace-styles.ts';
import { topicCss } from '../topics.ts';
import { formCss } from '../form-styles.ts';
import { textsCss } from '../texts-view.ts';
import { panelCss } from '../../../ui/panel.ts';
import { EDGE, GOOD, SKY, SOFT, TEXT, TRAY, TYPE, WARN, px, pageHeight } from '../../../ui/styles.ts';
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
  .save{border-top:1px solid ${EDGE};padding-top:8px;display:flex;flex-direction:column;max-height:45%}
  .save .row{overflow-wrap:anywhere;min-height:44px;color:${SKY};text-align:left}
  .save .check{margin:0;padding:4px 14px}
  .save .check:empty{display:none}
  .save>.refused{overflow:auto}
  .save>nav{margin:0;flex:none}
  p{font-size:16px;line-height:1.5;margin:16px 0}
  a:not(.btn){color:${SKY}}
  ul{margin:10px 0;padding-left:20px;line-height:1.6;font-size:15px;overflow-wrap:anywhere}
  code{color:#f8cf9c}
  .wrong li{margin:6px 0}
  details{border-top:1px solid ${EDGE};padding:6px 0}
  summary{min-height:44px;display:flex;align-items:center;gap:8px;cursor:pointer;font-size:16px}
  summary b{margin-left:auto;background:${TRAY};border-radius:12px;padding:2px 10px;font-weight:550}
  textarea{width:100%;height:min(56vh,640px);margin-top:14px;padding:12px;border-radius:14px;
    border:1px solid #ffffff26;background:${TRAY};color:${TEXT};font:13px/1.5 ui-monospace,Consolas,monospace;
    white-space:pre;resize:vertical}
  details textarea{height:min(40vh,420px);margin:0 0 10px}
  .new{display:flex;gap:10px}
  .new span{flex:1;align-self:center}
  .new input{flex:1;min-width:0;padding:0 12px;border-radius:14px;
    border:1px solid #ffffff26;background:${TRAY};color:${TEXT};font:15px ui-monospace,Consolas,monospace}
  .check{min-height:28px;margin:10px 2px;font-size:14px;color:${GOOD}}
  .check:has(ul){color:inherit}
  nav{margin-top:14px}
  h3{margin:22px 0 6px;font-size:${TYPE.small};font-weight:600;color:${SOFT}}
  details>details{margin-left:12px}
  summary::before{content:"›";color:${SKY};font-size:20px}
  details[open]>summary::before{transform:rotate(90deg)}
  .texts summary::before{display:none}
  .repair>summary{color:${WARN}}
  :is(.repair,.away,.more,.advanced,.request)>summary{min-height:max(44px,${px(48)});font-size:${TYPE.words};font-weight:550;overflow-wrap:anywhere}
  :is(.repair,.away,.more,.advanced,.request)>summary::before{display:none}
  :is(.repair,.away,.more,.advanced,.request)>summary::after{content:'⌄';color:${SOFT};font-size:${TYPE.title}}
  :is(.repair,.away,.more,.advanced,.request)[open]>summary::after{transform:rotate(180deg)}
  :is(.repair,.away,.more,.advanced,.request)>summary ha-icon{--mdc-icon-size:${px(20)};flex:none}
  :is(.repair,.away,.more,.advanced,.request){padding:0}
  .advanced>summary>span{flex:1}
  ${formCss}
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
