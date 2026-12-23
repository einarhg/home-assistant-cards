// Furniture symbols, seen from above, drawn round their middle in a box of 100 × 100 and stretched to size.

import type { Floor } from '../../home/home.ts';

const f = (body: string) => body.replace(/<(rect|circle|path|ellipse) /g, '<$1 class="f" vector-effect="non-scaling-stroke" ');
/** Each symbol: how wide and deep it usually is in metres, and its drawing. Its back is at the top. */
export const SYMBOLS: Readonly<Record<string, { size: readonly [number, number]; svg: string }>> = {
  bed: {
    size: [1.6, 2], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="5"/>
      <rect x="-44" y="-44" width="40" height="20" rx="5"/>
      <rect x="4" y="-44" width="40" height="20" rx="5"/><path d="M-50 -14H50"/>`),
  },
  'single-bed': {
    size: [0.9, 2], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="8"/>
      <rect x="-38" y="-44" width="76" height="20" rx="8"/><path d="M-50 -14H50"/>`),
  },
  sofa: {
    size: [2.2, 0.9], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="8"/>
      <path d="M-50 -22H50M-38 -22V50M38 -22V50M0 -22V50"/>`),
  },
  armchair: {
    size: [0.9, 0.9], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="14"/><path d="M-30 50V-22H30V50"/>'),
  },
  table: { size: [1.6, 0.9], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="6"/>') },
  'round-table': { size: [1.1, 1.1], svg: f('<circle cx="0" cy="0" r="50"/>') },
  chair: {
    size: [0.45, 0.45], svg: f('<rect x="-50" y="-36" width="100" height="86" rx="14"/><path d="M-50 -50H50"/>'),
  },
  desk: {
    size: [1.4, 0.7], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="4"/>
      <rect x="-20" y="-40" width="40" height="22" rx="3"/>`),
  },
  wardrobe: {
    size: [1.8, 0.6], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="2"/><path d="M0 -50V50M-50 50L50 -50"/>'),
  },
  shelf: { size: [1, 0.3], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="2"/>') },
  counter: { size: [2.4, 0.6], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="2"/>') },
  stove: {
    size: [0.6, 0.6], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="4"/><circle cx="-22" cy="-22" r="15"/>
      <circle cx="22" cy="-22" r="15"/><circle cx="-22" cy="22" r="15"/><circle cx="22" cy="22" r="15"/>`),
  },
  sink: {
    size: [0.6, 0.5], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="8"/>
      <rect x="-34" y="-28" width="68" height="64" rx="12"/><circle cx="0" cy="4" r="5"/>`),
  },
  fridge: {
    size: [0.6, 0.65], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="4"/><path d="M-50 34H50"/>'),
  },
  toilet: {
    size: [0.4, 0.65], svg: f('<rect x="-50" y="-50" width="100" height="28" rx="6"/><ellipse cx="0" cy="14" rx="42" ry="36"/>'),
  },
  shower: {
    size: [0.9, 0.9], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="3"/><path d="M-50 -50L50 50M50 -50L-50 50"/>
      <circle cx="0" cy="0" r="6"/>`),
  },
  bath: {
    size: [1.7, 0.75], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="6"/>
      <rect x="-44" y="-38" width="88" height="76" rx="30"/>`),
  },
  'washing-machine': {
    size: [0.6, 0.6], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="6"/><circle cx="0" cy="6" r="30"/>'),
  },
  tv: { size: [1.3, 0.1], svg: f('<rect x="-50" y="-50" width="100" height="100" rx="2"/>') },
  stairs: {
    size: [1, 2.8], svg: f(`<rect x="-50" y="-50" width="100" height="100"/>
      <path d="M-50 -30H50M-50 -10H50M-50 10H50M-50 30H50M0 44V-44M-12 -30L0 -44L12 -30"/>`),
  },
  plant: { size: [0.5, 0.5], svg: f('<circle cx="0" cy="0" r="46"/><path d="M0 0L30 -30M0 0L-32 -26M0 0L6 40"/>') },
  rug: {
    size: [2, 1.4], svg: f(`<rect x="-50" y="-50" width="100" height="100" rx="3"/>
      <rect x="-44" y="-42" width="88" height="84" rx="2"/>`),
  },
};

export const furnitureSvg = (items: Floor['furniture'], unitsPerMetre = 85) => items.map(({ symbol, at, size, turn = 0 }) => {
  const drawing = SYMBOLS[symbol];
  if (!drawing) return '';
  const [w, h] = size ?? [drawing.size[0] * unitsPerMetre, drawing.size[1] * unitsPerMetre];
  return `<g transform="translate(${at[0]} ${at[1]}) rotate(${turn}) scale(${(w / 100).toFixed(3)} ${(h / 100).toFixed(3)})">${drawing.svg}</g>`;
}).join('');
