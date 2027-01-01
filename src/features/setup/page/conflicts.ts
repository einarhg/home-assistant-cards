// A choice applies only to the conflict list the editor just showed. Forms own their
// field-level merge. Staged drafts, translations and JSON use the document merge.
import type { Settings } from '../../../home/settings.ts';
import type { Keep, SetupForm } from '../form.ts';
import { merge, same } from '../merge.ts';
import type { Conflict } from '../merge.ts';

type Edit =
  | { kind: 'form'; form: Pick<SetupForm, 'startFrom'> }
  | { kind: 'document'; base: unknown; mine: unknown };

type Resolution =
  | { kind: 'invalid' }
  | { kind: 'review' }
  | { kind: 'form' }
  | { kind: 'merged'; settings: unknown };

export class ConflictReview {
  private reviewed: unknown;
  private places: readonly Conflict[] = [];

  get conflicts() { return this.places; }

  outdated() {
    this.places = [];
    this.reviewed = undefined;
  }

  private ask(conflicts: readonly Conflict[], theirs: unknown): Resolution {
    this.places = conflicts;
    this.reviewed = theirs;
    return { kind: 'review' };
  }

  resolve(edit: Edit, theirs: unknown, keep?: Keep): Resolution {
    const side = this.places.length && same(this.reviewed, theirs) ? keep : undefined;
    this.outdated();
    if (edit.kind === 'form') {
      const source = (theirs ?? { version: 2, rooms: {} }) as Settings;
      const conflicts = edit.form.startFrom(source, side);
      return conflicts.length ? this.ask(conflicts, theirs) : { kind: 'form' };
    }
    if (edit.mine === undefined) return { kind: 'invalid' };
    const { settings, conflicts } = merge(edit.base, edit.mine, theirs, side);
    if (conflicts.length && !side) return this.ask(conflicts, theirs);
    return { kind: 'merged', settings };
  }
}
