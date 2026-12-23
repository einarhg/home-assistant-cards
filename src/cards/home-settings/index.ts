// home-settings-card: the page of the home's settings in Home Assistant (/home-cards). It says what is wrong with them,
// how they fit what Home Assistant has, makes a first version for a new home, and lets an administrator edit them.

import type { HassRegistry, HassStates, HassServices } from '../../core/ha.ts';
import { esc } from '../../core/text.ts';
import { draft } from '../../features/setup/draft.ts';
import { report, reportLines } from '../../features/setup/report.ts';
import { readHome } from '../../home/home.ts';
import { print } from '../../home/print.ts';
import { loadModules } from '../../home/modules.ts';
import { id as moduleId, isRecord } from '../../home/rules.ts';
import type { Problem } from '../../home/rules.ts';
import { homeStore, saveSettings } from '../../home/store.ts';
import type { SettingsHass } from '../../home/store.ts';
import { BaseCard, defineCard } from '../../ui/base-card.ts';
import { haIcon } from '../../ui/icon.ts';
import { panelCss, TRAY } from '../../ui/panel.ts';
import { GUIDE } from '../../ui/trouble.ts';

type Hass = HassStates & HassServices & HassRegistry & SettingsHass & { user?: { is_admin?: boolean } };

/** `items` are HTML. */
const listHtml = (items: string[], look = '') => `<ul${look && ` class="${look}"`}>${items.map((item) => `<li>${item}</li>`).join('')}</ul>`;
const problemsHtml = (problems: Problem[]) =>
  listHtml(problems.map(({ path, message }) => `<code>${esc(path || 'settings')}</code> ${esc(message)}`), 'wrong');
/** What a new module starts as. */
const NEW_MODULE = `export default ({ base, stateOf }) => ({
  // Only what it does differently from the basics
});`;
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

class HomeSettings extends BaseCard<object, Hass> {
  static override worksWithoutHome = true;
  /** What is in the editor, while it is open: the settings, without the code of the home's private modules. */
  private text: string | null = null;
  /** That code, each in a box of its own. In the middle of JSON nobody can read it. */
  private codes: Record<string, string> = {};
  /** The settings there were when it was opened. */
  private from: unknown;
  private questions: string[] = [];
  private saving = false;

  constructor() {
    super();
    this.shadowRoot.addEventListener('input', ({ target }) => {
      if (!(target instanceof HTMLTextAreaElement)) return;
      if (target.dataset.module) this.codes[target.dataset.module] = target.value;
      else this.text = target.value;
      this.showProblems();
    });
  }

  protected override get defaults() { return {}; }
  override get unsaved() { return this.text !== null; }
  /** Only administrators may change dashboards, and the settings are in one. */
  private get mayEdit() { return !!this.hass?.user?.is_admin; }

