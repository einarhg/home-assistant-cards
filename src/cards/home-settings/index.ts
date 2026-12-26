// home-settings-card: the page of the home's settings in Home Assistant (/home-cards). It says what is wrong with them,
// how they fit what Home Assistant has, makes a first version for a new home, and lets an administrator edit them and correct
// the cards' texts.

import type { HassRegistry, HassStates, HassServices } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { differences, merge, same } from '../../features/setup/merge.ts';
import type { Conflict } from '../../features/setup/merge.ts';
import type { SetupForm } from '../../features/setup/form.ts';
import type { Settings } from '../../home/settings.ts';
import { draft } from '../../features/setup/draft.ts';
import { textsHtml } from '../../features/setup/texts-view.ts';
import { HomeTexts } from '../../features/setup/texts.ts';
import { readHome } from '../../home/home.ts';
import { print } from '../../home/print.ts';
import { loadModules } from '../../home/modules.ts';
import { id as moduleId, isRecord } from '../../home/rules.ts';
import type { Problem } from '../../home/rules.ts';
import { homeStore, saveSettings } from '../../home/store.ts';
import type { Ask, SettingsHass } from '../../home/store.ts';
import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { copyText } from '../../ui/clipboard.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { Beside, versionHtml } from './beside.ts';
import { setupRequest } from './llm.ts';
import { NEW_MODULE, modulesHtml } from './modules.ts';
import { CSS } from './styles.ts';
import { formFor, tasksHtml } from './tasks.ts';
import { changesHtml, refusedHtml, Saved } from './outcome.ts';
import { linesHtml, problemsHtml, requestFor, statusHtml } from './status.ts';

type Hass = HassStates & HassServices & HassRegistry & SettingsHass & { user?: { is_admin?: boolean } };

class HomeSettings extends BaseCard<object, Hass> {
  static override worksWithoutHome = true;
  /** What is in the editor, while it is open: the settings, without the code of the home's private modules. */
  private text: string | null = null;
  /** That code, each in a box of its own. In the middle of JSON nobody can read it. */
  private codes: Record<string, string> = {};
  /** The settings there were when it was opened. */
  private from: unknown;
  private questions: string[] = [];
  /** The name typed for a new module. */
  private newModule = '';
  /** The cards' texts, while somebody corrects them. */
  private texts: HomeTexts | null = null;
  /** Counts how often their list was to be drawn again. */
  private listed = 0;
  private saving = false;
  /** A form for a part of the settings, or the list of rooms to pick one from. */
  private form: SetupForm | 'rooms' | null = null;
  /** Why the last save was refused, until the next one. */
  private refused = '';
  /** What somebody else changed to something else than is in the editor. */
  private conflicts: Conflict[] = [];
  /** The last save here. */
  private saved: Saved | null = null;
  /** What there is in Home Assistant beside the settings: dashboards and automations. */
  private beside = new Beside();

