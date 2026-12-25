import { html, nothing, svg } from './html.ts';

/**
 * A light bulb: filled with `colour` while it is on, an outline while it is off (null). `shine` is how strong the light round
 * it is, 0–1 (.shine, for a card that lets it pulse). `ink` is the colour of the outline, `box` the part that is drawn.
 */
export function bulbSvg(colour: string | null, { shine = 0.35, ink = '#fff', box = '0 0 64 64' } = {}) {
  const glass = 'M32 6 C20 6 12 15 12 26 c0 7 4 11 8 15 c2 2 3 4 3 7 h18 c0 -3 1 -5 3 -7 c4 -4 8 -8 8 -15 C52 15 44 6 32 6z';
  return html`<svg viewBox=${box} class="bulb">
    ${colour ? svg`<circle class="shine" cx="32" cy="27" r="27" fill=${colour} opacity=${shine.toFixed(2)}></circle>` : ''}
    <path d=${glass} fill=${colour ?? 'none'} style=${colour ? `filter:drop-shadow(0 0 6px ${colour})` : nothing}
      stroke=${ink} stroke-width="2.4" opacity=${colour ? 1 : 0.45}></path>
    <rect x="23" y="52" width="18" height="4" rx="2" fill=${ink} opacity=".5"></rect>
    <rect x="26" y="58" width="12" height="3" rx="1.5" fill=${ink} opacity=".5"></rect></svg>`;
}
