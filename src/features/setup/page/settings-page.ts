// The page of the home's settings, in Home Assistant (/home-cards) and in a window over the Home Map. It says what is wrong with them,
// how they fit what Home Assistant has, makes a first version for a new home, and lets an administrator edit them and correct
// the cards' texts.

import type { HassRegistry, HassStates, HassServices } from '../../../core/ha.ts';
import { say, sayCount } from '../../../core/say.ts';
import { loadModules } from '../../../home/modules.ts';
import { print } from '../../../home/print.ts';
import { isRecord } from '../../../home/rules.ts';
import type { Home } from '../../../home/home.ts';
import type { Settings } from '../../../home/settings.ts';
import { homeStore, saveSettings } from '../../../home/store.ts';
import type { Ask, SettingsHass } from '../../../home/store.ts';
import { BaseCard } from '../../../ui/base-card.ts';
import { copyText } from '../../../ui/clipboard.ts';
import { html } from '../../../ui/html.ts';
import { draft } from '../draft.ts';
import { changesInWords, placeName } from '../fields/words.ts';
import { pathOf } from '../fields/paths.ts';
import type { FormField, SetupForm } from '../form.ts';
import { differences, merge, same } from '../merge.ts';
import type { PlanPictures } from '../plan/mode.ts';
import { textsHtml } from '../texts-view.ts';
import { HomeTexts } from '../texts.ts';
import { Back } from './back.ts';
import type { Within } from './back.ts';
import { Beside, versionHtml } from './beside.ts';
import { Editor } from './editor.ts';
import { listen } from './hands.ts';
import { requestHtml, setupRequest } from './llm.ts';
import { Saved } from './outcome.ts';
import { together } from './read.ts';
import { Refresh } from './refresh.ts';
import { changesHtml, Refusal, saveHtml } from './review.ts';
import { roomsHtml } from './rooms-page.ts';
import { found, problemsHtml, requestFor, restHtml, statusHtml } from './status.ts';
import { CSS } from './styles.ts';
import { formFor, tasksHtml } from './tasks.ts';

type Hass = HassStates & HassServices & HassRegistry & SettingsHass & { user?: { is_admin?: boolean } };

/** What gets the keyboard when a form opens. */
const FIRST = ':is(.room,.listed,.plan,.entities,.modes) :is(select,input,button,[role=button])';

export class HomeSettings extends BaseCard<object, Hass> {
  static override worksWithoutHome = true;
  /** The window that it is in, over another page. */
  within: Within | undefined;
  /** How furniture is drawn: the card knows it from the floor plan. */
  pictures: PlanPictures | undefined;
  private editor = new Editor();
  /** The settings there were when it or a form was opened. */
  private from: unknown;
  /** The cards' texts, while somebody corrects them. */
  private texts: HomeTexts | null = null;
  /** Counts how often their list was to be drawn again. */
  private listed = 0;
  private saving = false;
  /** A form for a part of the settings, or the list of rooms to pick one from. */
  private form: SetupForm | 'rooms' | null = null;
  /** The form was picked in the list of rooms, and Back goes there. */
  private fromRooms = false;
  private back = new Back(this, {
    step: () => (!this.unsaved ? 0 : this.fromRooms ? 2 : 1), saving: () => this.saving, changed: () => this.changed,
    show: (step) => {
      this.close();
      if (step) this.form = 'rooms';
    },
  });
  /** Why the last save was refused, until the next one. */
  private refusal = new Refusal();
  /** The last save here. */
  private saved: Saved | null = null;
  /** What there is in Home Assistant beside the settings: dashboards and automations. */
  private beside = new Beside();

  constructor() {
    super();
    listen(this);
  }

  get drags() { return this.saving ? undefined : this.opened?.drags; }
  dragged() {
    this.refusal.outdated();
    this.redraw();
  }

  typed(field: FormField) {
    if (this.saving) return;
    this.refusal.outdated();
    const { texts, opened, editor, beside } = this, { value } = field;
    if (opened) opened.input(field);
    else if (field instanceof HTMLTextAreaElement) {
      if (texts) texts.type(field.dataset.text!, field.dataset.form!, value);
      else editor.type(field);
    } else if (beside.planning) beside.input(field as HTMLInputElement);
    else if (texts) {
      texts[field instanceof HTMLSelectElement ? 'language' : 'query'] = value;
      texts.opened.clear();
      this.listed++;
    } else editor.typeName(value);
    this.redraw();
  }