  constructor() {
    super();
    this.shadowRoot.addEventListener('input', ({ target }) => {
      if (this.saving) return;
      const { texts } = this;
      if (this.opened && (target instanceof HTMLSelectElement || target instanceof HTMLInputElement)) this.opened.input(target);
      else if (target instanceof HTMLTextAreaElement) {
        const { module, text, form } = target.dataset;
        if (texts) texts.type(text!, form!, target.value);
        else if (module) this.codes[module] = target.value;
        else this.text = target.value;
      } else if (target instanceof HTMLInputElement && !texts) this.newModule = target.value;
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
  override get unsaved() { return this.text !== null || !!this.texts || !!this.form || this.beside.planning; }
  /** The open form. */
  private get opened() { return this.form === 'rooms' ? null : this.form; }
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

  override stop() {
    clearTimeout(this.refresh);
    this.refresh = undefined;
  }

  override signature(hass: Hass | undefined) {
    return JSON.stringify([homeStore.trouble.kind, !!hass?.states, this.mayEdit]);
  }

  /** Opens the editor with these settings. */
  private edit(settings: unknown) {
    const { modules, ...rest } = isRecord(settings) ? settings : {};
    this.codes = Object.fromEntries(Object.entries(isRecord(modules) ? modules : {}).map(([id, code]) => [id, String(code)]));
    this.text = print(isRecord(modules) ? rest : settings);
    this.from = homeStore.settings;
  }

  /** Somebody else has saved since the editor was opened. */
  private get stale() {
    return (this.text !== null || !!this.opened) && !same(homeStore.settings, this.from);
  }

  private close() {
    this.refused = '';
    this.conflicts = [];
    this.form = null;
    this.texts = null;
    this.text = null;
    this.codes = {};
    this.newModule = '';
    this.questions = [];
    this.beside.planning = false;
  }

  /** The settings in the editor, with the modules from their boxes. An empty box is a module less. */
  private read(text: string): { settings?: unknown; problems: Problem[] } {
    try {
      const settings: unknown = this.opened ? this.opened.settings() : JSON.parse(text);
      if (isRecord(settings) && Object.keys(this.codes).length && (settings.modules === undefined || isRecord(settings.modules))) {
        const all = Object.entries({ ...settings.modules, ...this.codes }).filter(([, code]) => typeof code !== 'string' || code.trim());
        delete settings.modules;
        if (all.length) settings.modules = Object.fromEntries(all);
      }
      const { problems, missing } = readHome(settings, { areas: this.hass?.areas, timeZone: this.hass?.config?.time_zone });
      return { settings, problems: [...problems, ...missing] };
    } catch (error) {
      return { problems: [{ path: '', message: say('isn’t JSON: {why}', { why: error instanceof Error ? error.message : String(error) }) }] };
    }
  }

  /** What is wrong with what is open, and whether it can be saved. */
  private checked() {
    const { texts, opened } = this;
    if (opened?.lacks) return { canSave: false, box: html`<div class="check" role="status">${opened.lacks}</div>` };
    const { problems } = texts ?? this.read(this.text ?? '');
    return {
      canSave: !this.saving && !this.stale && !problems.length && texts?.changed !== false && opened?.changed !== false,
      box: html`<div class="check" role="status">${problems.length ? problemsHtml(problems.slice(0, 12)) : texts ? '' : say('No mistakes')}</div>`,
    };
  }

  /** Saves what is open, and closes it. */
  private async save() {
    const { texts, opened } = this;
    const [before, room] = [homeStore.settings, opened?.savedId];
    let warning: string | undefined;
    this.refused = '';
    const done = await this.during(async () => {
      warning = texts ? await homeStore.change((settings) => texts.putIn(settings)) : await this.saveEditor();
    }, (why) => { this.refused = why; });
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
    const { opened } = this, theirs = homeStore.settings;
    this.refused = '';
    if (opened) {
      // Its list of changes says what is there now, and what it becomes.
      opened.startFrom((theirs ?? { version: 2, rooms: {} }) as Settings);
      this.from = theirs;
      return;
    }
    const { settings: mine } = this.read(this.text ?? '');
    if (mine === undefined) return this.toast(say('First mend what isn’t JSON'));
    const { settings, conflicts } = merge(this.from, mine, theirs, keep === 'theirs' ? 'theirs' : 'mine');
    this.conflicts = keep ? [] : conflicts;
    if (!this.conflicts.length) this.edit(settings);
  }

  private async saveEditor() {
    const { settings } = this.read(this.text ?? '');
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
        this.beside.planning = true;
        break;
      case 'make':
      case 'unmake': {
        const { home } = homeStore, { beside } = this;
        if (!this.mayEdit || !home || !this.hass?.callWS) return;
        return void await this.during(() => (a === 'make' ? beside.make(this.ask, home) : beside.remove(this.ask)));
      }
      case 'copy-card': return this.copy(`type: custom:${this.saved?.card?.tag ?? ''}`);
      case 'rooms':
        this.form = 'rooms';
        break;
      case 'draft': {
        const { settings, questions } = draft(this.hass ?? {});
        this.edit(settings);
        this.questions = questions;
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
      case 'module': {
        const name = this.newModule.trim();
        const wrong: Problem[] = [];
        moduleId.check(name, '', wrong);
        if (wrong.length) return this.toast(say('A name has small letters, digits and dashes, and starts with a letter'));
        this.codes[name] ||= NEW_MODULE;
        this.newModule = '';
        break;
      }
      case 'cancel':
        this.close();
        break;
      case 'copy': {
        const { settings = this.text } = this.text === null ? homeStore : this.read(this.text);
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
    const { box, canSave } = this.checked();
    const ask = () => html`<p>${say('This is a first version. Look at these before you save, or later:')}</p>${linesHtml(this.questions)}`;
    return html`${this.questions.length ? ask() : ''}
      <textarea spellcheck="false" autocomplete="off" aria-label=${say('Settings as JSON')}>${this.text}</textarea>
      ${modulesHtml(this.codes, this.newModule)}
      ${box}${this.from === undefined ? '' : changesHtml(differences(this.from, this.read(this.text ?? '').settings ?? this.from))}${this.refusedHtml()}
      <nav><button data-a="cancel">${say('Cancel')}</button><button data-a="copy">${say('Copy')}</button>
        <button class="primary" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav>`;
  }

  private refusedHtml() {
    return refusedHtml({ why: this.refused, stale: this.stale, conflicts: this.conflicts });
  }

  private textsPage(texts: HomeTexts) {
    const { box, canSave } = this.checked();
    return html`${textsHtml(texts, this.listed)}<div class="save">${this.refusedHtml()}${box}<nav>
      <button data-a="cancel">${say('Cancel')}</button><button class="primary" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav></div>`;
  }

  /** The rooms to pick one from, or the open form with what it changes. */
  private formPage(form: SetupForm | 'rooms') {
    const cancel = html`<button data-a="cancel">${say('Cancel')}</button>`;
    if (form === 'rooms') return html`<div class="room"><button data-a="room">${say('Add room')}</button>
      ${homeStore.home?.rooms.map(({ id, name }) => html`<button data-a="room" data-room=${id}>${name}</button>`)}</div>
      <nav>${cancel}</nav>`;
    const { box, canSave } = this.checked();
    return html`${form.html()}${box}${form.reviews || this.from === undefined ? '' : changesHtml(differences(this.from, form.settings()))}${this.refusedHtml()}
      <nav>${cancel}<button class="primary" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav>`;
  }

  private buttonsHtml() {
    const { home, trouble } = homeStore;
    if (!this.mayEdit) return html`<p>${say('An administrator can change them.')}</p>`;
    if (!home && trouble.kind === 'missing') return ''; // firstStepsHtml() has them
    // With a mistake in the settings nothing else in them can be saved.
    return html`<nav><button class="primary" data-a="ask">${say('Ask an LLM')}</button></nav>${tasksHtml(home, trouble.kind !== 'wrong')}`;
  }

  override render() {
    const { home, trouble } = homeStore;
    const lock = (homeStore.settings as Settings | undefined)?.home?.settings_lock;
    const title = this.saving ? say('Saving…') : this.form ? this.opened?.title ?? say('Rooms') : this.beside.planning ? say('Make a dashboard')
      : this.texts ? say('Texts') : '';
    const state = trouble.kind === 'wrong' ? sayCount(trouble.problems.length, '{n} mistake|{n} mistakes') : home ? say('Set up') : '';
    return html`<main><article ?inert=${this.saving}><header><h2>${haIcon('mdi:home-edit')}Home cards</h2>
      <span>${title || state}</span></header>
      ${this.form ? this.formPage(this.form) : this.texts ? this.textsPage(this.texts)
        : this.text !== null ? this.editorHtml() : this.beside.planning && home ? this.beside.planHtml(home)
          : [this.saved?.html(this.hass, this.mayEdit, this.beside), statusHtml(this.hass ?? {}, this.mayEdit),
            this.mayEdit && home ? this.beside.html(home) : '', this.buttonsHtml(), versionHtml(lock)]}</article></main>`;
  }

  override afterRender() {
    const { hass } = this, { home } = homeStore;
    if (!this.mayEdit || !home || !hass?.callWS || this.saving) return;
    this.beside.load(this.ask, hass, home, () => { if (!this.unsaved && this.isConnected) this.redraw(); });
  }

  static override styles = CSS;
}

defineCard('home-settings-card', HomeSettings, { name: 'Home settings', description: 'The settings of the home cards: check, first version, edit' });
