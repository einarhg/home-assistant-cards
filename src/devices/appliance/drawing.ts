// An appliance as the cards draw it, seen from the front: a washer or dryer has a round door with clothes behind it, a dishwasher a
// square one with dishes. Its light, its display and the ring round the door say what it is doing.

import { say } from '../../core/say.ts';
import { endless, LARGE, paced, SMALL } from '../../ui/beat.ts';
import { ALERT_RED, GREEN } from '../../ui/colors.ts';
import { attributes, html, svg } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import type { Appliance, ApplianceState } from './types.ts';
import { displayTime } from './words.ts';

type Type = Appliance['type'];
const isDishwasher = (type: Type) => type === 'dishwasher';

/** Clothes in a ring round the middle of the drum. */
const clothes = ['#ef6f8e', '#6fa8ef', '#f2c14e', '#8be0a4', '#c28bf2'].map((fill, i, { length }) => {
  const a = (i / length) * Math.PI * 2;
  const [x, y, turn] = [(50 + 13 * Math.cos(a)).toFixed(1), (72 + 13 * Math.sin(a)).toFixed(1), ((180 * a) / Math.PI + 40).toFixed(0)];
  return svg`<ellipse cx=${x} cy=${y} rx="8" ry="5" transform="rotate(${turn} ${x} ${y})" fill=${fill} opacity=".9"></ellipse>`;
});
const cups = ['#f2c14e', '#e2e8f0', '#8be0a4'].map((fill, i) =>
  svg`<path d="M${28 + 16 * i} 51h10v8a3 3 0 0 1-3 3h-4a3 3 0 0 1-3-3zm10 2h1.5a2 2 0 0 1 0 5H${38 + 16 * i}" fill=${fill} opacity=".9"></path>`);
const plates = ['#e2e8f0', '#6fa8ef', '#e2e8f0', '#ef6f8e', '#e2e8f0', '#6fa8ef'].map((fill, i) =>
  svg`<ellipse cx=${29 + 8.4 * i} cy="83" rx="2.6" ry="10" fill=${fill} opacity=".9"></ellipse>`);

/** What is behind the door. While it runs the clothes go round, and in a dishwasher the arm that sprays the water. */
const load = (type: Type, running: boolean) => (isDishwasher(type)
  ? svg`${cups}${plates}<path d="M25 65h50M25 94h50" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round"/>
    <path class="arm${running ? ' on' : ''}" d="M32 99h36" stroke="#7fd4ff" stroke-width="3" stroke-linecap="round"></path>`
  : svg`<g class="drum${running ? ' on' : ''}">${clothes}</g>`);

/** The door's shape, `out` further out than its glass. */
const door = (type: Type, out: number, look: Attributes) => (isDishwasher(type)
  ? svg`<rect x=${20 - out} y=${46 - out} width=${60 + 2 * out} height=${58 + 2 * out} rx=${5 + out} ${attributes(look)}></rect>`
  : svg`<circle cx="50" cy="72" r=${26 + out} ${attributes(look)}></circle>`);

const ARM = endless('arm', LARGE, 'transform:scaleX(1)', [0.9, 'transform:scaleX(.2)'], [0.9, 'transform:scaleX(1)']);
/** A bubble on its way up. */
const up = (y: number, opacity: number) => `transform:translateY(${-y}px);opacity:${opacity}`;
const RISE = endless('rise', SMALL, up(0, 0), [0.4, up(3.8, 0.8)], [1.6, up(19, 0)]);
/** What moves in it. Goes with `spin` of ui/styles.ts. */
export const applianceMotionCss = `
  .drum.on{animation:${paced('spin', 2.4, LARGE)};transform-origin:50px 72px;transform-box:view-box}
  .arm.on{animation:${ARM.run};transform-origin:50px 99px;transform-box:view-box}
  .wave.on{animation:${paced('wave', 1.6, SMALL)}}
  .bub{animation:${RISE.run}}
  ${ARM.keyframes}${RISE.keyframes}
  @keyframes wave{to{transform:translateX(-32px)}}
`;

/** Its display: the time left, or a short word. */
function displayOf(s: ApplianceState) {
  if (s.offline) return '–';
  if (s.running) return s.secondsLeft != null ? displayTime(s.secondsLeft) : say('RUN');
  if (s.error) return say('ERR');
  if (s.finished) return say('END');
  if (s.paused) return say('PAUSE');
  if (s.scheduled || s.attention) return say('WAIT');
  return s.off ? '--:--' : say('READY');
}