  pressed(data: DOMStringMap) {
    const { opened } = this;
    if (this.saving || !opened?.act) return;
    this.refusal.outdated();
    opened.act(data);
    this.redraw();
    const next = opened.takeFocus?.();
    if (next) this.shadowRoot.querySelector<HTMLElement>(next)?.focus();
  }

  toggled(details: HTMLDetailsElement) {
    if (!this.texts?.toggle(details.dataset.group, details.open)) return;
    this.listed++;
    this.redraw();
  }

  protected override get defaults() { return {}; }
  override get unsaved() { return this.editor.text !== null || !!this.texts || !!this.form || this.beside.planning; }
  /** The open form. */
  private get opened() { return this.form === 'rooms' ? null : this.form; }
  /** Closing what is open would lose something. */
  private get changed() {
    const { opened, texts, editor: { text } } = this;
    return opened?.changed ?? texts?.changed ?? (text !== null && !same(this.read(text).settings, this.from ?? draft(this.hass ?? {}).settings));
  }
  /** Only administrators may change dashboards, and the settings are in one. */
  private get mayEdit() { return !!this.hass?.user?.is_admin; }

  /** A draft and its focus are left alone. */
  private idle = new Refresh(() => { if (!this.unsaved && this.isConnected) this.redraw(); });
  override quietUpdate() { if (!this.unsaved && this.isConnected) this.idle.soon(); }

  /** For its window: a step back within the page. False on the first one, where the way back is out of it. */
  stepBack() {
    if (!this.unsaved) return false;
    this.back.goTo();
    return true;
  }
  /** Closes what is open, for the window to close. False while it saves, or when it asks first. */
  mayClose() { return this.back.goTo(0, { closing: true }); }
  /** The keyboard goes to the top of it. */
  focusTop() { this.shadowRoot.querySelector<HTMLElement>('.back')?.focus(); }

  override start() { this.back.start(); }

  override stop() {
    this.back.stop();
    this.idle.stop();
  }

  override signature(hass: Hass | undefined) {
    return JSON.stringify([homeStore.trouble.kind, !!hass?.states, this.mayEdit]);
  }

  /** Opens the editor with these settings. */
  private edit(settings: unknown, questions?: string[]) {
    this.editor.open(settings, questions);
    this.from = homeStore.settings;
  }

  /** Somebody else has saved since the editor was opened. */
  private get stale() {
    return (this.editor.text !== null || !!this.opened) && !same(homeStore.settings, this.from);
  }

  private close() {
    this.refusal.clear();
    this.form = null;
    this.fromRooms = false;
    this.texts = null;
    this.editor.close();
    this.beside.planning = false;
  }

  /** The settings as they are in the open form or the editor. */
  private read(text = this.editor.text ?? '') {
    return together(() => (this.opened ? this.opened.settings() : JSON.parse(text)), this.editor.codes, this.hass);
  }

  /** What is wrong with what is open, and whether it can be saved. */
  private checked() {
    const { texts, opened } = this;
    if (opened?.lacks) return { canSave: false, box: html`<div class="check" role="status">${opened.lacks}</div>` };
    const { problems } = texts ?? this.read();
    // Only whoever sees the settings themselves wants to hear about their format.
    const fine = () => (texts || opened ? '' : say('The format has no mistakes'));
    const nameOf = opened ? (path: string) => placeName(opened.settings(), this.hass?.areas, pathOf(path)) : undefined;
    return {
      canSave: !this.saving && !this.stale && !problems.length && texts?.changed !== false && opened?.changed !== false,
      box: html`<div class="check" role="status">${problems.length ? problemsHtml(problems.slice(0, 12), nameOf) : fine()}</div>`,
    };
  }

  /** Saves what is open, and closes it. */
  private async save() {
    const { texts, opened } = this;
    const [before, room] = [homeStore.settings, opened?.savedId];
    let warning: string | undefined;
    this.refusal.clear();
    const done = await this.during(async () => {
      warning = texts ? await homeStore.change((settings) => texts.putIn(settings)) : await this.saveEditor();
    }, (why) => { this.refusal.why = why; });
    if (!done) return homeStore.load(); // somebody else may have been first
    this.close();
    this.saved = new Saved(before, homeStore.settings, room);
    this.redraw();
    this.toast(warning ?? say('Saved. Every dashboard shows it now'));
  }

