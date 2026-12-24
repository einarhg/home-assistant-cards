// The robot as the cards draw it: seen from above, roaming with its brush turning while it cleans, and its battery ring.

import { say } from '../../core/say.ts';
import { levelColor } from '../../ui/colors.ts';

// The brush: three spokes.
const BRUSH = [0, 1, 2]
  .map((i) => [32 + 13 * Math.cos(i * 2.094), 32 + 13 * Math.sin(i * 2.094)].map((v) => v.toFixed(1)))
  .map(([x, y]) => `<line x1="32" y1="32" x2="${x}" y2="${y}" stroke="#cbd5e1" stroke-width="2" stroke-linecap="round"/>`)
  .join('');

/**
 * The robot (a 64×64 SVG viewBox), with its light in `color`.
 * Inside an SVG with class "bot on" it roams and its brush spins (robotMotionCss).
 */
export const robotBody = (color: string) => [
  '<g class="b"><circle cx="32" cy="32" r="22" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>',
  `<circle cx="32" cy="32" r="15" fill="#1e293b"/><g class="br">${BRUSH}</g><circle cx="32" cy="32" r="4" fill="${color}"/>`,
  '<rect x="27" y="12" width="10" height="4" rx="2" fill="#64748b"/></g>',
].join('');

/** The roaming movement (a small loop). */
export const roamKeyframes = `@keyframes roam{0%,100%{transform:translate(0,0)}25%{transform:translate(4px,-2px)}
  50%{transform:translate(0,-4px)}75%{transform:translate(-4px,-2px)}}`;

/** Movement of the robot drawing while cleaning (needs roamKeyframes and @keyframes spin). */
export const robotMotionCss = `
  .bot .b{transform-box:view-box;transform-origin:32px 32px}
  .bot.on .b{animation:roam 4s ease-in-out infinite}
  .bot.on .br{animation:spin .6s linear infinite;transform-box:view-box;transform-origin:32px 32px}
`;

/** The whole robot, with a glow in its colour. */
export function robotSvg(cleaning: boolean, color: string) {
  return `<svg class="bot ${cleaning ? 'on' : ''}" viewBox="0 0 64 64" data-a="info" aria-label="${say('Robot')}">
      <circle class="gl" cx="32" cy="34" r="30" fill="${color}" opacity="${cleaning ? '.3' : '.14'}"/>
      ${robotBody(color)}
    </svg>`;
}

/** Battery ring with the percentage inside, and a bolt while charging. */
export function batteryRing(pct: number | null, charging: boolean) {
  if (pct == null) return '';
  const r = 26;
  const circ = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  const filled = `${((p / 100) * circ).toFixed(1)} ${circ.toFixed(1)}`;
  const below = charging ? '<path d="M33 38 l-4 7 h4 l-2 6 l6 -9 h-4 l2 -4z" fill="#fde047"/>'
    : '<text x="32" y="47" text-anchor="middle" font-size="7" fill="#fff" opacity=".7">%</text>';
  return `<svg class="bat" viewBox="0 0 64 64" aria-label="${say('Battery')}">
      <circle cx="32" cy="32" r="${r}" fill="none" stroke="rgba(255,255,255,.16)" stroke-width="6"/>
      <circle cx="32" cy="32" r="${r}" fill="none" stroke="${levelColor(p)}" stroke-width="6" stroke-linecap="round"
        stroke-dasharray="${filled}" transform="rotate(-90 32 32)"/>
      <text x="32" y="${charging ? 33 : 37}" text-anchor="middle" font-size="15" font-weight="600" fill="#fff">${Math.round(p)}</text>
      ${below}
    </svg>`;
}
