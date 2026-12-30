// README artwork. Keep the real screens intact. The cover stacks the map drawings to illustrate the two floors.
import type { screens } from './picture-scenes.mts';

export type Screen = keyof typeof screens;
interface Picture {
  height: number;
  screens: Screen[];
  layout: (...images: string[]) => string;
}

export const artboard = (font: string, layout: string) => `<!doctype html><style>
  @font-face{font-family:Roboto;font-weight:100 900;src:url(data:font/woff2;base64,${font})}
  *{box-sizing:border-box}body{margin:0;font-family:Roboto,sans-serif}
  main{position:relative;overflow:hidden;height:100vh;border-radius:34px;color:white;background:var(--surface)}
  .device{position:absolute;padding:13px;background:#070a11;border:3px solid #354454;border-radius:37px;
    box-shadow:inset 0 0 0 2px #131821,0 2px 2px #fff8,0 8px 10px #06112645,0 28px 42px -10px #06112660}
  .device img{display:block;border-radius:21px;width:100%}
  .phone{border-radius:51px;padding:10px}.phone img{border-radius:37px}
  .grid{position:absolute;inset:-100%;background:linear-gradient(#8adcf525 1px,transparent 1px),
    linear-gradient(90deg,#8adcf525 1px,transparent 1px);background-size:82px 82px;transform:scaleY(.5) rotate(45deg)}
  .tag{font-size:29px;font-weight:620;letter-spacing:5px;text-transform:uppercase}
</style>${layout}`;

const frame = (image: string, x: number, y: number, width: number, phone = false) =>
  `<div class="device ${phone ? 'phone' : ''}" style="width:${width}px;left:${x}px;top:${y}px"><img src="${image}"></div>`;

const cover = (ground: string, upper: string) => `
<main style="--surface:radial-gradient(ellipse at 78% 62%,#225675,#0e2942 48%,#09182a 90%)">
  <div style="position:absolute;inset:0;mask-image:linear-gradient(90deg,transparent 20%,black 65%)"><div class="grid"></div></div>
  <style>
    .level{position:absolute;left:1240px;transform-origin:0 0;transform:matrix(.62,.28,-.555,.31,0,0);
      filter:brightness(1.4) saturate(1.28) drop-shadow(2px 3px #bfd5e8) drop-shadow(3px 4px #708ba5) drop-shadow(5px 5px #355371) drop-shadow(26px 30px 32px #020c1bd9)}
    .guide{position:absolute;height:230px;border-left:2px dashed #a5e9ff77}
    .title{position:absolute;left:89px;top:232px}
    .brand{display:flex;gap:23px;align-items:center;color:#91dcfb}
    h1{font-size:120px;font-weight:770;letter-spacing:-6px;line-height:1;margin:42px 0 36px}
    p{font-size:50px;line-height:1.24;letter-spacing:-1px;margin:0;color:#cde0ee}
  </style>
  <img class="level" style="top:270px;width:940px" src="${ground}">
  <div class="guide" style="left:818px;top:310px"></div>
  <div class="guide" style="left:1611px;top:239px"></div>
  <img class="level" style="top:49px;width:680px" src="${upper}">
  <div class="title">
    <div class="tag brand"><svg width="73" height="66" viewBox="0 0 74 66" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round">
      <path d="M4 21 37 4 70 21 37 38Z M4 33 37 50 70 33 M4 45 37 62 70 45"/>
      <path d="M21 12.5 37 21 37 38 M37 21 53 13"/></svg>For Home Assistant</div>
    <h1>Home cards</h1>
    <p>Draw your floor plan.<br>Choose your controls.</p>
  </div>
</main>`;

export const pictures: Record<string, Picture> = {
  'home-cards': { height: 844, screens: ['ground', 'upper'], layout: cover },
  design: {
    height: 1030, screens: ['editor', 'live'],
    layout: (editor, live) => `<main style="--surface:linear-gradient(135deg,#b7d8e9,#dcebea 55%,#f2d6bd)">
      ${frame(editor, 48, 87, 1110)}${frame(live, 1204, 63, 428, true)}</main>`,
  },
  skies: {
    height: 430, screens: ['styles'],
    layout: image => `<main style="--surface:#0c1b30;display:grid;place-items:center"><img style="width:94%" src="${image}"></main>`,
  },
  controls: {
    height: 1120, screens: ['chores', 'lights', 'climate'],
    layout: (...phones) => `<main style="--surface:linear-gradient(120deg,#153c57,#0d1c35 50%,#31345f)">
      <div class="grid"></div>${phones.map((image, i) => frame(image, 85 + i * 518, 63, 474, true)).join('')}</main>`,
  },
  garage: {
    height: 1038, screens: ['custom'],
    layout: image => `<main style="--surface:linear-gradient(145deg,#bdd7eb,#9ecaca)">${frame(image, 116, 56, 1448)}</main>`,
  },
  library: {
    height: 1038, screens: ['music'],
    layout: image => `<main style="--surface:linear-gradient(130deg,#ab869f,#efb38b)">${frame(image, 116, 56, 1448)}</main>`,
  },
  'photo-frame': {
    height: 620, screens: ['panel', 'idle'],
    layout: (panel, idle) => `<main style="--surface:linear-gradient(115deg,#ecd8c5,#f6eede 45%,#dbc6ad)">
      ${frame(panel, 54, 85, 765)}${frame(idle, 861, 85, 765)}</main>`,
  },
};
