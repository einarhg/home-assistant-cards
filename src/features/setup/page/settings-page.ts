// The page of the home's settings, in Home Assistant (/home-cards) and in a window over the Home Map. It says what is wrong with them,
// how they fit what Home Assistant has, makes a first version for a new home, and lets an administrator edit them and correct
// the cards' texts.

import type { HassRegistry, HassStates, HassServices } from '../../../core/ha.ts';
import { say, sayCount } from '../../../core/say.ts';
import { loadModules } from '../../../home/modules.ts';
import { print } from '../../../home/print.ts';
import { isRecord } from '../../../home/rules.ts';
import type { Settings } from '../../../home/settings.ts';
import { homeStore, saveSettings } from '../../../home/store.ts';
import type { Ask, SettingsHass } from '../../../home/store.ts';
import { BaseCard } from '../../../ui/base-card.ts';
import { copyText } from '../../../ui/clipboard.ts';
import { html } from '../../../ui/html.ts';
import { draft } from '../draft.ts';
import type { SetupForm } from '../form.ts';
import { differences, merge, same } from '../merge.ts';
import { textsHtml } from '../texts-view.ts';
import { HomeTexts } from '../texts.ts';
import { Back } from './back.ts';
import type { Within } from './back.ts';
import { Beside, versionHtml } from './beside.ts';
import { Editor } from './editor.ts';
import { setupRequest } from './llm.ts';
import { Saved } from './outcome.ts';
import { together } from './read.ts';
import { changesHtml, Refusal } from './review.ts';
import { problemsHtml, requestFor, statusHtml } from './status.ts';
import { CSS } from './styles.ts';
import { formFor, tasksHtml } from './tasks.ts';

type Hass = HassStates & HassServices & HassRegistry & SettingsHass & { user?: { is_admin?: boolean } };

export class HomeSettings extends BaseCard<object, Hass> {
  static override worksWithoutHome = true;
  /** The window that it is in, over another page. */
  within: Within | undefined;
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
    this.shadowRoot.addEventListener('input', ({ target }) => {
      if (this.saving) return;
      this.back.stay();
      this.refusal.outdated();
      const { texts } = this;
      if (this.opened && (target instanceof HTMLSelectElement || target instanceof HTMLInputElement)) this.opened.input(target);
      else if (target instanceof HTMLTextAreaElement) {
        const { text, form } = target.dataset;
        if (texts) texts.type(text!, form!, target.value);
        else this.editor.type(target);
      } else if (target instanceof HTMLInputElement && this.beside.planning) this.beside.input(target);
      else if (target instanceof HTMLInputElement && !texts) this.editor.typeName(target.value);
      else if (texts && (target instanceof HTMLSelectElement || target instanceof HTMLInputElement)) {
        texts[target instanceof HTMLSelectElement ? 'language' : 'query'] = target.value;
        texts.opened.clear();
        this.listed++;
      }
      this.redraw();
    });
    this.shadowRoot.addEventListener('click', ({ target }) => {
      const button = target instanceof Element ? target.closest<HTMLElement | SVGElement>('[data-do]') : null;
      if (!button || this.saving || !this.opened?.act) return;
      this.refusal.outdated();
      this.opened.act(button.dataset);
      this.redraw();
    });
    // A group of texts is filled when it opens. That event doesn't bubble.
    this.shadowRoot.addEventListener('toggle', ({ target }) => {
      const { texts } = this;
      if (!texts || !(target instanceof HTMLDetailsElement)) return;
      const group = target.dataset.group!;
      if (target.open === texts.opened.has(group)) return;
      if (target.open) texts.opened.add(group);
      else texts.opened.delete(group);
      this.listed++;
      this.redraw();
    }, true);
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

  // Refresh the inventory after a burst of changes, leaving a draft and its focus alone.
  private refresh: ReturnType<typeof setTimeout> | undefined;

