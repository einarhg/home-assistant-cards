// The page of the home's settings, in Home Assistant (/home-cards) and in a window over the Home Map. It says what is wrong with them,
// how they fit what Home Assistant has, makes a first version for a new home, and lets an administrator edit them and correct
// the cards' texts.

import { say, sayCount } from '../../../core/say.ts';
import { print } from '../../../home/print.ts';
import type { Settings } from '../../../home/settings.ts';
import { homeStore } from '../../../home/store.ts';
import { copyText } from '../../../ui/clipboard.ts';
import { html } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { readHome } from '../../../home/home.ts';
import { RoomEditor } from '../room-editor.ts';
import { compareHtml } from './compare.ts';
import { FirstDraftForm } from '../first/first-draft.ts';
import { FirstVersion, resumeHtml, unsavedHtml } from '../first/first-version.ts';
import { changesInWords } from '../fields/words.ts';
import type { FormField, SetupForm } from '../form.ts';
import { differences, revert, same } from '../merge.ts';
import type { PlanPictures } from '../plan/mode.ts';
import { textsHtml } from '../texts-view.ts';
import { HomeTexts } from '../texts.ts';
import { Back } from './back.ts';
import type { Within } from './back.ts';
import { Editing } from './editing.ts';
import type { Hass } from './editing.ts';
import { listen, listenForSearch } from './hands.ts';
import { setupRequest } from './llm.ts';
import { Order } from './order.ts';
import { Refresh } from './refresh.ts';
import { changesHtml, impliedHtml, saveHtml } from './review.ts';
import { roomsHtml } from './rooms-page.ts';
import { CSS } from './styles.ts';
import { focusEditor } from '../topics.ts';
import { ADDS } from './add.ts';
import { formFor } from './tasks.ts';

export class HomeSettings extends Editing {
  static override worksWithoutHome = true;
  /** The window that it is in, over another page. */
  within: Within | undefined;
  /** How furniture is drawn: the card knows it from the floor plan. */
  pictures: PlanPictures | undefined;
  private back = new Back(this, {
    // A first version is a page of its own, and every form is one step from it.
    step: () => (!this.unsaved ? 0 : this.firstVersion ? (this.inFirstDraft ? 1 : 2) : this.fromRooms ? 2 : 1),
    saving: () => this.saving, changed: () => this.changed,
    show: (step) => {
      this.close();
      if (step) { this.form = 'rooms'; this.first.active = 'rooms'; }
    },
    keep: (step) => {
      if (step !== 1 || !this.firstVersion) return undefined;
      void this.onAction({ a: 'draft' });
      return this.inFirstDraft ? 'there' : 'not yet';
    },
  });

  /** The first version is open, or nothing beside it. */
  private get inFirstDraft() { return this.form instanceof FirstDraftForm || !this.form && !this.texts && this.editor.text === null && !this.beside.planning; }

  constructor() {
    super();
    listen(this, this.first);
    this.first.overview.open = room => void this.onAction({ a: 'room', room, topic: 'lights' });
    listenForSearch(this.shadowRoot, this.first, (a) => void this.onAction({ a }));
  }

  private comparing = false;
  private sample = -1;
  private get comparison() { return this.shadowRoot.querySelector<HTMLDialogElement>('.compare'); }

  get drags() { return this.saving ? undefined : this.opened?.drags; }
  dragged() {
    this.refusal.outdated();
    this.redraw();
  }

