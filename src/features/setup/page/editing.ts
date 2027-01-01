// The lifetime of an edit, from opening a form to checking, merging, saving and undoing it.
import { viewerId } from '../../../core/ha.ts';
import type { HassRegistry, HassStates, HassServices } from '../../../core/ha.ts';
import { say } from '../../../core/say.ts';
import { syntaxIssue } from '../../../home/modules.ts';
import { FirstPage } from './first-page.ts';
import type { Settings } from '../../../home/settings.ts';
import { homeStore, saveSettings } from '../../../home/store.ts';
import type { Ask, SettingsHass } from '../../../home/store.ts';
import { BaseCard } from '../../../ui/base-card.ts';
import { html } from '../../../ui/html.ts';
import type { FirstVersion } from '../first/first-version.ts';
import { placeName } from '../fields/words.ts';
import { pathOf } from '../fields/paths.ts';
import type { SetupForm } from '../form.ts';
import { differences, merge, same } from '../merge.ts';
import { HomeTexts } from '../texts.ts';
import { Beside } from './beside.ts';
import { Editor } from './editor.ts';
import { Saved } from './outcome.ts';
import { together } from './read.ts';
import { jump, destination } from './reveal.ts';
import { Refusal } from './review.ts';
import { problemsHtml } from './status.ts';

export type Hass = HassStates & HassServices & HassRegistry & SettingsHass & { user?: { is_admin?: boolean } };

export abstract class Editing extends BaseCard<object, Hass> {
  protected editor = new Editor();
  /** The settings there were when it or a form was opened. */
  protected from: unknown;
  /** The cards' texts, while somebody corrects them. */
  protected texts: HomeTexts | null = null;
  /** Counts how often their list was to be drawn again. */
  protected listed = 0;
  protected saving = false;
  /** A form for a part of the settings, or the list of rooms to pick one from. */
  protected form: SetupForm | 'rooms' | null = null;
  /** The form was picked in the list of rooms, and Back goes there. */
  protected fromRooms = false;
  /** Why the last save was refused, until the next one. */
  protected refusal = new Refusal();
  /** The last save here. */
  protected saved: Saved | null = null;
  /** What there is in Home Assistant beside the settings: dashboards and automations. */
  protected first = new FirstPage();
  protected beside = new Beside();

  /** Valid edits carried from the previous page. Only Save writes them. */
  protected pending: Settings | undefined;
  protected savedRoom: string | undefined;
  /** What there is to decide in a first version, from when it was made until it is saved or discarded. */
  protected firstVersion: FirstVersion | undefined;
  protected get source() {
    const current = this.texts ? this.from : homeStore.settings;
    return this.pending ?? (current ?? { version: 2, rooms: {} }) as Settings;
  }
  override get unsaved() { return !!this.pending || this.editor.text !== null || !!this.texts || !!this.form || this.beside.planning; }
  /** The open form. */
  protected get opened() { return this.form === 'rooms' ? null : this.form; }
  /** Closing what is open would lose something. */
  protected get changed() {
    const { opened, texts, editor: { text } } = this;
    if (this.pending) return true;
    return opened?.changed ?? texts?.changed ?? (text !== null && !same(this.read(text).settings, this.from));
  }
  private viewer: string | undefined;
  private admin = false;
  private session = 0;

  /** An element may be reused for another viewer, or the current viewer may lose access. */
  override shouldUpdate(hass: Hass | undefined) {
    const viewer = viewerId(hass), admin = !!hass?.user?.is_admin;
    if (this.viewer !== viewer || this.admin !== admin) {
      this.session++;
      this.viewer = viewer;
      this.admin = admin;
      this.close();
      this.first.leave(this.shadowRoot);
      this.first.context = undefined;
      this.beside = new Beside();
      this.from = undefined;
      this.saved = null;
      this.saving = false;
      this.drawnAs = null;
    }
    return true;
  }

  /** Only administrators may change dashboards, and the settings are in one. */
  protected get mayEdit() { return !!this.hass?.user?.is_admin; }

  /** Opens the editor with these settings. */
  protected edit(settings: unknown) {
    this.editor.open(settings);
    if (!this.pending) this.from = homeStore.settings;
  }

  /** Somebody else has saved since the editor was opened. */
  protected get stale() {
    return (this.pending || this.editor.text !== null || !!this.opened || !!this.texts?.changed) && !same(homeStore.settings, this.from);
  }

  /** Check the active page before changing sections. An incomplete field must never disappear on navigation. */
  protected stage() {
    if (this.opened?.changed || this.texts?.changed || this.editor.text !== null) {
      const { settings, problems } = this.read();
      const issue = this.opened?.lacks || this.texts?.problems[0]?.message || problems[0]?.message;
      if (issue || !settings) {
        this.toast(issue || say('First mend the mistakes in the settings.'));
        return false;
      }
      this.savedRoom = this.opened?.savedId ?? this.savedRoom;
      this.pending = same(settings, this.from) ? undefined : settings as Settings;
    }
    this.close(true);
    return true;
  }

  protected close(keep = false) {
    if (!keep) {
      this.pending = undefined;
      this.savedRoom = undefined;
      this.firstVersion = undefined;
    }
    this.first.active = '';
    this.refusal.clear();
    this.form = null;
    this.fromRooms = false;
    this.texts = null;
    this.editor.close();
    this.beside.planning = false;
  }

