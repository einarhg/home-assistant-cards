// The picture behind the banner: the sky at this hour with the sun or moon, the weather, hills, and the house.

import { clamp } from '../../core/num.ts';
import { html, nothing, svg } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';

/** The part of the day, from the sun's height in degrees. */
export const skyPhase = (height: number) => (height >= 15 ? 'day' : height >= 2 ? 'golden' : height >= -6 ? 'dusk' : 'night');
type Phase = ReturnType<typeof skyPhase>;

/** For each phase of the day: the sky from top to bottom, the far and near hills, the clouds and how dense they are. */
const SKY: Record<Phase, { top: string; bottom: string; far: string; near: string; cloud: string; density: number }> = {
  day: { top: '#2f80ed', bottom: '#8fd3ff', far: '#6d8fb8', near: '#456a93', cloud: '#ffffff', density: 0.92 },
  golden: { top: '#4b5fbf', bottom: '#ffb77a', far: '#7a6a9a', near: '#4a4478', cloud: '#ffe3c4', density: 0.85 },
  dusk: { top: '#1d2b5a', bottom: '#c2677e', far: '#3a3f78', near: '#242a5a', cloud: '#b9a3c9', density: 0.45 },
  night: { top: '#040a1c', bottom: '#1a2a55', far: '#142244', near: '#0a1530', cloud: '#8ea2c8', density: 0.3 },
};

/** How much there is of each in the weathers that have it. */
const CLOUDS: Record<string, number | undefined> = {
  partlycloudy: 2, cloudy: 4, fog: 3, rainy: 5, pouring: 6, snowy: 5, 'snowy-rainy': 5, hail: 5, lightning: 6, 'lightning-rainy': 6,
  windy: 2, 'windy-variant': 3, exceptional: 3,
};
const RAIN: Record<string, number | undefined> = { pouring: 60, 'lightning-rainy': 60, rainy: 34, 'snowy-rainy': 34, lightning: 34, hail: 34 };
const SNOW: Record<string, number | undefined> = { snowy: 46, 'snowy-rainy': 18 };

/** A fixed "random" number from 0 to 1 for each n, so the stars and clouds stay put between redraws. */
const rand = (n: number) => {
  let e = (n + 1831565813) | 0;
  e = Math.imul(e ^ (e >>> 15), 1 | e);
  e ^= e + Math.imul(e ^ (e >>> 7), 61 | e);
  return ((e ^ (e >>> 14)) >>> 0) / 4294967296;
};
/** `count` drawings side by side. */
const many = (count: number, draw: (i: number) => Html) => Array.from({ length: count }, (_, i) => draw(i));
/** An animation that is `delay` seconds on its way already. */
const moving = (name: string, seconds: string | number, how: string, delay: string | number) =>
  `animation:${name} ${seconds}s ${how} infinite;animation-delay:-${delay}s`;
const stop = (at: number | string, colour: string, opacity?: number | string) =>
  svg`<stop offset=${at} stop-color=${colour} stop-opacity=${opacity ?? nothing}></stop>`;

/** Twinkling stars at night (46) and dusk (16). */
const stars = (phase: Phase) => many(phase === 'night' ? 46 : phase === 'dusk' ? 16 : 0, (i) => {
  const [x, y, r] = [(800 * rand(3 * i + 1)).toFixed(0), (130 * rand(3 * i + 2)).toFixed(0), (0.6 + 1.3 * rand(3 * i + 3)).toFixed(1)];
  const twinkle = moving('twinkle', (2 + 3 * rand(i + 9)).toFixed(1), 'ease-in-out', (4 * rand(i + 17)).toFixed(1));
  return svg`<circle cx=${x} cy=${y} r=${r} fill="#fff" style=${twinkle}></circle>`;
});

/** The sun where it is in the sky (by azimuth and elevation), or the moon once the sun is down. */
function sunOrMoon(elevation: number, azimuth: number, phase: Phase) {
  if (elevation > -2) {
    const x = 140 + 520 * clamp((azimuth - 90) / 180, 0, 1);
    const y = 190 - 2.4 * clamp(elevation, 0, 60);
    return svg`<circle cx=${x} cy=${y} r="64" fill="url(#sunGlow)"></circle>
          <circle cx=${x} cy=${y} r="22" fill=${phase === 'day' ? '#fff6c8' : '#ffd08a'}></circle>`;
  }
  return svg`<circle cx="650" cy="62" r="52" fill="#cfe0ff" opacity=".12" filter="url(#blur)"/>
          <g mask="url(#moonMask)"><circle cx="650" cy="62" r="22" fill="#f4f1de"/></g>`;
}

/**
 * Each cloud drifts from past the left edge to past the right one, and begins somewhere on its way, so the sky has its clouds at once.
 * Steps of 0.618 keep them apart however many there are, and leave the first ones where they are when the weather brings more.
 */