  typed(field: FormField) {
    if (this.saving) return;
    this.refusal.outdated();
    const { texts, opened, editor, beside } = this, { value } = field;
    if (field.name === 'compare') this.sample = Number(value);
    else if (field.closest('.instant') && this.first.quick) {
      this.first.quick.input(field);
      this.carry(this.first.quick.settings());
    } else if (opened) opened.input(field);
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
    const at = next ? this.shadowRoot.querySelector<HTMLElement>(next) : null;
    // What is folded away can't have the keyboard. Somebody may have closed it by hand.
    if (at?.localName !== 'summary') for (let fold = at?.closest('details'); fold; fold = fold.parentElement?.closest('details')) fold.open = true;
    at?.focus();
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

  /** The parts of the page follow each other as they are seen. */
  private order = new Order(this, () => this.redraw());

  override start() {
    this.back.start();
    this.order.start();
  }

  override stop(leaving: boolean) {
    if (leaving) this.first.leave(this.shadowRoot);
    this.back.stop();
    this.order.stop();
    this.idle.stop();
  }

  override signature(hass: Hass | undefined) {
    return JSON.stringify([homeStore.trouble.kind, !!hass?.states, this.mayEdit]);
  }

  private carry(settings: Settings) {
    if (!this.pending) this.from = homeStore.settings;
    this.pending = same(this.from, settings) ? undefined : settings;
    this.saved = null;
  }

  private visit(task: string) {
    if (!this.stage()) return;
    this.first.reset();
    this.redraw();
    const root = this.shadowRoot;
    const target = task === 'search' ? '.lookup input' : task === 'menu' ? '.task-list button' : task === 'request' ? '.request summary' : '.intro';
    const el = root.querySelector<HTMLElement>(target);
    if (task === 'request' && el?.parentElement instanceof HTMLDetailsElement) el.parentElement.open = true;
    el?.focus();
    el?.scrollIntoView({ block: task === 'menu' ? 'start' : 'nearest' });
  }

  private revertOne(index: number) {
    const settings = this.read().settings as Settings, diff = differences(this.from, settings)[index];
    if (!diff) return;
    const next = revert(this.from as Settings, settings, diff);
    const check = readHome(next, { areas: this.hass?.areas, timeZone: this.hass?.config?.time_zone });
    if (check.problems.length || check.missing.length) {
      this.comparison?.close();
      this.toast(say('Another change depends on this one. Revert that change first.'));
      return;
    }
    this.close(true);
    this.sample = -1;
    this.pending = same(this.from, next) ? undefined : next;
    if (!this.pending) this.comparison?.close();
    this.redraw();
  }

  override async onAction(input: DOMStringMap): Promise<void> {
    if (this.saving) return;
    const root = this.shadowRoot, create = root.querySelector<HTMLDialogElement>('.create');
    if (input.a === 'create') return create?.showModal();
    if (create?.open) create.close();
    if (input.a === 'hide-create') return;
    const task = input.a === 'visit' ? input.task : input.a;
    const added = input.a === 'visit' ? ADDS[task ?? ''] : undefined;
    const a = added?.page ?? (task === 'draw' ? 'plan' : task);
    const data = { ...input, a } as DOMStringMap, { keep } = data;
    if (['overview', 'search', 'request', 'menu'].includes(a ?? '')) return this.visit(a!);
    if (a === 'review') {
      if (!this.checked().canSave) return;
      this.comparing = true;
      this.sample = -1;
      this.redraw();
      return this.comparison?.showModal();
    }
    if (a === 'resume' || a === 'apply') this.comparing = false;
    if (a === 'resume') return this.comparison?.close();
    if (a === 'revert') return this.revertOne(Number(data.n));
    if (a === 'apply') {
      this.comparison?.close();
      return this.onAction({ a: 'save' });
    }
    if (a === 'link' && data.id && data.lights && this.mayEdit) {
      const edit = new RoomEditor(this.source, data.id, this.hass ?? {});
      edit.goes(data.lights.split(','), input.linked !== 'true');
      this.carry(edit.settings());
      return this.redraw();
    }
    if (a === 'level') this.first.overview.floor = Number(data.level);
    if (a === 'view') this.first.overview.list = data.list === 'true';
    if (a === 'rooms') this.first.roomTopic = data.topic;
    const target = a === 'room' && this.form === 'rooms' && this.first.roomTopic ? { ...data, topic: this.first.roomTopic } : data;
    const launching = a && ['rooms', 'room', 'order', 'devices', 'buttons', 'collections', 'home', 'films', 'background', 'replace', 'ignored', 'plan',
      'draft', 'edit', 'texts', 'dashboard'].includes(a);
    const fromRooms = this.form === 'rooms';
    if (launching) {
      if (!this.mayEdit) return;
      this.back.remember(input);
      if (!this.stage()) return;
      if (!this.pending) this.from = homeStore.settings;
      this.first.active = a === 'room' || a === 'order' ? 'rooms' : a;
      this.saved = null;
    }
    const form = formFor(a, this.source, this.hass ?? {}, target, this.pictures);
    if (form) {
      form.refresh = () => this.dragged();
      form.ask = this.hass?.callWS && this.ask;
      for (const press of added?.first ?? []) form.act?.(press);
      if (data.n && 'listKey' in form && form.listKey) form.act?.({ do: data.swap ? 'swap' : 'reveal', n: data.n });
      if (a === 'plan' && Number(data.level) > 0) form.act?.({ do: 'floor', floor: data.level! });
      this.first.target = target.topic;
      this.fromRooms = fromRooms && (a === 'room' || a === 'order');
      this.form = form;
    }
    if (a === 'done') this.saved = null;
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
      case 'copy-setup': return this.copy(this.beside.setupText(Number(data.n)));
      case 'copy-card': return this.copy(`type: custom:${this.saved?.card?.tag ?? ''}`);
      case 'rooms': this.form = 'rooms'; break;
      case 'draft': {
        if (!this.firstVersion) {
          this.firstVersion = new FirstVersion(this.hass ?? {});
          this.pending = this.firstVersion.made;
        }
        this.form = new FirstDraftForm(this.source, this.hass ?? {}, this.firstVersion);
        break;
      }
      case 'edit': this.edit(this.pending ?? homeStore.settings); break;
      case 'texts':
        this.texts = new HomeTexts(() => this.pending ?? homeStore.settings);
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
        const { text } = this.editor, { settings = text } = text === null && !this.pending ? homeStore : this.read();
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
      this.shadowRoot.querySelector('.body')?.scrollTo(0, 0);
      this.shadowRoot.querySelector('.scroll')?.scrollTo(0, 0);
      focusEditor(this.shadowRoot, this.opened?.takeFocus?.() || undefined, target.topic, data.lamp);
    }
  }

