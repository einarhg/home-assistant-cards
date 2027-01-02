// How a setting is called on the screen. The rules (home/settings.ts) say what a setting may be, and these tables what people read
// beside its field. TypeScript refuses a table that leaves a setting out, so whatever a home can set, somebody can set by hand.

import type { Word } from '../../../core/languages.ts';

export interface Label {
  name: Word;
  /** What it does, below its field. */
  hint?: Word;
  /** What it is while nothing is chosen. */
  empty?: Word;
  /** Shown in an empty numeric input without writing it to the draft. */
  defaultNumber?: number;
  /** Few homes need it, so it is under More. */
  rare?: true;
  /**
   * It has no field among the others: it is dragged on the plan, belongs to a form of its own, or nobody has to choose it. A test looks
   * whether that is so (test/unit/fields.test.mts).
   */
  elsewhere?: 'plan' | 'form' | 'itself';
  /** The settings have plan units, and people have metres. */
  metres?: true;
  /** What is behind a number. */
  unit?: 'm' | 'W' | 's' | '%' | '°';
  /** What each choice is called. One without a name here has the one it has in the settings. */
  choices?: Readonly<Record<string, Word>>;
  /** Without a choice all of them count: a tick for each. */
  all?: true;
  /** The order counts too. */
  order?: true;
  /** What makes another one of a list, or a part that isn't there yet. */
  add?: Word;
  /** Sensors that measure this come first. */
  classes?: readonly string[];
  /** Whether it says something, going by what is beside it. */
  when?: (beside: Readonly<Record<string, unknown>>) => boolean;
  /** What is inside it. */
  inside?: Labels;
  /** The same where it depends on the kind. */
  kinds?: Readonly<Record<string, Labels>>;
}
export type Labels = Readonly<Record<string, Label>>;
/** A label for each field of a part of the settings, in the order in which they are on the screen. */
export type LabelsOf<T> = { readonly [K in keyof Required<T>]: Label };
