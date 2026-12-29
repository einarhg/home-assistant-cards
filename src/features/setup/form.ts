// The forms for a part of the settings. The page around them checks what they make, says what changes, and saves it.

import type { Settings } from '../../home/settings.ts';
import type { Ask } from '../../home/store.ts';
import type { Html } from '../../ui/html.ts';
import { Fields } from './fields/fields.ts';
import type { SetupHass } from './inventory.ts';
import { merge, same } from './merge.ts';
import type { Conflict } from './merge.ts';

/** Whose change counts where two people changed the same. */
export type Keep = 'mine' | 'theirs';

/** What somebody types, picks or ticks in. */
export type FormField = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;

export interface SetupForm {
  readonly title: string;
  readonly sections?: { selected: string };
  readonly listKey?: string;
  readonly lighting?: boolean;
  readonly missingPath?: string;
  readonly changed: boolean;
  /** What has to be filled in before it can be saved. */
  readonly lacks?: string;
  /** It lists what changes itself. */
  review?(): Html | undefined;
  /** The room it is about, by the ID that it has once it is saved. */
  readonly savedId?: string;
  settings(): Settings;
  /**
   * Somebody else saved meanwhile: what was changed here goes on top of what there is now. Where both changed the same, `keep` decides.
   * Without it nothing happens, and it gives those places back.
   */
  startFrom(source: Settings, keep?: Keep): Conflict[];
  html(): Html;
  input(field: FormField): void;
  /** A button of its own, by its data-do. */
  act?(data: DOMStringMap): void;
  /** A selector for what gets the keyboard once the form is drawn, asked for after each button. */
  takeFocus?(): string;
  /** Something in it is dragged, or moved with the arrow keys. */
  readonly drags?: Drags;
  /** The page draws it again, once something that it waited for is there. */
  refresh?: (() => void) | undefined;
  /** For what isn't among the states of Home Assistant. It only reads. */
  ask?: Ask | undefined;
}

/** What a finger does on a form's drawing. Each says whether that was for the form. */
export interface Drags {
  down(ev: PointerEvent): boolean;
  move(ev: PointerEvent): boolean;
  /** `false` too when nothing was moved: then it was a tap, and its click counts. */
  up(ev: PointerEvent): boolean;
  key(ev: KeyboardEvent): boolean;
}

/** A form that changes a copy of the settings, with a field for whatever its part of them has. */
export abstract class DraftForm implements SetupForm {
  protected source: Settings;
  /** The settings as they are in this form. */
  draft: Settings;
  readonly hass: SetupHass;
  readonly fields: Fields;
  refresh?: (() => void) | undefined;
  ask?: Ask | undefined;
  abstract readonly title: string;

  constructor(source: Settings, hass: SetupHass) {
    this.source = source;
    this.draft = structuredClone(source);
    this.hass = hass;
    this.fields = new Fields({ hass, settings: () => this.draft, change: (settings) => { this.draft = settings; } });
  }

  get changed() { return !same(this.source, this.draft); }
  settings() { return this.draft; }

  startFrom(source: Settings, keep?: Keep): Conflict[] {
    const { settings, conflicts } = merge(this.source, this.draft, source, keep);
    if (conflicts.length && !keep) return conflicts;
    this.draft = structuredClone(settings) as Settings;
    this.source = source;
    this.fields.clear();
    this.restarted();
    return [];
  }

  /** What was open or picked by its number may be somewhere else now. */
  protected restarted() {}

  abstract html(): Html;
  input(field: FormField) { this.fields.input(field); }
  act(data: DOMStringMap) { this.fields.act(data); }
  takeFocus() { return this.fields.takeFocus(); }
}