/** Glass on a dark page, or a white machine for a card on any page. */
const LOOKS = {
  glass: {
    body: 'rgba(255,255,255,.1)', edge: 'rgba(255,255,255,.4)', line: 'rgba(255,255,255,.3)', display: 'rgba(0,0,0,.4)', dial: 'rgba(255,255,255,.12)',
    needle: 'rgba(255,255,255,.7)', dark: 'rgba(255,255,255,.3)', track: 'rgba(255,255,255,.18)', frame: 'none', inside: 'rgba(8,16,40,.65)',
  },
  white: {
    body: 'url(#body)', edge: '#aeb8cb', line: '#aeb8cb', display: '#0a1220', dial: '#d3dae8',
    needle: '#4b5870', dark: '#9aa5ba', track: '#c0c9da', frame: '#cfd6e4', inside: 'url(#inside)',
  },
} as const;
const WHITE = svg`<defs>
  <linearGradient id="body" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfcfe"/><stop offset="1" stop-color="#cfd6e4"/></linearGradient>
  <radialGradient id="inside" cx=".35" cy=".3"><stop offset="0" stop-color="#2b4170"/><stop offset="1" stop-color="#0d1630"/></radialGradient>
  <linearGradient id="water" x2="0" y2="1"><stop stop-color="#7fd4ff" stop-opacity=".85"/>
    <stop offset="1" stop-color="#2b7fd6" stop-opacity=".9"/></linearGradient>
  <clipPath id="drum"><circle cx="50" cy="72" r="26"/></clipPath></defs>`;

/** Water in a white washer, with bubbles while it runs. */
function water({ running }: ApplianceState) {
  const bubbles = [0, 1, 2, 3, 4].map((i) => svg`
    <circle class="bub" cx=${36 + 7 * i} cy="91" r=${1 + (i % 3) / 2} fill="#dff4ff" opacity=".7" style="animation-delay:${RISE.late(0.35 * i)}"></circle>`);
  const wave = svg`<path class="wave${running ? ' on' : ''}" d="M16 0q4-3.4 8 0${'t8 0'.repeat(13)}V40H16z" fill="url(#water)"></path>`;
  return svg`<g clip-path="url(#drum)"><g transform="translate(0 ${running ? 78 : 80})">${wave}</g>${running ? bubbles : ''}</g>`;
}

/** `waiting`: the finished load is still inside. */
export function applianceSvg({ type, name }: Appliance, s: ApplianceState, { colour, waiting, look: style = 'glass' }: {
  colour: string; waiting: boolean; look?: keyof typeof LOOKS;
}) {
  const look = LOOKS[style];
  const white = style === 'white';
  const started = s.running || s.paused;
  const full = started || s.scheduled || s.attention || s.finished || waiting;
  const ring = started && s.progress > 0 ? door(type, 6, {
    pathLength: 100, fill: 'none', stroke: colour, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-dasharray': `${s.progress.toFixed(1)} 100`,
    transform: isDishwasher(type) ? undefined : 'rotate(-90 50 72)',
  }) : '';
  const tint = s.error ? ALERT_RED : s.finished ? GREEN : '';
  return html`<svg class="machine" viewBox="0 0 100 120" role="img" aria-label=${name}>${white ? WHITE : ''}
    <rect x="6" y="4" width="88" height="112" rx="13" fill=${look.body} stroke=${look.edge} stroke-width="2"></rect>
    <path d="M6 28h88" stroke=${look.line} stroke-width="1.5"></path>
    <circle cx="17" cy="16" r="3.5" fill=${s.off || s.offline ? look.dark : colour}></circle>
    <rect x="27" y="10" width="44" height="12" rx="3" fill=${look.display}></rect>
    <text x="49" y="19" text-anchor="middle" font-size="8" font-family="ui-monospace,Menlo,Consolas,monospace" font-weight="700"
      fill=${colour}>${displayOf(s)}</text>
    <circle cx="82" cy="16" r="6" fill=${look.dial} stroke=${look.line}></circle>
    <path d="M82 16v-4.5" stroke=${look.needle} stroke-width="1.5" stroke-linecap="round" transform="rotate(${s.running ? 60 : s.off ? -50 : 20} 82 16)"></path>
    ${door(type, 6, { fill: look.frame, stroke: look.track, 'stroke-width': 4 })}${ring}
    ${door(type, 0, { fill: look.inside })}
    ${full ? load(type, s.running) : ''}${white && type === 'washer' && started ? water(s) : ''}
    ${tint ? door(type, 0, { fill: tint, opacity: '.22' }) : ''}
    ${s.finished ? svg`<path d="M39 72l8 8 15-16" fill="none" stroke="#86efac" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>` : ''}
    <ellipse cx="40" cy="58" rx="10" ry="5" transform="rotate(-35 40 58)" fill="#fff" opacity=".14"/></svg>`;
}

/** A simplified one that runs, for a small badge. Only what is inside moves. */
export const runningBadge = (type: Type) => html`<svg class="machine" viewBox="0 0 100 120" aria-hidden="true">
  <rect x="7" y="5" width="86" height="110" rx="14" fill="none" stroke="currentColor" stroke-width="7"/>
  <path d="M23 22h12m23 0h17" stroke="currentColor" stroke-width="7" stroke-linecap="round"/>
  ${door(type, isDishwasher(type) ? 2 : 6, { fill: '#0c2037', stroke: 'currentColor', 'stroke-width': 6 })}
  ${load(type, true)}
</svg>`;
