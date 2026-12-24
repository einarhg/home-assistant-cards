// The words for what a robot vacuum does. Every module picks from these, so all robots read the same on every screen.

import type { Word } from '../../core/languages.ts';

export const WORDS = {
  cleaning: 'Cleaning',
  vacuuming: 'Vacuuming',
  mopping: 'Mopping',
  both: 'Vacuuming + mopping',
  thenMopping: 'Vacuuming, then mopping',
  mapping: 'Making a map',
  recharging: 'Recharging mid-clean',
  toRecharge: 'Going to recharge',
  home: 'Going home',
  dockBusy: 'Dock busy',
  washPaused: 'Mop wash paused',
} as const satisfies Record<string, Word>;
