// The page of the home's settings, in Home Assistant (/home-cards) and in a window over the Home Map. It says what is wrong with them,
// how they fit what Home Assistant has, makes a first version for a new home, and lets an administrator edit them and correct
// the cards' texts.

import { say, sayCount } from '../../../core/say.ts';
import { print } from '../../../home/print.ts';
import type { Settings } from '../../../home/settings.ts';
import { homeStore } from '../../../home/store.ts';
import { copyText } from '../../../ui/clipboard.ts';
import { html } from '../../../ui/html.ts';
import { draft } from '../draft.ts';
import { changesInWords } from '../fields/words.ts';
import type { FormField, SetupForm } from '../form.ts';
import { differences } from '../merge.ts';
import type { PlanPictures } from '../plan/mode.ts';
import { textsHtml } from '../texts-view.ts';
import { HomeTexts } from '../texts.ts';
import { Back } from './back.ts';
import type { Within } from './back.ts';
import { Editing } from './editing.ts';
import type { Hass } from './editing.ts';
import { listen } from './hands.ts';
import { setupRequest } from './llm.ts';
import { Refresh } from './refresh.ts';
import { changesHtml, saveHtml } from './review.ts';
import { roomsHtml } from './rooms-page.ts';
import { CSS } from './styles.ts';
import { focusEditor } from '../topics.ts';
import { formFor } from './tasks.ts';

export class HomeSettings extends Editing {
  static override worksWithoutHome = true;
  /** The window that it is in, over another page. */
  within: Within | undefined;
  /** How furniture is drawn: the card knows it from the floor plan. */
  pictures: PlanPictures | undefined;
  private back = new Back(this, {
    step: () => (!this.unsaved ? 0 : this.fromRooms ? 2 : 1), saving: () => this.saving, changed: () => this.changed,
    show: (step) => {
      this.close();
      if (step) this.form = 'rooms';
    },
  });

  constructor() {
    super();
    listen(this, this.first);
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
    if (data.do === 'topic' || data.do === 'open') focusEditor(this.shadowRoot, '', data.topic ?? this.first.target, data.lamp);
    const next = opened.takeFocus?.();
    if (next) this.shadowRoot.querySelector<HTMLElement>(next)?.focus();
  }

  toggled(details: HTMLDetailsElement) {
    if (!this.texts?.toggle(details.dataset.group, details.open)) return;
    this.listed++;
    this.redraw();
  }

  protected override get defaults() { return {}; }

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

  override stop(leaving: boolean) {
    if (leaving) this.first.leave(this.shadowRoot);
    this.back.stop();
    this.idle.stop();
  }

  override signature(hass: Hass | undefined) {
    return JSON.stringify([homeStore.trouble.kind, !!hass?.states, this.mayEdit]);
  }

  override async onAction(data: DOMStringMap) {
    const { a, keep } = data;
    if (this.saving) return;
    if (a === 'rooms') this.first.roomTopic = data.topic;
    const target = a === 'room' && this.form === 'rooms' && this.first.roomTopic ? { ...data, topic: this.first.roomTopic } : data;
    const form = formFor(a, (homeStore.settings ?? { version: 2, rooms: {} }) as Settings, this.hass ?? {}, target, this.pictures);
    if (form || a && ['rooms', 'draft', 'edit', 'texts', 'dashboard'].includes(a)) this.back.remember(data);
    if (form) {
      this.first.target = data.topic;
      this.from = homeStore.settings;
      this.fromRooms = this.form === 'rooms';
      this.form = form;
    }
    if (form || a && ['rooms', 'draft', 'edit', 'texts', 'done'].includes(a)) this.saved = null;
    switch (a) {
      case 'clear-query': {
        const input = this.shadowRoot.querySelector<HTMLInputElement>('.lookup input');
        if (input) {
          input.value = '';
          this.first.filter(this.shadowRoot, '');
          input.focus();
        }
        return;
      }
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
      case 'parent': case 'back': return void (this.within ? this.within.back() : this.back.goTo());
      case 'shut': return this.within?.close();
      case 'directory':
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
      focusEditor(this.shadowRoot, this.opened?.takeFocus?.() || undefined, target.topic);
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
    const changes = !form.changed ? html`<small>${say('No changes')}</small>` : form.review?.() ?? (!from ? ''
      : changesHtml(differences(from, settings), changesInWords(from, settings, this.hass ?? {}), form));
    return html`<div class="scroll">${form.html()}</div><div class="save">${box}${changes}${this.refusal.html(this.stale)}${saveHtml(canSave)}</div>`;
  }

  override render() {
    const { home, trouble } = homeStore;
    const title = this.saving ? say('Saving…') : this.form ? this.opened?.title ?? say('Rooms') : this.beside.planning ? say('Make a dashboard')
      : this.texts ? say('Texts') : this.editor.text !== null ? say('JSON editor') : '';
    const state = trouble.kind === 'wrong' ? sayCount(trouble.problems.length, '{n} mistake|{n} mistakes') : home ? say('Configured') : '';
    return html`<main><article ?inert=${this.saving}>${this.back.headerHtml(title || state, this.fromRooms)}
      ${this.form ? this.formPage(this.form) : this.texts ? this.textsPage(this.texts)
        : this.editor.text !== null ? this.editorHtml() : this.beside.planning && home ? this.beside.planHtml(home)
          : this.first.html(this.hass, this.mayEdit, this.beside, this.saved)}</article></main>`;
  }

  override afterRender() {
    if (!this.mayEdit) this.first.reset();
    this.first.filter(this.shadowRoot);
    this.back.drawn();
    const { hass } = this, { home } = homeStore;
    if (!this.mayEdit || !home || !hass?.callWS || this.saving) return;
    this.beside.load(this.ask, hass, home, () => { if (!this.unsaved && this.isConnected) this.redraw(); });
  }

  static override styles = CSS;
}
