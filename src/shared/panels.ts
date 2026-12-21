import { profile } from './profile.ts';
import { isDashboardPath } from './text.ts';
import { SKY, SKY_INK } from './styles.ts';

export const PANELS = [
  ['overview', 'Overview', 'view-dashboard-outline'],
  ['lights', 'Lights', 'lightbulb-outline'],
  ['climate', 'Climate', 'thermometer'],
  ['media', 'Media', 'play-circle-outline'],
  ['wall', 'Wall', 'tablet-dashboard'],
] as const;

export function panelLinks(active: typeof PANELS[number][0]) {
  const paths = profile.home.panelPaths;
  if (!paths) return '';
  const items = [['map', 'Home Map', 'floor-plan'], ...PANELS] as const;
  const links = items.flatMap(([key, label, icon]) => {
    const path = paths[key];
    if (!isDashboardPath(path)) return [];
    return [`<a data-panel-link="${key}" href="${path}" aria-label="${label}" title="${label}"${key === active ? ' aria-current="page"' : ''}><ha-icon icon="mdi:${icon}"></ha-icon><span>${label}</span></a>`];
  });
  return links.length ? `<div class="panel-links" role="navigation" aria-label="Panels">${links.join('')}</div>` : '';
}

export const panelStyles = `
  .panel-links{position:relative;display:flex;align-self:center;justify-self:center;width:min(100%,720px);padding:4px;gap:2px;border:1px solid #d8edff20;
    background:#07132ad9;border-radius:19px;container-type:inline-size;box-shadow:0 6px 22px #03091825}
  .panel-links a{display:flex;align-items:center;justify-content:center;flex:1 1 auto;gap:6px;min-height:44px;min-width:0;font-size:14px;
    font-weight:550;border-radius:14px;text-decoration:none;color:#d3e4ff;white-space:nowrap}
  .panel-links ha-icon{--mdc-icon-size:20px}
  .panel-links a:hover{background:#ffffff18}
  .panel-links a[aria-current]{background:${SKY};color:${SKY_INK}}
  .panel-links a:focus-visible{outline:2px solid ${SKY};outline-offset:2px}
  @container(max-width:605px){.panel-links a{flex-direction:column;font-size:11px;gap:2px}}
  @container(max-width:350px){.panel-links a span{display:none}}
  .wrap{container-type:inline-size}
  .wrap .card,.root .card{border-radius:22px;border:1px solid #d2e8ff24;background:linear-gradient(140deg,#c2dcff10,transparent 75%),#0b1830a8;box-shadow:0 10px 28px #030a1c24}
  .wrap .head .h1,.root .clk{letter-spacing:-.045em;font-weight:450}
  .wrap .head .h2,.root .dt{font-size:clamp(13px,1.4vw,18px);color:#ccddf5}
  .wrap .head .chip,.root .chip{min-height:44px;font-size:clamp(13px,1.25vw,17px)}
  .wrap button:focus-visible,.root button:focus-visible{outline:2px solid ${SKY};outline-offset:2px}
  @media(prefers-reduced-motion:reduce){.panel-links *{transition:none}}
`;