  /** Puts the settings back as they were before the last save here. Not over what somebody else has saved since. */
  private async undo() {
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
  private async during(change: () => Promise<unknown>, refused?: (why: string) => void) {
    this.saving = true;
    this.redraw();
    try {
      await change();
      return true;
    } catch (error) {
      const why = error instanceof Error ? error.message : say('Home Assistant refused');
      refused?.(why);
      this.toast(say('Not saved: {why}', { why }));
      return false;
    } finally {
      this.saving = false;
      this.redraw();
    }
  }

  private ask = (message: Parameters<Ask>[0]) => this.hass!.callWS!(message);

  /** Takes in what somebody else saved meanwhile. Where both changed the same, `keep` decides, and without it the page asks. */
  private takeIn(keep?: string) {
    const { opened, refusal } = this, theirs = homeStore.settings;
    const side = refusal.chosen(keep, theirs);
    refusal.clear();
    if (opened) {
      const conflicts = opened.startFrom((theirs ?? { version: 2, rooms: {} }) as Settings, side);
      if (conflicts.length) refusal.ask(conflicts, theirs);
      else this.from = theirs;
      return;
    }
    const { settings: mine } = this.read();
    if (mine === undefined) return this.toast(say('First mend what isn’t JSON'));
    const { settings, conflicts } = merge(this.from, mine, theirs, side);
    if (conflicts.length && !side) refusal.ask(conflicts, theirs);
    else this.edit(settings);
  }

  private async saveEditor() {
    const { settings } = this.read();
    const broken = !this.opened && [...(await loadModules(isRecord(settings) ? settings.modules : undefined)).values()].find(({ trouble }) => trouble);
    if (broken) throw new Error(say('the module {id} doesn’t run: {why}', { id: broken.id, why: broken.trouble! }));
    const warning = await saveSettings(this.ask, settings, { settings: this.from });
    await homeStore.load();
    return warning;
  }

  override async onAction(data: DOMStringMap) {
    const { a, keep } = data;
    if (this.saving) return;
    const form = formFor(a, (homeStore.settings ?? { version: 2, rooms: {} }) as Settings, this.hass ?? {}, data, this.pictures);
    if (form || a && ['rooms', 'draft', 'edit', 'texts', 'dashboard'].includes(a)) this.back.remember(data);
    if (form) {
      this.from = homeStore.settings;
      this.fromRooms = this.form === 'rooms';
      this.form = form;
    }
    if (form || a && ['rooms', 'draft', 'edit', 'texts', 'done'].includes(a)) this.saved = null;
    switch (a) {
      case 'merge': this.takeIn(keep); break;
      case 'undo': return this.mayEdit ? this.undo() : undefined;
      case 'ask': return this.copy(homeStore.trouble.kind === 'missing' ? setupRequest() : this.shadowRoot.querySelector('pre.ask')?.textContent ?? '',
        'Copied. Give it to an LLM that can reach your Home Assistant');
      case 'dashboard':
        this.beside.plan();
        break;
      case 'make':
      case 'unmake':
      case 'unmake-yes':
      case 'unmake-no': {
        if (!this.mayEdit || !homeStore.home || !this.hass?.callWS) return;
        await this.during(() => this.beside.act(a, this.ask, homeStore.home!));
        return this.shadowRoot.querySelector<HTMLElement>('[data-a=unmake-no]')?.focus();
      }
      case 'copy-card': return this.copy(`type: custom:${this.saved?.card?.tag ?? ''}`);
      case 'rooms': this.form = 'rooms'; break;
      case 'draft': {
        const { settings, questions } = draft(this.hass ?? {});
        this.edit(settings, questions);
        break;
      }
      case 'edit': this.edit(homeStore.settings); break;
      case 'texts':
        this.texts = new HomeTexts(() => homeStore.settings);
        break;
      case 'add':
        this.texts?.add();
        this.listed++;
        break;
      case 'module':
        if (!this.editor.addModule()) return this.toast(say('A name has small letters, digits and dashes, and starts with a letter'));
        break;
      case 'back': return void (this.within ? this.within.back() : this.back.goTo());
      case 'shut': return this.within?.close();
      case 'cancel': return void this.back.goTo(0);
      case 'keep':
      case 'discard': return this.back.answer(a === 'discard');
      case 'copy': {
        const { text } = this.editor, { settings = text } = text === null ? homeStore : this.read();
        return this.copy(typeof settings === 'string' ? settings : print(settings));
      }
      case 'save': {
        return this.mayEdit && this.checked().canSave && this.hass?.callWS ? this.save() : undefined;
      }
      default:
    }
    this.redraw();
    if (form || a === 'rooms' || this.unsaved && ['texts', 'edit', 'draft', 'dashboard'].includes(a ?? '')) {
      this.scrollTop = 0;
      const next = this.opened?.takeFocus?.();
      this.shadowRoot.querySelector<HTMLElement>(next || FIRST + ',textarea,.find input')?.focus({ preventScroll: !next });
    }
  }

  private async copy(text: string, done: 'Copied' | 'Copied. Give it to an LLM that can reach your Home Assistant' = 'Copied') {
    this.toast(say(await copyText(text) ? done : 'Could not copy'));
  }

  private editorHtml() {
    const { box, canSave } = this.checked(), { settings = this.from } = this.read();
    return html`<div class="scroll">${this.editor.html()}</div><div class="save">
      ${box}${this.from === undefined ? '' : changesHtml(differences(this.from, settings))}${
        this.refusal.html(this.stale)}${saveHtml(canSave, { copy: true })}</div>`;
  }

  private textsPage(texts: HomeTexts) {
    const { box, canSave } = this.checked();
    return html`<div class="scroll">${textsHtml(texts, this.listed)}</div><div class="save">${this.refusal.html(this.stale)}${box}${saveHtml(canSave)}</div>`;
  }

  /** The rooms to pick one from, or the open form with what it changes. */
  private formPage(form: SetupForm | 'rooms') {
    if (form === 'rooms') return roomsHtml(homeStore.home);
    const { box, canSave } = this.checked(), settings = form.settings(), from = this.from as Settings | undefined;
    const changes = form.reviews || !from ? '' : changesHtml(differences(from, settings), changesInWords(from, settings, this.hass ?? {}));
    return html`<div class="scroll">${form.html()}</div><div class="save">${box}${changes}${this.refusal.html(this.stale)}${saveHtml(canSave)}</div>`;
  }

  private buttonsHtml(all: ReturnType<typeof found>) {
    const { home, trouble } = homeStore;
    if (!this.mayEdit) return html`<p>${say('An administrator can change them.')}</p>`;
    if (!home && trouble.kind === 'missing') return ''; // firstStepsHtml() has them
    // With a mistake in the settings nothing else in them can be saved.
    return html`${requestHtml(requestFor(all))}${tasksHtml(home, trouble.kind !== 'wrong')}`;
  }

  override render() {
    const { home, trouble } = homeStore;
    const title = this.saving ? say('Saving…') : this.form ? this.opened?.title ?? say('Rooms') : this.beside.planning ? say('Make a dashboard')
      : this.texts ? say('Texts') : this.editor.text !== null ? say('JSON editor') : '';
    const state = trouble.kind === 'wrong' ? sayCount(trouble.problems.length, '{n} mistake|{n} mistakes') : home ? say('Configured') : '';
    return html`<main><article ?inert=${this.saving}>${this.back.headerHtml(title || state)}
      ${this.form ? this.formPage(this.form) : this.texts ? this.textsPage(this.texts)
        : this.editor.text !== null ? this.editorHtml() : this.beside.planning && home ? this.beside.planHtml(home)
          : this.firstPage(home)}</article></main>`;
  }

  /** What has to be repaired comes first, then what can be changed, and what can wait at the end. */
  private firstPage(home: Home | undefined) {
    const { hass = {}, mayEdit, beside, saved } = this, lock = (homeStore.settings as Settings | undefined)?.home?.settings_lock;
    const all = found(hass);
    return html`${saved?.html(this.hass, mayEdit, beside)}${statusHtml(hass, mayEdit, all)}${this.buttonsHtml(all)}${mayEdit && home ? beside.html() : ''}${
      restHtml(hass, mayEdit, all)}${mayEdit && home ? beside.extrasHtml(home) : ''}${versionHtml(lock)}`;
  }

  override afterRender() {
    this.back.drawn();
    const { hass } = this, { home } = homeStore;
    if (!this.mayEdit || !home || !hass?.callWS || this.saving) return;
    this.beside.load(this.ask, hass, home, () => { if (!this.unsaved && this.isConnected) this.redraw(); });
  }

  static override styles = CSS;
}