  // Updates of states don't redraw it: somebody may be reading or typing.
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
    this.text = null;
    this.codes = {};
    this.questions = [];
  }

  /** The settings in the editor, with the modules from their boxes. An empty box is a module less. */
  private read(text: string): { settings?: unknown; problems: Problem[] } {
    try {
      const settings: unknown = JSON.parse(text);
      if (isRecord(settings) && Object.keys(this.codes).length && (settings.modules === undefined || isRecord(settings.modules))) {
        const all = Object.entries({ ...settings.modules, ...this.codes }).filter(([, code]) => typeof code !== 'string' || code.trim());
        delete settings.modules;
        if (all.length) settings.modules = Object.fromEntries(all);
      }
      const { problems, missing } = readHome(settings, { areas: this.hass?.areas, timeZone: this.hass?.config?.time_zone });
      return { settings, problems: [...problems, ...missing] };
    } catch (error) {
      return { problems: [{ path: '', message: `isn't JSON: ${error instanceof Error ? error.message : error}` }] };
    }
  }

  private showProblems() {
    const { problems } = this.read(this.text ?? '');
    const box = this.shadowRoot.querySelector('.check');
    const save = this.shadowRoot.querySelector<HTMLButtonElement>('[data-a=save]');
    if (box) box.innerHTML = problems.length ? problemsHtml(problems.slice(0, 12)) : 'No mistakes';
    if (save) save.disabled = this.saving || !!problems.length;
  }

  override async onAction({ a }: DOMStringMap) {
    switch (a) {
      case 'draft': {
        const { settings, questions } = draft(this.hass ?? {});
        this.open(settings);
        this.questions = questions;
        break;
      }
      case 'edit':
        this.open(homeStore.settings);
        break;
      case 'module': {
        const name = this.shadowRoot.querySelector('input')?.value.trim() ?? '';
        const wrong: Problem[] = [];
        moduleId.check(name, '', wrong);
        if (wrong.length) return this.toast('A name has small letters, digits and dashes, and starts with a letter');
        this.codes[name] ||= NEW_MODULE;
        break;
      }
      case 'cancel':
        this.close();
        break;
      case 'copy': {
        const { settings = this.text } = this.text === null ? homeStore : this.read(this.text);
        await navigator.clipboard?.writeText(typeof settings === 'string' ? settings : print(settings));
        return this.toast('Copied');
      }
      case 'save': {
        const { settings, problems } = this.read(this.text ?? '');
        const ask = this.hass?.callWS;
        if (problems.length || !ask || this.saving) return;
        this.saving = true;
        this.showProblems();
        try {
          const broken = [...(await loadModules(isRecord(settings) ? settings.modules : undefined)).values()].find(({ trouble }) => trouble);
          if (broken) throw new Error(`the module ${broken.id} doesn’t run: ${broken.trouble}`);
          await saveSettings((message) => this.hass!.callWS!(message), settings, { settings: this.from });
          this.close();
          await homeStore.load();
        } catch (error) {
          this.toast(`Not saved: ${error instanceof Error ? error.message : 'Home Assistant refused'}`);
          return;
        } finally {
          this.saving = false;
          this.showProblems();
        }
        this.redraw();
        return this.toast('Saved. Every dashboard shows it now');
      }
      default:
    }
    this.redraw();
  }

  override afterRender() {
    if (this.text !== null) this.showProblems();
  }

  private statusHtml() {
    const { home, trouble, settings } = homeStore;
    if (home && trouble.kind !== 'wrong') {
      const { rooms, devices, floors } = home;
      const has = [plural(rooms.length, 'room'), plural(devices.length, 'device'), floors.length ? plural(floors.length, 'floor') : 'no floor plan'];
      const parts = reportLines(report(this.hass ?? {}, settings, home)).map(({ title, lines }) =>
        `<details><summary>${esc(title)} <b>${lines.length}</b></summary>${listHtml(lines.map(esc))}</details>`);
      return `<p>${has.join(', ')}. The settings have no mistakes.</p>
        ${parts.join('') || '<p>Everything in them is in Home Assistant. Nothing was found that is on no screen, apart from plain sensors.</p>'}`;
    }
    if (trouble.kind === 'wrong') {
      const meanwhile = home ? 'Until this is right, open pages show the home as it was before:' : 'The cards wait until this is right:';
      return `<p>${meanwhile}</p>${problemsHtml(trouble.problems)}`;
    }
    if (trouble.kind === 'missing') {
      const guide = `<a href="${GUIDE}" target="_blank" rel="noreferrer">how to set up a home</a>`;
      return `<p>This home has no settings yet. An LLM can write them with you: ${guide}. Or start with what Home Assistant knows.</p>`;
    }
    return trouble.kind === 'loading' ? '<p>Reading the settings…</p>' : '<p>Home Assistant didn’t answer.</p>';
  }

  /** The home's private device modules, and a way to add one. */
  private modulesHtml() {
    const boxes = Object.entries(this.codes).map(([id, code]) => `<details><summary>Module ${esc(id)}</summary>
      <textarea data-module="${esc(id)}" spellcheck="false" autocomplete="off" aria-label="Code of the module ${esc(id)}">${esc(code)}</textarea></details>`);
    return `${boxes.join('')}${boxes.length ? '<p>A module with an empty box is deleted when you save.</p>' : ''}
      <p class="new"><input aria-label="Name of a new device module" placeholder="my-robot" autocomplete="off" autocapitalize="none" spellcheck="false">
      <button data-a="module">Add a module</button></p>`;
  }

  private editorHtml() {
    const ask = '<p>This is a first version. Look at these before you save, or later:</p>';
    return `${this.questions.length ? ask + listHtml(this.questions.map(esc)) : ''}
      <textarea spellcheck="false" autocomplete="off" aria-label="Settings as JSON">${esc(this.text)}</textarea>
      ${this.modulesHtml()}
      <div class="check" role="status"></div>
      <nav><button data-a="cancel">Cancel</button><button data-a="copy">Copy</button><button class="primary" data-a="save">Save</button></nav>`;
  }

  override render() {
    const { home, trouble } = homeStore;
    const actions = !home && trouble.kind === 'missing' ? '<button class="primary" data-a="draft">Make a first version</button>'
      : '<button data-a="copy">Copy</button><button class="primary" data-a="edit">Edit</button>';
    const buttons = this.mayEdit ? `<nav class="two">${actions}</nav>` : '<p>An administrator can change them.</p>';
    const state = trouble.kind === 'wrong' ? plural(trouble.problems.length, 'mistake') : home ? 'Set up' : '';
    return `<main><article><header><h2>${haIcon('mdi:home-edit')}Home cards</h2><span>${state}</span></header>
      ${this.text === null ? this.statusHtml() + buttons : this.editorHtml()}</article></main>`;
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
    .new input{flex:1;min-width:0;padding:0 12px;border-radius:14px;
      border:1px solid #ffffff26;background:${TRAY};color:#e9eef8;font:15px ui-monospace,Consolas,monospace}
    .check{min-height:28px;margin:10px 2px;font-size:14px;color:#9fe6b0}
    .check:has(ul){color:inherit}
    nav{margin-top:14px}
    nav.two{display:flex}
    nav.two button{flex:1}`;
}

defineCard('home-settings-card', HomeSettings, { name: 'Home settings', description: 'The settings of the home cards: check, first version, edit' });
