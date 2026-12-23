import { u, toneCss } from '../../ui/styles.ts';

export const drumCss = '.drum.on{animation:spin 2.4s linear infinite;transform-origin:50px 72px;transform-box:view-box}';

export const laundryCss = `
  .wtop{display:flex;align-items:center;gap:${u(2)}}
  .wm{width:${u(18)};height:auto;flex:none}
  ${drumCss}
  .wbar{margin-top:${u(1.2)}}
  .selw+.grid2{margin-top:${u(1.4)}}
  .ban{display:flex;align-items:center;gap:${u(1.4)};margin-top:${u(1.6)};padding:${u(1.4)} ${u(1.8)};
    border-radius:${u(2.6)};border:1px solid;font-size:${u(2)}}
  ${toneCss('.ban')}
  .ban ha-icon{flex:none}
  .ban div{flex:1;min-width:0}.ban b{display:block;font-size:${u(2.2)}}
  .note{display:block;font-size:${u(1.8)};opacity:.6;margin-top:${u(1.2)};white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .wctl{display:flex;justify-content:space-between;gap:${u(1)};margin-top:${u(1.2)}}
  .wctl .rb{width:${u(9)};height:${u(9)}}
  .won.won{width:100%;height:auto;min-height:48px;margin-top:${u(1.6)};font-size:max(15px,${u(2.1)})}
`;

export const laundryGrid = `
  .grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:${u(1.2)}}
`;

export const laundryLayout = `
  .big{font-size:${u(3.4)};font-weight:600;line-height:1.15;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .vt{flex:1;min-width:0;cursor:pointer}
  .vt .sub{margin-top:${u(0.5)}}
`;
