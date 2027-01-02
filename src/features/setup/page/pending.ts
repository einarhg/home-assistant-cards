// One editor's original settings and the changes carried between forms. Only a resolved merge
// replaces the base while edits are pending. The page owns validation and persistence.
import type { Settings } from '../../../home/settings.ts';
import { same } from '../merge.ts';

export class PendingEdits {
  private base: unknown;
  private draft: Settings | undefined;
  private room: string | undefined;

  get from() { return this.base; }
  get pending() { return this.draft; }
  get savedRoom() { return this.room; }

  begin(current: unknown) {
    if (!this.draft) this.base = current;
  }

  firstVersion(settings: Settings) {
    this.draft = settings;
  }

  stage(settings: Settings, room?: string) {
    this.room = room ?? this.room;
    this.draft = same(settings, this.base) ? undefined : settings;
  }

  rebase(current: unknown, merged: Settings) {
    this.base = current;
    this.stage(merged);
  }

  discard() {
    this.draft = undefined;
    this.room = undefined;
  }
}
