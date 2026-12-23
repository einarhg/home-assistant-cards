// The screen beside the plan (Lights, Climate, Media), and the Media tab's layout: the music card and Movie night, as
// high as each other with their pictures in line. The music card has the player beside the library where there is room,
// else above it; on a phone, or a tall screen, Movie night goes below, or above while a film plays.

import { deckCss } from '../../features/music/music.ts';
import { CARD, TRAY } from '../../ui/panel.ts';
import { SKY, SKY_INK } from '../../ui/styles.ts';

export const screensCss = `
  .screen{display:none;position:relative;flex:1 1 0;min-height:0;container-type:size}
  :host(.away) .main{display:none!important}
  :host(.away) .screen{display:block}
  .screen>*{position:absolute;inset:0}
  ${deckCss}
  .media{--film:clamp(340px,33cqw,600px);--pad:clamp(14px,calc(var(--film)*.03),32px);--pic:calc((var(--film) - 2*var(--pad) - 2px)*.3866);
    display:grid;grid-template-columns:minmax(0,1fr) var(--film);align-content:start;gap:clamp(14px,1.6cqw,28px);overflow:auto;scrollbar-width:none}
  .media:not(:has(.film-menu)){grid-template-columns:minmax(0,1fr)}
  .media>*{min-width:0}
  .music{display:grid;grid-template:auto minmax(0,1fr)/minmax(300px,.8fr) minmax(0,1fr);gap:14px 28px;
    padding:var(--pad);border:1px solid #ffffff1c;border-radius:26px;background:${CARD};color:#f5f6ff}
  .music:not(:has(.lib)){grid-template-columns:minmax(0,1fr)}
  .music header{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:10px}
  .music h2{display:flex;align-items:center;gap:10px;margin:0;font-size:21px;font-weight:550;letter-spacing:-.03em}
  .music h2 ha-icon{color:#9ccaff;--mdc-icon-size:24px}
  .music header span{font-size:13px;color:#b4c1da}
  .speakers{display:flex;padding:4px;gap:4px;border-radius:17px;background:${TRAY}}
  .deck .speakers button{display:block;flex:1 1 auto;min-width:0;height:44px;padding:0 8px;border:0;border-radius:13px;
    background:none;color:inherit;font-size:14px;font-weight:500;white-space:nowrap;overflow:hidden;
    text-overflow:ellipsis}
  .deck .speakers button.on{background:${SKY};color:${SKY_INK}}
  .speakers button.pend{animation:blink 1s infinite}
  .speakers ha-icon{display:none}
  .lib{position:relative;min-width:0;min-height:0}
  @container(min-width:1101px){
    .media{grid-template-rows:minmax(min-content,min(100%,640px))}
    .music .dk-art{flex:1 1 var(--pic)}
  }
  @container(max-width:1100px){
    .media .music{grid-template:auto/minmax(0,1fr);gap:12px}
    .music .deck{display:grid;grid-template-columns:auto minmax(0,1fr);column-gap:18px}
    .music .dk-art{grid-area:1/1/4;width:152px;height:152px}
    .music .dk-sleeve{height:100%;border-radius:0;box-shadow:none;transform:translate(-50%,-50%)!important}
    .music .dk-disc{display:none}
    .music .dk-title{margin:0;align-self:end}
    .music .dk-prog{margin:0}
    .music .dk-vol{grid-column:1/-1;margin-top:6px}
    .music .dk-more{grid-column:1/-1;margin-top:2px}
  }
  @container(max-width:780px){
    .media{grid-template-columns:minmax(0,1fr);align-content:start;gap:14px;padding-bottom:12px}
    .media.film-on .film-menu{order:-1}
  }
  @container(max-width:599px){
    .media .music{gap:10px}
    .music .deck{column-gap:14px}
    .music .dk-art{grid-area:1/1/3;width:96px;height:96px}
    .music .dk-title{align-self:center}
    .music .dk-ctl{grid-column:1/-1}
    .music .dk-vol{margin:0}
  }
`;
