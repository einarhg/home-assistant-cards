// What each piece of furniture is called where somebody picks one. A test looks whether every symbol has a name here.

import type { Word } from '../../../core/languages.ts';

export const SYMBOL_NAMES: Readonly<Record<string, Word>> = {
  bed: 'Double bed', 'single-bed': 'Single bed', nightstand: 'Bedside table', wardrobe: 'Wardrobe', sofa: 'Sofa', 'chaise-sofa': 'Sofa with a chaise longue',
  armchair: 'Armchair', chair: 'Chair', stool: 'Stool', table: 'Table', 'round-table': 'Round table', 'coffee-table': 'Coffee table', desk: 'Desk',
  'corner-desk': 'Corner desk', 'office-chair': 'Office chair', shelf: 'Shelf', cabinet: 'Sideboard', counter: 'Worktop', stove: 'Stove', sink: 'Sink',
  fridge: 'Fridge', 'washing-machine': 'Washing machine', toilet: 'Toilet', basin: 'Washbasin', shower: 'Shower', 'corner-shower': 'Round shower',
  bath: 'Bath', tv: 'TV', speaker: 'Speaker', stairs: 'Stairs', plant: 'Plant', 'christmas-tree': 'Christmas tree', rug: 'Rug', 'round-rug': 'Round rug',
  grill: 'Grill',
};
