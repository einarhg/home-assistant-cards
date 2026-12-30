// README artwork. Keep the real screens intact: the first one is the Home Map as it is, with nothing around it.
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
</style>${layout}`;

const frame = (image: string, x: number, y: number, width: number, phone = false) =>
  `<div class="device ${phone ? 'phone' : ''}" style="width:${width}px;left:${x}px;top:${y}px"><img src="${image}"></div>`;

export const pictures: Record<string, Picture> = {
  'home-cards': { height: 1080, screens: ['whole'], layout: (image) => `<main><img style="display:block;width:100%" src="${image}"></main>` },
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
