// How the rows of devices look (rows.ts). A card with them has the look of buttons, selectors, sections, second taps and the bar of a curtain too.

import { px, SKY, SOFT, TYPE, WARN } from '../../ui/styles.ts';

/** The boxes of list.ts, each as high as what is in it. The card gives them their place. */
export const deviceListCss = `
  .collection-links{display:flex;gap:${px(6)};flex-wrap:wrap}
  .collection-links:not(:empty){margin-top:${px(8)}}
  .collection-links a{color:inherit;text-decoration:none}
  .dev-room{padding:${px(12)} ${px(14)};min-width:0}
  .dev-room>h3{margin:0 0 ${px(6)};font-size:${TYPE.words};font-weight:600;overflow-wrap:anywhere}
  .dev-room.warns>h3{color:${WARN}}
  .dev-room .kv{flex-wrap:nowrap}
  .dev-room .kv .btns{flex:none}
  .dev-room .facts div+div{margin-top:${px(2)}}
`;

export const deviceRowsCss = [
  `.kv{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:${px(8)};min-height:${px(44)};font-size:${TYPE.words}}
  .kv+.kv{margin-top:${px(6)}}
  .kv .k{display:flex;align-items:center;gap:${px(10)};min-width:0;overflow-wrap:anywhere}
  .kv .k ha-icon{flex:none;--mdc-icon-size:${px(20)};color:${SOFT}}
  .kv .step{flex:none;align-items:center;flex-wrap:nowrap}.kv .step output{min-width:${px(64)};text-align:center;font-variant-numeric:tabular-nums}
  .kv select{width:auto;max-width:60%;flex:0 1 auto}
  .kv:has([data-act=svc]){flex-wrap:nowrap}.kv [data-act=svc]{min-width:${px(44)};padding:0}
  .facts{margin:${px(4)} 0 ${px(8)};font-size:${TYPE.small};line-height:1.4;color:${SOFT};overflow-wrap:anywhere}
  .each summary{min-height:${px(44)};display:flex;align-items:center;gap:${px(10)};cursor:pointer;color:${SKY};font-size:${TYPE.words}}`,
  // A name, and a bar for how far each is open. The bars get what the name leaves, or go below it, so it never breaks inside a word for them.
  '.kv .k:has(.how-open),.how-open,.minis{flex:1}',
  `.how-open{min-width:0;display:flex;flex-wrap:wrap;align-items:center;gap:${px(6)} ${px(8)}}.minis{display:flex;gap:${px(8)}}`,
];
