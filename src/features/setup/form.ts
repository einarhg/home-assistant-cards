// The forms for a part of the settings. The page around them checks what they make, says what changes, and saves it.

import type { Settings } from '../../home/settings.ts';
import type { Html } from '../../ui/html.ts';
import type { SetupHass } from './inventory.ts';
import { merge, same } from './merge.ts';
import type { Conflict } from './merge.ts';

/** Whose change counts where two people changed the same. */
export type Keep = 'mine' | 'theirs';

export interface SetupForm {
  readonly title: string;
  readonly changed: boolean;
  /** What has to be filled in before it can be saved. */
  readonly lacks?: string;
  /** It lists what changes itself. */
  readonly reviews?: boolean;
  /** The room it is about, by the ID that it has once it is saved. */
  readonly savedId?: string;
  settings(): Settings;
  /**
   * Somebody else saved meanwhile: what was changed here goes on top of what there is now. Where both changed the same, `keep` decides.
   * Without it nothing happens, and it gives those places back.
   */
  startFrom(source: Settings, keep?: Keep): Conflict[];
  html(): Html;
  input(field: HTMLInputElement | HTMLSelectElement): void;
  /** A button of its own, by its data-do. */
  act?(data: DOMStringMap): void;
}

/** A form that changes a copy of the settings. */
export abstract class DraftForm implements SetupForm {
  protected source: Settings;
  protected draft: Settings;
  protected readonly hass: SetupHass;
  abstract readonly title: string;

  constructor(source: Settings, hass: SetupHass) {
    this.source = source;
    this.draft = structuredClone(source);
    this.hass = hass;
  }

  get changed() { return !same(this.source, this.draft); }
  settings() { return this.draft; }

  startFrom(source: Settings, keep?: Keep): Conflict[] {
    const { settings, conflicts } = merge(this.source, this.draft, source, keep);
    if (conflicts.length && !keep) return conflicts;
    this.draft = structuredClone(settings) as Settings;
    this.source = source;
    this.restarted();
    return [];
  }

  /** What was open or picked by its number may be somewhere else now. */
  protected restarted() {}

  abstract html(): Html;
  abstract input(field: HTMLInputElement | HTMLSelectElement): void;
}