  override quietUpdate() {
    if (this.unsaved || this.refresh || !this.isConnected) return;
    this.refresh = setTimeout(() => {
      this.refresh = undefined;
      if (!this.unsaved && this.isConnected) this.redraw();
    }, 750);
  }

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
    clearTimeout(this.refresh);
    this.refresh = undefined;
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
    const fine = () => (texts ? '' : say('The format has no mistakes'));
    return {
      canSave: !this.saving && !this.stale && !problems.length && texts?.changed !== false && opened?.changed !== false,
      box: html`<div class="check" role="status">${problems.length ? problemsHtml(problems.slice(0, 12)) : fine()}</div>`,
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
    const form = formFor(a, (homeStore.settings ?? { version: 2, rooms: {} }) as Settings, this.hass ?? {}, data);
    if (form) {
      this.from = homeStore.settings;
      this.fromRooms = this.form === 'rooms';
      this.form = form;
    }
    if (form || a && ['rooms', 'draft', 'edit', 'texts', 'done'].includes(a)) this.saved = null;
    switch (a) {
      case 'merge':
        this.takeIn(keep);
        break;
      case 'undo': return this.mayEdit ? this.undo() : undefined;
      case 'ask': return this.copy(homeStore.trouble.kind === 'missing' ? setupRequest() : requestFor(this.hass ?? {}),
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
      case 'rooms':
        this.form = 'rooms';
        break;
      case 'draft': {
        const { settings, questions } = draft(this.hass ?? {});
        this.edit(settings, questions);
        break;
      }
      case 'edit':
        this.edit(homeStore.settings);
        break;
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
      case 'cancel':
        this.close();
        break;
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
    if (form || a === 'rooms') this.shadowRoot.querySelector<HTMLElement>(':is(.room,.listed,.plan,.entities) :is(select,input,button,[role=button])')?.focus();
  }

  private async copy(text: string, done: 'Copied' | 'Copied. Give it to an LLM that can reach your Home Assistant' = 'Copied') {
    this.toast(say(await copyText(text) ? done : 'Could not copy'));
  }

  private editorHtml() {
    const { box, canSave } = this.checked(), { settings = this.from } = this.read();
    return html`${this.editor.html()}
      ${box}${this.from === undefined ? '' : changesHtml(differences(this.from, settings))}${this.refusal.html(this.stale)}
      <nav class="btns"><button class="btn" data-a="cancel">${say('Cancel')}</button><button class="btn" data-a="copy">${say('Copy')}</button>
        <button class="btn go" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav>`;
  }

  private textsPage(texts: HomeTexts) {
    const { box, canSave } = this.checked();
    return html`${textsHtml(texts, this.listed)}<div class="save">${this.refusal.html(this.stale)}${box}<nav class="btns">
      <button class="btn" data-a="cancel">${say('Cancel')}</button><button class="btn go" data-a="save"
          ?disabled=${!canSave}>${say('Save')}</button></nav></div>`;
  }

  /** The rooms to pick one from, or the open form with what it changes. */
  private formPage(form: SetupForm | 'rooms') {
    const cancel = html`<button class="btn" data-a="cancel">${say('Cancel')}</button>`;
    if (form === 'rooms') return html`<div class="room"><button class="btn" data-a="room">${say('Add room')}</button>
      ${homeStore.home?.rooms.map(({ id, name }) => html`<button class="btn" data-a="room" data-room=${id}>${name}</button>`)}</div>
      <nav class="btns">${cancel}</nav>`;
    const { box, canSave } = this.checked(), listed = !form.reviews && this.from !== undefined;
    return html`${form.html()}${box}${listed ? changesHtml(differences(this.from, form.settings())) : ''}${this.refusal.html(this.stale)}
      <nav class="btns">${cancel}<button class="btn go" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav>`;
  }

  private buttonsHtml() {
    const { home, trouble } = homeStore;
    if (!this.mayEdit) return html`<p>${say('An administrator can change them.')}</p>`;
    if (!home && trouble.kind === 'missing') return ''; // firstStepsHtml() has them
    // With a mistake in the settings nothing else in them can be saved.
    return html`<nav class="btns"><button class="btn go" data-a="ask">${say('Ask an LLM')}</button></nav>${tasksHtml(home, trouble.kind !== 'wrong')}`;
  }

  override render() {
    const { home, trouble } = homeStore;
    const lock = (homeStore.settings as Settings | undefined)?.home?.settings_lock;
    const title = this.saving ? say('Saving…') : this.form ? this.opened?.title ?? say('Rooms') : this.beside.planning ? say('Make a dashboard')
      : this.texts ? say('Texts') : '';
    const state = trouble.kind === 'wrong' ? sayCount(trouble.problems.length, '{n} mistake|{n} mistakes') : home ? say('Set up') : '';
    return html`<main><article ?inert=${this.saving}>${this.back.headerHtml(title || state)}
      ${this.form ? this.formPage(this.form) : this.texts ? this.textsPage(this.texts)
        : this.editor.text !== null ? this.editorHtml() : this.beside.planning && home ? this.beside.planHtml(home)
          : [this.saved?.html(this.hass, this.mayEdit, this.beside), statusHtml(this.hass ?? {}, this.mayEdit),
            this.mayEdit && home ? this.beside.html(home) : '', this.buttonsHtml(), versionHtml(lock)]}</article></main>`;
  }

  override afterRender() {
    this.back.drawn();
    const { hass } = this, { home } = homeStore;
    if (!this.mayEdit || !home || !hass?.callWS || this.saving) return;
    this.beside.load(this.ask, hass, home, () => { if (!this.unsaved && this.isConnected) this.redraw(); });
  }

  static override styles = CSS;
}
