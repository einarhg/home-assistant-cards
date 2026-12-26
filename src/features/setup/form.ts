// The forms for a part of the settings. The page around them checks what they make, says what changes, and saves it.

import type { Settings } from '../../home/settings.ts';
import type { Html } from '../../ui/html.ts';
import type { SetupHass } from './inventory.ts';
import { merge, same } from './merge.ts';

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
  /** Somebody else saved meanwhile: what was changed here goes on top of what there is now. */
  startFrom(source: Settings): void;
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

  startFrom(source: Settings) {
    this.draft = structuredClone(merge(this.source, this.draft, source).settings) as Settings;
    this.source = source;
  }

  abstract html(): Html;
  abstract input(field: HTMLInputElement | HTMLSelectElement): void;
}