  private async copy(text: string, done: 'Copied' | 'Copied. Give it to an LLM that can reach your Home Assistant' = 'Copied') {
    this.toast(say(await copyText(text) ? done : 'Could not copy'));
  }
  private get reviewable() {
    return !!this.first.context && !!this.from && this.changed;
  }

  private editorHtml() {
    const { box, canSave } = this.checked(), { settings = this.from } = this.read();
    return html`<div class="scroll">${this.editor.html()}</div><div class="save">
      ${box}${this.from === undefined ? '' : changesHtml(differences(this.from, settings))}${impliedHtml(this.from, settings, this.hass)}${
        this.refusal.html(this.stale)}${saveHtml(canSave, { copy: true, review: this.reviewable })}</div>`;
  }
  private textsPage(texts: HomeTexts) {
    const { box, canSave } = this.checked();
    return html`<div class="scroll">${textsHtml(texts, this.listed)}</div>
      <div class="save">${this.refusal.html(this.stale)}${box}${saveHtml(canSave, { review: this.reviewable })}</div>`;
  }

  /** The rooms to pick one from, or the open form with what it changes. */
  private formPage(form: SetupForm | 'rooms') {
    if (form === 'rooms') return roomsHtml(this.first.context?.home ?? homeStore.home);
    const { box, canSave } = this.checked(), settings = form.settings(), from = this.from as Settings | undefined;
    const changes = this.pending ? this.pendingChanges() : !form.changed ? html`<small>${say('No changes')}</small>` : form.review?.() ?? (!from ? ''
      : changesHtml(differences(from, settings), changesInWords(from, settings, this.hass ?? {}), form));
    const implied = this.pending ? '' : from && impliedHtml(from, settings, this.hass);
    return html`<div class="scroll">${form.html()}</div>
      <div class="save">${box}${changes}${implied || ''}${this.refusal.html(this.stale)}${saveHtml(canSave, { review: this.reviewable })}</div>`;
  }

  private pendingChanges() {
    const from = this.from as Settings | undefined, to = this.read().settings as Settings;
    // Of a first version everything is new. What is still to be decided is the news.
    if (!from) return unsavedHtml(this.firstVersion, this.hass ?? {}, to, this.form instanceof FirstDraftForm);
    return html`${changesHtml(differences(from, to), changesInWords(from, to, this.hass ?? {}), this.opened ?? undefined)}${impliedHtml(from, to, this.hass)}`;
  }

  private pendingBar() {
    if (!this.pending || this.opened || this.texts || this.editor.text !== null) return '';
    const { canSave, box } = this.checked();
    return html`<div class="save">${box}${this.pendingChanges()}${this.refusal.html(this.stale)}${saveHtml(canSave, { review: true })}</div>`;
  }

  override render() {
    const { home, trouble } = homeStore;
    const title = this.saving ? say('Saving…') : this.form ? this.opened?.title ?? say('Rooms') : this.beside.planning ? say('Make a dashboard')
      : this.texts ? say('Texts') : this.editor.text !== null ? say('JSON editor') : '';
    const state = this.pending ? say('Draft')
      : trouble.kind === 'wrong' ? sayCount(trouble.problems.length, '{n} mistake|{n} mistakes') : home ? say('Configured') : '';
    const current = this.pending ? readHome(this.pending, { areas: this.hass?.areas, timeZone: this.hass?.config?.time_zone }).home : home;
    this.first.context = this.mayEdit && current && trouble.kind !== 'wrong' ? { home: current, hass: this.hass ?? {}, settings: this.source } : undefined;
    const editing = !!this.opened || !!this.texts || this.editor.text !== null;
    const content = this.form ? this.formPage(this.form) : this.texts ? this.textsPage(this.texts)
      : this.editor.text !== null ? this.editorHtml() : this.beside.planning && home ? this.beside.planHtml(home)
        : html`${this.firstVersion ? resumeHtml(this.firstVersion, this.hass ?? {}, this.source) : ''}${
          this.first.html(this.hass, this.mayEdit, this.beside, this.saved)}`;
    const work = this.first.context ? this.first.active === 'plan' ? 'canvas' : this.first.active ? 'workspace editing' : 'workspace' : '';
    const below = this.order.directoryBelow && !this.first.active;
    const tools = (close: Html | '') => this.first.tools(this.order.searchBelow, close);
    return html`<main><article class=${work} ?inert=${this.saving}>
      ${this.back.headerHtml(title || state, this.fromRooms, tools, !!this.first.context && !this.first.active)}
      <div class="body">${below ? '' : this.first.rail()}
        <div class="content">${editing ? content : html`<div class="scroll">${content}</div>`}</div>${below ? this.first.rail() : ''}</div>
      ${this.pendingBar()}${this.first.navigation()}
      <dialog class="compare" aria-label=${say('Changes to review')} @close=${() => { if (!this.comparison?.open) this.comparing = false; }}>
        ${this.comparing && this.reviewable ? compareHtml(this.from as Settings, this.read().settings as Settings, this.hass ?? {}, this.sample) : ''}
      </dialog></article></main>`;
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
