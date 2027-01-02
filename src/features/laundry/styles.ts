import { applianceMotionCss } from '../../devices/appliance/index.ts';
import { px, SOFT, stateCss, TITLE, TYPE } from '../../ui/styles.ts';

export const laundryCss = `
  .wtop{display:flex;align-items:center;gap:${px(12)}}
  .machine{width:${px(96)};height:auto;flex:none}
  ${applianceMotionCss}
  .vt{flex:1;min-width:0;cursor:pointer}
  .big{${TITLE};line-height:1.2;overflow-wrap:anywhere}
  .sub{font-size:${TYPE.small};color:${SOFT}}
  .wbar{margin-top:${px(12)}}
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${px(8)};margin-top:${px(10)}}
  .ban{display:flex;align-items:center;gap:${px(10)};margin-top:${px(12)};padding:${px(8)} ${px(8)} ${px(8)} ${px(12)};border-radius:${px(12)};border:1px solid;
    font-size:${TYPE.small}}
  ${stateCss('.ban')}
  .ban ha-icon{flex:none;--mdc-icon-size:${px(20)}}
  .ban div{flex:1;min-width:0}.ban b{display:block;font-size:${TYPE.words}}
  .finer>summary{display:list-item;min-height:${px(44)};padding:${px(12)} ${px(4)};box-sizing:border-box;font-size:${TYPE.small};color:${SOFT};cursor:pointer}
  .finer .grid2{margin-top:0}
  .note{display:block;font-size:${TYPE.small};color:${SOFT};margin-top:${px(8)}}
  .wctl{display:flex;gap:${px(8)};margin-top:${px(12)}}
  .wctl .btn{flex:1}
`;