  /** The settings as they are in the open form or the editor. */
  protected read(text = this.editor.text ?? '') {
    return together(() => {
      if (this.opened) return this.pending && !this.opened.changed ? this.pending : this.opened.settings();
      if (this.editor.text !== null) return JSON.parse(text);
      const value = { ...this.source };
      this.texts?.putIn(value);
      return value;
    }, this.editor.codes, this.hass);
  }

  protected checked() {
    const { texts, opened } = this;
    if (opened?.lacks && (!this.pending || opened.changed)) return { canSave: false, box: html`<div class="check" role="status">
      ${jump(opened.missingPath ?? '', opened.lacks)}</div>` };
    const result = texts ? { problems: texts.problems, warnings: undefined } : this.read();
    const { problems, warnings } = result;
    const messages = problems.length ? problems : warnings ?? [];
    // Only whoever sees the settings themselves wants to hear about their format.
    const fine = () => (texts || opened || this.pending ? '' : say('The format has no mistakes'));
    const nameOf = opened ? (path: string) => jump(destination(opened, pathOf(path)), placeName(opened.settings(), this.hass?.areas, pathOf(path))) : undefined;
    return {
      canSave: !this.saving && !this.stale && !problems.length
        && (this.pending ? differences(this.from, this.read().settings).length > 0 : texts?.changed !== false && opened?.changed !== false),
      box: html`<div class="check" role="status">${messages.length ? problemsHtml(messages.slice(0, 12), nameOf) : fine()}</div>`,
    };
  }

  /** Saves what is open, and closes it. */
  protected async save() {
    const { opened, session } = this;
    const [before, room] = [structuredClone(homeStore.settings), opened?.savedId || this.savedRoom];
    let warning: string | undefined, after: unknown;
    this.refusal.clear();
    const done = await this.during(async () => {
      ({ after, warning } = await this.saveEditor());
    }, (why) => { this.refusal.why = why; });
    if (session !== this.session) return;
    if (!done) return homeStore.load(); // somebody else may have been first
    this.close();
    this.first.reset();
    this.saved = new Saved(before, after, room);
    this.redraw();
    this.toast(warning ?? say('Saved. Every dashboard shows it now'));
  }

  /** Puts the settings back as they were before the last save here. Not over what somebody else has saved since. */
  protected async undo() {
    const { saved } = this;
    if (!saved || !this.hass?.callWS) return;
    await this.during(async () => {
      const warning = await saveSettings(this.ask, saved.before, { settings: saved.after });
      this.saved = null;
      this.toast(warning ?? say('The settings are as they were before'));
    });
    await homeStore.load();
    this.redraw();
  }

  /** Changes something in Home Assistant, while nothing on the page can be pressed. False when that was refused, and `refused` hears why. */
  protected async during(change: () => Promise<unknown>, refused?: (why: string) => void) {
    const { session } = this;
    this.saving = true;
    this.redraw();
    try {
      await change();
      return session === this.session;
    } catch (error) {
      if (session !== this.session) return false;
      const why = error instanceof Error ? error.message : say('Home Assistant refused');
      refused?.(why);
      this.toast(say('Not saved: {why}', { why }));
      return false;
    } finally {
      if (session === this.session) {
        this.saving = false;
        this.redraw();
      }
    }
  }

  protected get ask(): Ask {
    const { session } = this;
    const ask = homeStore.adminRequest();
    return async (message) => {
      const check = () => {
        if (session !== this.session || !this.mayEdit) throw new Error(say('Home Assistant refused'));
      };
      check();
      const result = await ask(message);
      check();
      return result;
    };
  }

  /** Takes in what somebody else saved meanwhile. Where both changed the same, `keep` decides, and without it the page asks. */
  protected takeIn(keep?: string) {
    const { opened, refusal } = this, theirs = homeStore.settings;
    const side = refusal.chosen(keep, theirs);
    refusal.clear();
    if (opened && !this.pending) {
      const conflicts = opened.startFrom((theirs ?? { version: 2, rooms: {} }) as Settings, side);
      if (conflicts.length) refusal.ask(conflicts, theirs);
      else this.from = theirs;
      return;
    }
    const { settings: mine } = this.read();
    if (mine === undefined) return this.toast(say('First mend what isn’t JSON'));
    const { settings, conflicts } = merge(this.from, mine, theirs, side);
    if (conflicts.length && !side) refusal.ask(conflicts, theirs);
    else if (this.pending || this.texts) {
      const { firstVersion } = this;
      this.close();
      this.firstVersion = firstVersion;
      this.from = theirs;
      this.pending = same(theirs, settings) ? undefined : settings as Settings;
    } else this.edit(settings);
  }

  protected async saveEditor() {
    const { ask, from } = this;
    const { settings } = this.read();
    const broken = (!this.opened || this.pending) &&
      await syntaxIssue(settings);
    if (broken) throw new Error(say('the module {id} doesn’t run: {why}', { id: broken.id, why: broken.trouble! }));
    const after = structuredClone(settings);
    const warning = await saveSettings(ask, after, { settings: from });
    await homeStore.load();
    return { warning, after };
  }
}
