import { EDGE, FAINT, NAVY, PANEL, SKY, SOFT, TEXT, TINT, TYPE, WELL, px } from '../../../ui/styles.ts';

// The overview and editors share a header and a navigation rail. The plan takes both columns.
export const workspaceCss = `
  article{display:grid;min-height:0;height:100%;width:min(100%,1090px);padding:0;overflow:hidden;
    grid-template: auto minmax(0,1fr) / minmax(0,1fr);background:${NAVY}}
  :host([embedded]) article{padding:0;background:${NAVY}}
  article.canvas{width:100%}
  article>header,:host([embedded]) article>header{grid-column:1/-1;margin:0;min-width:0;padding:12px 18px;gap:12px;
    background:${PANEL};border-bottom:1px solid ${EDGE};position:relative;flex-wrap:wrap;justify-content:flex-start;align-items:center}
  header>h2{font-size:${TYPE.title};min-width:0;flex:1 1 110px;min-height:44px;line-height:1.25}
  article>header>span{display:flex;align-items:center;min-height:44px}
  :host([embedded]) article>header{padding-inline:74px}
  :host([embedded]) header>:is(.back,.x){position:absolute;top:12px}
  :host([embedded]) header>.back{left:18px}
  :host([embedded]) header>.x{right:18px}
  header>[data-a=search]{margin-left:auto}
  header>h2 ha-icon{color:${SKY};flex:none}
  header>.lookup{flex:1 1 35%;min-width:130px;max-width:460px;margin:0 0 0 auto;gap:8px;padding:0 12px}
  .lookup input{width:100%;min-height:42px}
  header>.lookup .btn{min-height:44px;margin:-1px -10px -1px 0}
  header>.plus{min-height:44px}
  header>.plus b{font-weight:550}
  .body{display:contents}
  .content,.task-list{min-height:0;min-width:0;scrollbar-width:thin;scrollbar-color:#49617e transparent}
  .content{display:flex;flex-direction:column;grid-row:2;padding:0 clamp(14px,2.5cqw,30px);
    background:radial-gradient(ellipse at 50% 0%,#162942,transparent 78%)}
  .scroll{padding-block:22px;scroll-padding-block:16px;scrollbar-width:thin;scrollbar-color:#49617e transparent}
  .task-list{overflow:auto;padding:12px;background:#122035;border-right:1px solid ${EDGE};grid-row:2}
  .task-list:not(.searching) .directory{display:block}
  .task-list:not(.searching) :is(.tasks small,.tasks b,.tasks ha-icon:last-child,.advanced small){display:none}
  .task-list:not(.searching) .tasks,.create[open]{display:grid;gap:2px}
  .task-list .row,.create .row{display:flex;min-width:0;align-items:center;color:${SOFT};padding:8px 11px;min-height:max(44px,${px(44)});
    font-size:${TYPE.words};font-weight:500;gap:11px;line-height:1.3;border-radius:12px;overflow-wrap:anywhere}
  .task-list:not(.searching) .tasks .row{border:0;min-height:max(44px,${px(44)})}
  .task-list .row ha-icon,.create .row ha-icon{--mdc-icon-size:${px(20)};color:${FAINT};flex:none}
  .task-list :is(.row,.advanced>summary):hover,.create .row:hover,.listed .row:hover,.hit:hover{color:${TEXT}}
  @media(hover:hover){
    :is(.task-list,.create) .row:not([aria-current]):hover{position:relative;isolation:isolate;color:${TEXT}}
    :is(.task-list,.create) .row:not([aria-current]):hover::before{content:'';position:absolute;inset:0;
      border-radius:inherit;background:${WELL};z-index:-1}
  }
  .task-list .row[aria-current]{color:${SKY};font-weight:600;position:relative;isolation:isolate}
  .task-list .row[aria-current]::before{content:'';position:absolute;inset:0;border-radius:12px;${TINT};z-index:-1}
  .task-list .row[aria-current] ha-icon,.task-list .row[data-task=request] ha-icon{color:${SKY}}
  .task-list h3{font-size:${TYPE.small};color:${FAINT};margin:20px 11px 8px;letter-spacing:.035em;line-height:1.35}
  .task-list:not(.searching) section:first-of-type h3{display:none}
  .overview-link{margin-bottom:4px}
  .task-list>small:empty{display:none}
  .directory .advanced{border-top:1px solid ${EDGE};margin:10px 0 0;padding-top:6px}
  .advanced>summary{padding:0 12px;border-radius:12px;color:${SOFT}}
  .task-list.searching{grid-column:1/-1;grid-row:2;background:${NAVY};border:0;padding:16px clamp(16px,4cqw,44px)}
  .task-list.searching .tasks .row{border-radius:0;padding-block:12px}
  .searching .tasks b{font-size:${TYPE.small};font-weight:500;color:${SOFT};font-variant-numeric:tabular-nums}
  .workspace:has(.searching) .dock{display:none}
  article:has(.searching) .content{display:contents}
  article:has(.searching) .scroll{display:none}
  article>.save{grid-row:3;grid-column:1/-1;margin:0;padding:8px 16px 0;max-height:32dvh}
  .searching>.room,.matches{margin:0 0 16px}
  .hit,.intro,.map-tools,.map-tools small{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap}
  .hit{border-bottom:1px solid ${EDGE};padding-block:5px}
  .hit .row{flex:1 1 160px}
  .hit .row span{flex:1}
  .hit small,.intro small{display:block;font-weight:400;margin-top:4px}
  .instant{padding:16px;border:1px solid ${EDGE};border-radius:16px;background:${PANEL}}
  .intro h2,:host([embedded]) .intro h2{font-size:${TYPE.page};letter-spacing:-.03em}
  .intro .pick>button,.map-tools .pick>button{min-height:max(44px,${px(44)})}
  .intro>div:first-child{min-width:0;overflow-wrap:anywhere}
  .intro small,.suggestion small{line-height:1.45}
  .map-tools{margin-top:8px}
  .atlas{margin:14px 0 2px;padding:10px 4px;background:radial-gradient(#78aeeb26 1px,transparent 1px) 0 0/16px 16px}
  .map-tools small{gap:6px;--mdc-icon-size:18px}
  .map-tools .btn{margin-left:auto}
  .intro .pick>button,.map-tools .pick>button,.simulation .pick>button{white-space:normal;overflow-wrap:anywhere;min-width:44px;flex:auto}
  .overview .listed{gap:0}
  .suggestion .row{display:flex;gap:12px;align-items:center;padding:12px 14px;line-height:1.3}
  .suggestion{margin:0 0 10px;
    background:${PANEL};border-radius:15px;border:1px solid ${EDGE}}
  .suggestion span{flex:1;min-width:0;overflow-wrap:anywhere}
  .suggestion small{display:block;margin-top:4px}
  .suggestion b,.suggestion ha-icon{color:${SKY}}
  .suggestion [data-task=replace] ha-icon{color:#ffc861}
  .suggestion:hover{border-color:${SKY}}
  .next{font-size:${TYPE.title};color:${TEXT};margin:24px 0 12px}
  .content :is(.repair,.away,.more){border:1px solid ${EDGE};padding:6px 14px;background:${PANEL};border-radius:15px;margin-bottom:10px}
  .content :is(.repair,.away,.more)>summary b{color:inherit;font-size:${TYPE.small};background:${WELL}}
  .content .request{margin-top:14px}
  .canvas .scroll{padding-inline:4px}
  .save{padding-block:10px 0;gap:8px;flex:none;background:${NAVY}}
  .save>.btns{gap:8px;justify-content:flex-end}
  .save>.btns>.btn,.scroll>.btns>.btn:only-child,.scroll>.btns:has([data-a=make])>.btn{max-width:100%;overflow-wrap:anywhere}
  .save>small{line-height:1.4}
  .scroll>.btns:has(>.btn:only-child,[data-a=make]){justify-content:flex-end}
  .scroll>.listed:first-child,.scroll>.room:first-child{margin-top:0}
  .scroll>.listed+.btns,.scroll>.simulation+.room,.scroll>.room+.btns{margin-top:18px}
  .scroll>.simulation+.simulation{margin-top:12px}
  .scroll .power{display:grid;gap:16px;min-width:0}
  .scroll .power:empty{display:none}
  .scroll .power fieldset{min-width:0;margin:0;padding:10px 14px 14px}
  .scroll .power legend{padding-inline:6px}
  .scroll .power label+label{border-top:1px solid ${EDGE}}
  .dock{display:none;margin:0}
  .create{width:min(620px,92vw);max-height:min(88dvh,calc(100dvh - 32px));padding:12px;box-sizing:border-box}
  .create[open]{grid-template-rows:minmax(0,1fr) auto}
  .adds{columns:2 250px;column-gap:12px;margin:-4px;padding:4px;overflow:auto;overscroll-behavior:contain}
  .adds>section{break-inside:avoid}
  .create h3{margin:0;padding:12px 11px 4px}
  .create .row{width:100%;text-align:left;min-height:max(48px,${px(48)})}
  .create .row ha-icon{color:${SKY}}
  .create>.btn{margin-top:6px}
  @container(min-width:540px){
    .save>.btns>.btn,.scroll>.btns>.btn:only-child,.scroll>.btns:has([data-a=make])>.btn{flex:0 1 auto;min-width:108px}
    .save:has(>small):not(:has(>.changes,>.refused,>.check:not(:empty),>.implied)){
      flex-flow:row wrap;align-items:center;justify-content:space-between}
    .save:has(>small):not(:has(>.changes,>.refused,>.check:not(:empty),>.implied))>.btns{max-width:100%;margin-left:auto}
    .save:has(>small)>small{padding-bottom:10px}
  }
  @container(min-width:740px){
    .workspace{grid-template-columns:clamp(208px,23cqw,244px) minmax(0,1fr)}
    .workspace .content{grid-column:2;container:editor / inline-size}
    .workspace:has(.searching){grid-template-columns:minmax(0,1fr)}
    .workspace:not(.editing)>header>h2{flex:0 1 170px}
    .workspace.editing>header>h2{flex:0 1 auto;max-width:50%}
  }
  @container editor (min-width:565px){
    /* A row of short names, each as wide as itself, and the open part below a line. */
    .topics{display:flex;flex-wrap:wrap;gap:4px;margin:0}
    .topics .topic{display:contents}
    .topics .topic>.row{width:auto;flex:none;max-width:100%;min-height:44px;border:0;padding:4px 14px 4px 11px;
      font-size:${TYPE.words};line-height:1.25;border-radius:22px;gap:8px}
    .topics .topic>.row[aria-expanded=true]::before{border-radius:22px}
    .topics .topic>.row:not([aria-expanded=true]) ha-icon{color:${SOFT}}
    .topics .topic>.row small,.topics .topic>.row ha-icon:last-child{display:none}
    .topics .topic .part{flex:1 0 100%;order:1;margin:8px 0 0;padding-top:18px;border-top:1px solid ${EDGE}}
    .power:has(.simulation){display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,260px),1fr));gap:14px;align-items:start}
  }
  @container(width < 740px){
    article.workspace{grid-template-rows:auto minmax(0,1fr) auto}
    .workspace:not(.editing,.workspace:has(.searching)) .body{display:flex;flex-direction:column;overflow:auto;grid-row:2}
    .workspace:not(.editing,.workspace:has(.searching)) .content{flex:none}
    .workspace:not(.editing,.workspace:has(.searching)) .scroll{overflow:visible;flex:none}
    .workspace:not(.editing) .task-list:not(.searching){flex:none;border-right:0;border-top:1px solid ${EDGE}}
    .task-list:not(.searching) section:first-of-type h3{display:block}
    .task-list:not(.searching) .tasks{grid-template-columns:repeat(auto-fit,minmax(min(152px,100%),1fr));gap:0 8px}
    .task-list:not(.searching) .tasks .row{min-height:max(50px,${px(50)})}
    .task-list .advanced>summary{padding-inline:8px}
    .workspace.editing .task-list,.canvas .dock,.workspace:not(.editing) .overview-link{display:none}
    .workspace:has(>.save) .dock{grid-row:4}
    .workspace:not(:has(.searching)) .dock{display:flex;padding:5px;background:${PANEL};border-top:1px solid ${EDGE};gap:3px}
    .dock .row{flex:1;min-width:0;display:flex;flex-direction:column;justify-content:center;align-items:center;min-height:48px;
      text-align:center;gap:4px;overflow-wrap:anywhere;font-size:${TYPE.small};color:${SOFT};border-radius:10px;padding:4px}
    .dock .row[aria-current]{position:relative;isolation:isolate;color:${SKY}}
    .dock .row[aria-current]::before{content:'';position:absolute;inset:0;border-radius:12px;${TINT};z-index:-1}
    .dock ha-icon{--mdc-icon-size:20px;color:${SKY}}
    article>header,:host([embedded]) article>header{gap:8px;padding:8px 10px}
    :host([embedded]) article>header{padding-inline:64px}
    :host([embedded]) header>:is(.back,.x){top:8px}
    :host([embedded]) header>.back{left:10px}
    :host([embedded]) header>.x{right:10px}
    article>header h2{flex-basis:68px}
    article>header h2 ha-icon,.plus b,article>header>span:not(:has(button)){display:none}
    header>.plus{width:max(44px,${px(44)});padding:0}
    .content{padding:0 12px}
    .scroll{padding-block:16px}
    .workspace .save .btns{gap:6px}
    .workspace .save .btns .btn{padding-inline:8px}
    .atlas{padding:2px 0;margin-inline:-6px}
  }
  @container(width < 600px){
    header>.lookup{flex-basis:100%;max-width:none}
    :host([embedded]) header>.lookup{margin-inline:-54px;flex-basis:calc(100% + 108px)}
    header>:is(.plus,.x){margin-left:auto}
    header>.plus~.x{margin-left:0}
    header>[data-a=search]+.plus{margin-left:0}
    header>span:has(button){order:4;flex-basis:100%}
    article>header>span:has([data-a=directory]:only-child){display:none}
    header>span:has(button) .row{min-width:44px;min-height:44px}
    header h2{font-size:${TYPE.words}}
    .intro .pick>button{font-size:${TYPE.small};padding-inline:8px}
    .overview .intro>.pick{flex:1 0 100%}
    .overview .intro>.pick>button{flex:1 1 0}
    .simulation .pick{width:100%}
    .task-list .row{padding:8px;gap:7px}
    .dock .row{font-size:${TYPE.small};padding-inline:2px}
  }
  @media(max-height:540px){
    .workspace:not(:has(.searching)) .dock{display:none}
    /* The form scrolls above the buttons that save, and never below them: the keyboard would go to what nobody sees. Everything else is as low as can be. */
    main:has(.scroll){padding-block:0}
    article>header,:host([embedded]) article>header{padding-block:4px;flex-wrap:nowrap}
    :host([embedded]) header>:is(.back,.x){top:4px}
    header h2{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:44px}
    .scroll{padding-block:10px}
    .save{padding-block:4px 0;max-height:45%}
    .save>nav{padding-bottom:4px}
    .save:has(>small):not(:has(>.changes,>.refused,>.check:not(:empty),>.implied)){flex-flow:row nowrap;align-items:center;gap:10px}
    .save:has(>small):not(:has(>.changes,>.refused,>.check:not(:empty),>.implied))>.btns{flex:none;margin-left:auto}
    .save>small{min-width:0;padding-bottom:4px}
    .save>.btns>.btn{flex:none;min-width:max-content;overflow-wrap:normal}
    .fd-unsaved span{display:none}
    .canvas .save{max-height:32%;padding-block:4px}
    .canvas .save>small{display:none}
    /* A large screen at 400% */
    @container(width < 400px){
      article>header>span:has(.row){display:none}
      article>header>h2{flex:1 0 auto;max-width:calc(100% - 148px);white-space:normal;line-height:1.15;display:flex;align-items:center}
      article>header>.lookup{flex:1 1 90px;min-width:90px}
    }
  }
`;
