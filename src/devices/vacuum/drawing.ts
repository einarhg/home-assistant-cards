// The robot as the cards draw it, seen from above, and its battery ring. While it cleans, the floor passes under it: it drives a row,
// turns, moves over by one and comes back.

import { say } from '../../core/say.ts';
import { endless, LARGE, paced } from '../../ui/beat.ts';
import { levelColor } from '../../ui/colors.ts';
import { html, svg } from '../../ui/html.ts';

/** How long a row is, and how far it is to the next. That is a whole number of tiles, so nobody sees the floor start over. */
const [ROW, OVER, TILE] = [48, 32, 16];

/** The joints of the floor's tiles, as far as it passes. */
const JOINTS = [
  ...Array.from({ length: (64 + 2 * OVER) / TILE }, (_, i) => `M${(i + 0.5) * TILE} ${-ROW}V64`),
  ...Array.from({ length: (64 + ROW) / TILE }, (_, i) => `M0 ${(i + 0.5) * TILE - ROW}H${64 + 2 * OVER}`),
].join('');

/** The side brush sticks out in front, on the right. Its bristles bend away from where they turn. */
const BRUSH = [0, 120, 240].map((turn) => svg`<path d="M0 0Q5 -1 9.5 1.6" transform="rotate(${turn})"></path>`);

/** Seen from above, driving up: its bumper round the front, its light behind that, and the round tower it looks around with. */
const robotBody = (color: string) => svg`
  <circle cx="32.6" cy="33.4" r="20.4" opacity=".28"/>
  <g transform="translate(46 18.6)"><g class="br" fill="none" stroke="#a9b6c9" stroke-width="1.7" stroke-linecap="round">${BRUSH}</g></g>
  <circle cx="32" cy="32" r="20" fill="url(#robot-lid)" stroke="#7d8a9e" stroke-width="1.2"/>
  <path d="M13.9 32A18.1 18.1 0 0 1 50.1 32" fill="none" stroke="#475569" stroke-width="3" stroke-linecap="round"/>
  <rect x="27" y="19.8" width="10" height="3.8" rx="1.9" fill=${color}></rect>
  <circle cx="32" cy="35.3" r="7.6" fill="#8693a7"/><circle cx="32" cy="34.5" r="7" fill="#334155"/><circle cx="32" cy="34" r="5" fill="#e8edf4"/>`;

/** How long it takes for a row, for the way to the next one and for each turn, in seconds. */
const [ALONG, ASIDE, AROUND] = [2.4, 1.8, 2 / 3];
/** From one place to another, slower at both ends, as in a few straight pieces. */
const eased = (seconds: number, from: readonly number[], to: readonly number[], look: (...at: number[]) => string) => [0.25, 0.5, 0.75, 1].map((t) =>
  [seconds / 4, look(...from.map((v, i) => +(v + (to[i]! - v) * t * t * (3 - 2 * t)).toFixed(2)))] as const);
const turned = (degrees: number) => `transform:rotate(${degrees}deg)`, passed = (x: number, y: number) => `transform:translate(${x}px,${y}px)`;
const turn = (from: number, to: number) => eased(AROUND, [from], [to], turned);
const pass = (seconds: number, from: readonly number[], to: readonly number[]) => eased(seconds, from, to, passed);
const STEER = endless('steer', LARGE, turned(0), [ALONG, turned(0)], ...turn(0, 90), [ASIDE, turned(90)], ...turn(90, 180), [ALONG, turned(180)],
  ...turn(180, 90), [ASIDE, turned(90)], ...turn(90, 0));
const PASS = endless('pass', LARGE, passed(0, 0), ...pass(ALONG, [0, 0], [0, ROW]), [AROUND, passed(0, ROW)], ...pass(ASIDE, [0, ROW], [-OVER, ROW]),
  [AROUND, passed(-OVER, ROW)], ...pass(ALONG, [-OVER, ROW], [-OVER, 0]), [AROUND, passed(-OVER, 0)], ...pass(ASIDE, [-OVER, 0], [-2 * OVER, 0]),
  [AROUND, passed(-2 * OVER, 0)]);

/** What moves in it while it cleans. It faces where it drives, and the floor goes the other way. Goes with `spin` of ui/styles.ts. */
export const robotMotionCss = `
  .bot .b{transform-box:view-box;transform-origin:32px 32px}
  .bot.on .b{animation:${STEER.run}}
  .bot.on .ground{animation:${PASS.run}}
  .bot.on .br{animation:${paced('spin', 0.6, LARGE)} reverse}
  ${STEER.keyframes}${PASS.keyframes}
`;

/** The robot on a round piece of floor in the colour of what it does. */
export const robotSvg = (name: string, cleaning: boolean, color: string) => html`<svg class="bot${cleaning ? ' on' : ''}" viewBox="0 0 64 64"
      role="img" aria-label=${name}>
      <defs><radialGradient id="robot-lid" cx=".38" cy=".3" r=".8"><stop stop-color="#fff"/><stop offset="1" stop-color="#c3ccd9"/></radialGradient>
        <clipPath id="robot-floor"><circle cx="32" cy="32" r="31"/></clipPath></defs>
      <g clip-path="url(#robot-floor)"><path d="M0 0H64V64H0z" fill=${color} opacity=${cleaning ? '.3' : '.14'}></path>
        <path class="ground" d=${JOINTS} fill="none" stroke="currentColor" stroke-width="1.2" opacity=${cleaning ? '.28' : '.12'}></path></g>
      <g class="b">${robotBody(color)}</g>
    </svg>`;

/** Battery ring with the percentage inside, and a bolt while charging. */
export function batteryRing(pct: number | null, charging: boolean) {
  if (pct == null) return '';
  const r = 26;
  const circ = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(100, pct));
  const filled = `${((p / 100) * circ).toFixed(1)} ${circ.toFixed(1)}`;
  const below = charging ? svg`<path d="M33 38 l-4 7 h4 l-2 6 l6 -9 h-4 l2 -4z" fill="#fde047"/>`
    : svg`<text x="32" y="47" text-anchor="middle" font-size="7" fill="#fff" opacity=".7">%</text>`;
  return html`<svg class="bat" viewBox="0 0 64 64" aria-label=${say('Battery')}>
      <circle cx="32" cy="32" r=${r} fill="none" stroke="rgba(255,255,255,.16)" stroke-width="6"></circle>
      <circle cx="32" cy="32" r=${r} fill="none" stroke=${levelColor(p)} stroke-width="6" stroke-linecap="round"
        stroke-dasharray=${filled} transform="rotate(-90 32 32)"></circle>
      <text x="32" y=${charging ? 33 : 37} text-anchor="middle" font-size="15" font-weight="600" fill="#fff">${Math.round(p)}</text>
      ${below}
    </svg>`;
}
