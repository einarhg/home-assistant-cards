// home-settings-card: the page of the home's settings in Home Assistant (/home-cards). It says what is wrong with them,
// how they fit what Home Assistant has, makes a first version for a new home, and lets an administrator edit them and correct
// the cards' texts.

import type { HassRegistry, HassStates, HassServices } from '../../core/ha.ts';
import { say, sayCount, sayParts } from '../../core/say.ts';
import { RoomEditor, roomEditorCss } from '../../features/setup/room-editor.ts';
import type { Settings } from '../../home/settings.ts';
import { draft } from '../../features/setup/draft.ts';
import { report, reportLines } from '../../features/setup/report.ts';
import { textsCss, textsHtml } from '../../features/setup/texts-view.ts';
import { HomeTexts } from '../../features/setup/texts.ts';
import { readHome } from '../../home/home.ts';
import { print } from '../../home/print.ts';
import { loadModules } from '../../home/modules.ts';
import { id as moduleId, isRecord } from '../../home/rules.ts';
import type { Problem } from '../../home/rules.ts';
import { homeStore, saveSettings } from '../../home/store.ts';
import type { SettingsHass } from '../../home/store.ts';
import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { copyText } from '../../ui/clipboard.ts';
import { html, live, nothing } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { panelCss, TRAY } from '../../ui/panel.ts';
import { GUIDE } from '../../ui/trouble.ts';

type Hass = HassStates & HassServices & HassRegistry & SettingsHass & { user?: { is_admin?: boolean } };

const linesHtml = (items: readonly (Html | string)[], look = '') => html`<ul class=${look || nothing}>${items.map((item) => html`<li>${item}</li>`)}</ul>`;
const problemsHtml = (problems: readonly Problem[]) =>
  linesHtml(problems.map(({ path, message }) => html`<code>${path || say('settings')}</code> ${message}`), 'wrong');
