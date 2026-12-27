// How the page of the settings looks.

import { formCss } from '../form-styles.ts';
import { textsCss } from '../texts-view.ts';
import { panelCss } from '../../../ui/panel.ts';
import { CONTROL, EDGE, GOOD, SKY, SOFT, TEXT, TRAY } from '../../../ui/styles.ts';
import { backCss } from './back.ts';
import { besideCss } from './beside.ts';
import { llmCss } from './llm.ts';
import { outcomeCss } from './outcome.ts';
import { reviewCss } from './review.ts';
import { statusCss } from './status.ts';
import { tasksCss } from './tasks.ts';

export const CSS = `${panelCss}
  p{font-size:16px;line-height:1.5;margin:16px 0}
  a{color:${SKY}}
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
  .new button{min-height:44px;padding:0 14px;border-radius:12px;background:${CONTROL};white-space:nowrap}
  .new input{flex:1;min-width:0;padding:0 12px;border-radius:14px;
    border:1px solid #ffffff26;background:${TRAY};color:${TEXT};font:15px ui-monospace,Consolas,monospace}
  .check{min-height:28px;margin:10px 2px;font-size:14px;color:${GOOD}}
  .check:has(ul){color:inherit}
  nav{margin-top:14px}
  h3{margin:22px 0 6px;font-size:14px;font-weight:600;color:${SOFT}}
  h3.repair{color:#f8cf9c}
  ${formCss}
  ${tasksCss}
  ${textsCss}
  ${llmCss}
  ${backCss}
  ${besideCss}
  ${statusCss}
  ${reviewCss}
  ${outcomeCss}`;
