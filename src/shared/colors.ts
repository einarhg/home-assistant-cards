// Named colours used for states across the cards.

export const GREEN = '#4ade80';
export const AMBER = '#fbbf24';
export const RED = '#f87171';
export const BLUE = '#38bdf8';
export const VIOLET = '#a78bfa';
export const ALERT_RED = '#ff5a5a';

/** Colour for a 0–100 level (battery, filter life): green above 50, amber above 20, else red. */
export const levelColor = (pct: number) => (pct > 50 ? GREEN : pct > 20 ? AMBER : RED);