const clouds = (weather: string, phase: Phase) => many(CLOUDS[weather] ?? 0, (i) => {
  const seconds = 70 + 70 * rand(i + 70);
  const drift = `${moving('drift', seconds, 'linear', seconds * ((0.6 + 0.618 * i) % 1))};transform-box:view-box`;
  const place = `translate(0 ${40 + 70 * rand(i + 50)}) scale(${0.8 + 0.9 * rand(i + 60)})`;
  return svg`<g style=${drift}><g transform=${place} opacity=${SKY[phase].density} fill=${SKY[phase].cloud}>
    <ellipse cx="0" cy="0" rx="46" ry="16"/><ellipse cx="-22" cy="-10" rx="24" ry="17"/>
    <ellipse cx="10" cy="-16" rx="28" ry="20"/><ellipse cx="34" cy="-6" rx="20" ry="13"/></g></g>`;
});

/** The house; its windows glow while any light is on. */
const house = (lit: boolean) => svg`
        ${lit ? svg`<circle cx="87" cy="214" r="34" fill="#ffc15e" opacity=".28" filter="url(#blur)"/>` : ''}
        <rect x="60" y="198" width="54" height="34" fill="#141a2b"/>
        <polygon points="54,198 87,174 120,198" fill="#0a0f1c"/>
        <rect x="70" y="208" width="12" height="12" fill=${lit ? '#ffd27a' : '#2a3350'}></rect>
        <rect x="92" y="208" width="12" height="12" fill=${lit ? '#ffd27a' : '#2a3350'}></rect>
        <polygon points="150,232 160,196 170,232" fill="#0a1a1c"/><polygon points="168,232 180,186 192,232" fill="#0a1a1c"/>`;

/** A grey layer over everything when there are many clouds. */
function overcast(weather: string, phase: Phase) {
  if ((CLOUDS[weather] ?? 0) < 4) return '';
  const [colour, opacity] = phase === 'day' || phase === 'golden' ? ['#6b7685', 0.35] : ['#000', 0.2];
  return svg`<rect width="800" height="260" fill=${colour} opacity=${opacity}></rect>`;
}

const fog = (weather: string) => many(weather === 'fog' ? 4 : 0, (i) => {
  const drift = moving('drift', 60 + 25 * i, 'linear', 11 * i).replace('infinite', 'infinite alternate');
  return svg`<rect x="-100" y=${110 + 28 * i} width="1000" height="26" fill="url(#fogG)" opacity=${0.5 - 0.07 * i} style=${drift}></rect>`;
});

const rain = (weather: string) => many(RAIN[weather] ?? 0, (i) => {
  const x = Math.round(820 * rand(i + 100));
  const fall = moving('fall', (0.55 + 0.6 * rand(i + 110)).toFixed(2), 'linear', (1.2 * rand(i + 120)).toFixed(2));
  return svg`<line x1=${x} y1="-20" x2=${x - 6} y2="-4" stroke="#bfe0ff" stroke-width="1.3" opacity=".65" style=${fall}></line>`;
});

const snow = (weather: string) => many(SNOW[weather] ?? 0, (i) => {
  const fall = moving('fall', (3.5 + 4 * rand(i + 220)).toFixed(1), 'linear', (6 * rand(i + 230)).toFixed(1));
  const [x, r] = [(800 * rand(i + 200)).toFixed(0), (1.3 + 2 * rand(i + 210)).toFixed(1)];
  return svg`<circle cx=${x} cy="-10" r=${r} fill="#fff" opacity=".9" style=${fall}></circle>`;
});

/** `lit`: a light is on in the house. */
export function skyPicture(sun: { elevation: number; azimuth: number }, phase: Phase, weather: string, lit: boolean) {
  const { top, bottom, far, near } = SKY[phase];
  return html`<svg class="bg" viewBox="0 0 800 260" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">${stop(0, top)}${stop(1, bottom)}</linearGradient>
      <radialGradient id="sunGlow">${stop(0, '#fff2b0', '.9')}${stop(1, '#ffb347', 0)}</radialGradient>
      <linearGradient id="fogG" x1="0" x2="1">${stop(0, '#fff', 0)}${stop('.5', '#fff', '.7')}${stop(1, '#fff', 0)}</linearGradient>
      <filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="9"/></filter>
      <mask id="moonMask"><rect width="800" height="260" fill="#fff"/><circle cx="661" cy="55" r="20" fill="#000"/></mask>
    </defs>
    <rect width="800" height="260" fill="url(#sky)"/>
    ${stars(phase)}${sunOrMoon(sun.elevation, sun.azimuth, phase)}${clouds(weather, phase)}
    <polygon points="0,205 90,150 170,185 260,118 360,190 450,138 540,195 650,128 740,180 800,150 800,260 0,260" fill=${far}></polygon>
    <polygon points="0,228 120,192 220,216 330,176 440,222 560,186 680,224 800,196 800,260 0,260" fill=${near}></polygon>
    <rect x="0" y="230" width="800" height="30" fill="#0a101e" opacity=".55"/>
    ${house(lit)}${overcast(weather, phase)}${fog(weather)}${rain(weather)}${snow(weather)}
  </svg>`;
}