/** What a new module starts as. */
const NEW_MODULE = `export default ({ base, stateOf }) => ({
  // Only what it does differently from the basics
});`;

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
  private rooms: RoomEditor | 'choose' | null = null;

  constructor() {
    super();
    this.shadowRoot.addEventListener('input', ({ target }) => {
      if (this.saving) return;
      const { texts } = this;
      if (this.rooms instanceof RoomEditor && (target instanceof HTMLSelectElement || target instanceof HTMLInputElement)) {
        this.rooms.input(target.name, target.value);
      } else if (target instanceof HTMLTextAreaElement) {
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
  override get unsaved() { return this.text !== null || !!this.texts || !!this.rooms; }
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
  private open(settings: unknown) {
    const { modules, ...rest } = isRecord(settings) ? settings : {};
    this.codes = Object.fromEntries(Object.entries(isRecord(modules) ? modules : {}).map(([id, code]) => [id, String(code)]));
    this.text = print(isRecord(modules) ? rest : settings);
    this.from = homeStore.settings;
  }

  private close() {
    this.rooms = null;
    this.texts = null;
    this.text = null;
    this.codes = {};
    this.newModule = '';
    this.questions = [];
  }

  /** The settings in the editor, with the modules from their boxes. An empty box is a module less. */
  private read(text: string): { settings?: unknown; problems: Problem[] } {
    try {
      const settings: unknown = this.rooms instanceof RoomEditor ? this.rooms.settings() : JSON.parse(text);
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
    const { texts } = this;
    if (this.rooms instanceof RoomEditor && this.rooms.needsName) {
      return { canSave: false, box: html`<div class="check" role="status">${say('Enter a room name to save.')}</div>` };
    }
    const { problems } = texts ?? this.read(this.text ?? '');
    return {
      canSave: !this.saving && !problems.length && texts?.changed !== false && (!(this.rooms instanceof RoomEditor) || this.rooms.changed),
      box: html`<div class="check" role="status">${problems.length ? problemsHtml(problems.slice(0, 12)) : texts ? '' : say('No mistakes')}</div>`,
    };
  }

  /** Saves what is open, and closes it. */
  private async save() {
    const { texts } = this;
    let warning: string | undefined;
    this.saving = true;
    this.redraw();
    try {
      warning = texts ? await homeStore.change((settings) => texts.putIn(settings)) : await this.saveEditor();
    } catch (error) {
      return this.toast(say('Not saved: {why}', { why: error instanceof Error ? error.message : say('Home Assistant refused') }));
    } finally {
      this.saving = false;
      this.redraw();
    }
    this.close();
    this.redraw();
    this.toast(warning ?? say('Saved. Every dashboard shows it now'));
  }

  private async saveEditor() {
    const { settings } = this.read(this.text ?? '');
    const broken = !this.rooms && [...(await loadModules(isRecord(settings) ? settings.modules : undefined)).values()].find(({ trouble }) => trouble);
    if (broken) throw new Error(say('the module {id} doesn’t run: {why}', { id: broken.id, why: broken.trouble! }));
    const hass = this.hass!;
    const warning = await saveSettings((message) => hass.callWS!(message), settings, { settings: this.from });
    await homeStore.load();
    return warning;
  }

  override async onAction({ a, room }: DOMStringMap) {
    if (this.saving) return;
    switch (a) {
      case 'rooms':
        this.rooms = 'choose';
        break;
      case 'room':
        this.from = homeStore.settings;
        this.rooms = new RoomEditor((this.from ?? { version: 2, rooms: {} }) as Settings, room ?? '', this.hass ?? {});
        break;
      case 'draft': {
        const { settings, questions } = draft(this.hass ?? {});
        this.open(settings);
        this.questions = questions;
        break;
      }
      case 'edit':
        this.open(homeStore.settings);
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
        const copied = await copyText(typeof settings === 'string' ? settings : print(settings));
        return this.toast(say(copied ? 'Copied' : 'Could not copy'));
      }
      case 'save': {
        return this.mayEdit && this.checked().canSave && this.hass?.callWS ? this.save() : undefined;
      }
      default:
    }
    this.redraw();
    if (a === 'rooms' || a === 'room') this.shadowRoot.querySelector<HTMLElement>('.room input, .room button')?.focus();
  }

  private statusHtml() {
    const { home, trouble, settings } = homeStore;
    if (home && trouble.kind === 'unreachable') return html`<p>${say('Home Assistant didn’t answer. Showing the last working settings.')}</p>`;
    if (home && trouble.kind !== 'wrong') {
      const { rooms, devices, floors } = home;
      const has = [
        sayCount(rooms.length, '{n} room|{n} rooms'), sayCount(devices.length, '{n} device|{n} devices'),
        floors.length ? sayCount(floors.length, '{n} floor|{n} floors') : say('no floor plan'),
      ];
      const parts = reportLines(report(this.hass ?? {}, settings, home)).map(({ title, lines }) =>
        html`<details><summary>${title} <b>${lines.length}</b></summary>${linesHtml(lines)}</details>`);
      const nothingFound = say('Everything in them is in Home Assistant. Nothing was found that is on no screen, apart from plain sensors.');
      return html`<p>${has.join(', ')}. ${say('The settings have no mistakes.')}</p>${parts.length ? parts : html`<p>${nothingFound}</p>`}`;
    }
    if (trouble.kind === 'wrong') {
      const meanwhile = say(home ? 'Until this is right, open pages show the home as it was before:' : 'The cards wait until this is right:');
      return html`<p>${meanwhile}</p>${problemsHtml(trouble.problems)}`;
    }
    if (trouble.kind === 'missing') {
      const guide = html`<a href=${GUIDE} target="_blank" rel="noreferrer">${say('how to set up a home')}</a>`;
      const words = sayParts('This home has no settings yet. An LLM can write them with you: {guide}. Or start with what Home Assistant knows.', { guide });
      return html`<p>${words}</p>`;
    }
    return html`<p>${say(trouble.kind === 'loading' ? 'Reading the settings…' : 'Home Assistant didn’t answer.')}</p>`;
  }

  /** The home's private device modules, and a way to add one. */
  private modulesHtml() {
    const boxes = Object.entries(this.codes).map(([id, code]) => html`<details><summary>${say('Module {id}', { id })}</summary>
      <textarea data-module=${id} spellcheck="false" autocomplete="off" aria-label=${say('Code of the module {id}', { id })}
        .value=${live(code)}>${code}</textarea></details>`);
    return html`${boxes}${boxes.length ? html`<p>${say('A module with an empty box is deleted when you save.')}</p>` : ''}
      <p class="new">
      <input aria-label=${say('Name of a new device module')} placeholder="my-robot" autocomplete="off" autocapitalize="none" spellcheck="false"
        .value=${live(this.newModule)}>
      <button data-a="module">${say('Add a module')}</button></p>`;
  }

  private editorHtml() {
    const { box, canSave } = this.checked();
    const ask = () => html`<p>${say('This is a first version. Look at these before you save, or later:')}</p>${linesHtml(this.questions)}`;
    return html`${this.questions.length ? ask() : ''}
      <textarea spellcheck="false" autocomplete="off" aria-label=${say('Settings as JSON')}>${this.text}</textarea>
      ${this.modulesHtml()}
      ${box}
      <nav><button data-a="cancel">${say('Cancel')}</button><button data-a="copy">${say('Copy')}</button>
        <button class="primary" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav>`;
  }

  private textsPage(texts: HomeTexts) {
    const { box, canSave } = this.checked();
    return html`${textsHtml(texts, this.listed)}<div class="save">${box}<nav>
      <button data-a="cancel">${say('Cancel')}</button><button class="primary" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav></div>`;
  }

  private roomsPage(editor: RoomEditor | 'choose') {
    const cancel = html`<button data-a="cancel">${say('Cancel')}</button>`;
    if (editor === 'choose') return html`<div class="room"><button data-a="room">${say('Add room')}</button>
      ${homeStore.home?.rooms.map(({ id, name }) => html`<button data-a="room" data-room=${id}>${name}</button>`)}</div>
      <nav>${cancel}</nav>`;
    const { box, canSave } = this.checked();
    return html`${editor.form()}${box}<nav>${cancel}
      <button class="primary" data-a="save" ?disabled=${!canSave}>${say('Save')}</button></nav>`;
  }

  private buttonsHtml() {
    const { home, trouble } = homeStore;
    if (!this.mayEdit) return html`<p>${say('An administrator can change them.')}</p>`;
    if (!home && trouble.kind === 'missing') return html`<nav>
      <button class="primary" data-a="room">${say('Start with one room')}</button><button data-a="draft">${say('Make a first version')}</button></nav>`;
    // With a mistake in the settings nothing else in them can be saved.
    const texts = home && trouble.kind !== 'wrong' ? html`<button data-a="rooms">${say('Rooms')}</button><button data-a="texts">${say('Texts')}</button>` : '';
    return html`<nav><button data-a="copy">${say('Copy')}</button>${texts}<button class="primary" data-a="edit">${say('Edit')}</button></nav>`;
  }

  override render() {
    const { home, trouble } = homeStore;
    const state = trouble.kind === 'wrong' ? sayCount(trouble.problems.length, '{n} mistake|{n} mistakes') : home ? say('Set up') : '';
    return html`<main><article ?inert=${this.saving}><header><h2>${haIcon('mdi:home-edit')}Home cards</h2>
      <span>${this.saving ? say('Saving…') : this.rooms ? say('Rooms') : this.texts ? say('Texts') : state}</span></header>
      ${this.rooms ? this.roomsPage(this.rooms) : this.texts ? this.textsPage(this.texts)
        : this.text === null ? [this.statusHtml(), this.buttonsHtml()] : this.editorHtml()}</article></main>`;
  }

  static override styles = panelCss + `
    p{font-size:16px;line-height:1.5;margin:16px 0}
    a{color:#97d7ff}
    ul{margin:10px 0;padding-left:20px;line-height:1.6;font-size:15px;overflow-wrap:anywhere}
    code{color:#f8cf9c}
    .wrong li{margin:6px 0}
    details{border-top:1px solid #ffffff1c;padding:6px 0}
    summary{min-height:44px;display:flex;align-items:center;gap:8px;cursor:pointer;font-size:16px}
    summary b{margin-left:auto;background:${TRAY};border-radius:12px;padding:2px 10px;font-weight:550}
    textarea{width:100%;height:min(56vh,640px);margin-top:14px;padding:12px;border-radius:14px;
      border:1px solid #ffffff26;background:${TRAY};color:#e9eef8;font:13px/1.5 ui-monospace,Consolas,monospace;
      white-space:pre;resize:vertical}
    details textarea{height:min(40vh,420px);margin:0 0 10px}
    .new{display:flex;gap:10px}
    .new span{flex:1;align-self:center}
    .new button{min-height:44px;padding:0 14px;border-radius:14px;background:${TRAY};white-space:nowrap}
    .new input{flex:1;min-width:0;padding:0 12px;border-radius:14px;
      border:1px solid #ffffff26;background:${TRAY};color:#e9eef8;font:15px ui-monospace,Consolas,monospace}
    .check{min-height:28px;margin:10px 2px;font-size:14px;color:#9fe6b0}
    .check:has(ul){color:inherit}
    nav{margin-top:14px}
    ${roomEditorCss}
    ${textsCss}`;
}

defineCard('home-settings-card', HomeSettings, { name: 'Home settings', description: 'The settings of the home cards: check, first version, edit' });
