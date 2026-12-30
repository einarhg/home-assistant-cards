// A form for a list in the settings, such as the buttons or the devices: a row for each, and the fields of the one that is open.

import { same } from './merge.ts';
import { identity, topics } from './topics.ts';
import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { FormField } from './form.ts';
import { DraftForm } from './form.ts';

/** So many are found without a search. */
const MANY = 10;

export abstract class ListForm<T extends object> extends DraftForm {
  /** Its name in the settings. */
  protected abstract readonly key: 'actions' | 'devices';
  get listKey() { return this.key; }
  protected open: number | undefined;
  private added = false;
  private find = '';

  protected override restarted() { this.open = undefined; }

  protected get list() { return (this.draft[this.key] ?? []) as unknown as T[]; }
  protected set list(items: T[]) {
    const { [this.key]: _, ...others } = this.draft;
    // Its place in the settings stays the same.
    this.draft = items.length ? { ...this.draft, [this.key]: items } : others;
  }

  /** What a row says: the icon, the name, and what it is in small letters. */
  protected abstract row(item: T): { icon: string; name: string; about: string };
  /** Its own search is there, unless there are few of them, or somebody looks for a new one. */
  protected get searches() { return this.list.length > MANY; }
  /** What makes a new one, above the list. */
  protected abstract addHtml(): Html;
  /** What there is to say about the open one, besides its fields. */
  protected notes(_item: T): Html | '' { return ''; }
  /** What takes the place of the open one's fields, while something else is done with it. */
  protected instead(_item: T): Html | undefined { return undefined; }
  /** What else can be done with it, beside its place in the list. */
  protected more(_item: T, _n: number): Html | '' { return ''; }
  /** One is taken out, also of the collections that show it. */
  protected remove(n: number) {
    const { id } = this.list[n] as { id?: string }, { home } = this.draft;
    this.list = this.list.filter((_, at) => at !== n);
    if (!id || !home?.collections?.some(({ sections }) => sections.some((one) => one[this.key]?.includes(id)))) return;
    const collections = home.collections.map((one) => ({ ...one, sections: one.sections.map((section) =>
      (section[this.key]?.includes(id) ? { ...section, [this.key]: section[this.key]!.filter((other) => other !== id) } : section)) }));
    this.draft = { ...this.draft, home: { ...home, collections } };
  }

  protected put(item: T) {
    this.list = [...this.list, item];
    this.find = '';
    this.show(this.list.length - 1);
    this.added = true;
  }

  override takeFocus() {
    if (!this.added) return super.takeFocus();
    this.added = false;
    return '[data-do=open][aria-expanded=true]';
  }
  protected show(n: number | undefined) {
    this.open = n;
    this.fields.clear();
  }
  private move(from: number, to: number) {
    const moved = this.list.slice();
    moved.splice(to, 0, ...moved.splice(from, 1));
    this.list = moved;
    this.show(this.open === from ? to : undefined);
  }

  override input(field: FormField) {
    if (field.name === 'find') this.find = field.value;
    else super.input(field);
  }

  override act(data: DOMStringMap) {
    const n = Number(data.n);
    switch (data.do) {
      case 'reveal': return this.show(n);
      case 'open': return this.show(this.open === n ? undefined : n);
      case 'up': return this.move(n, n - 1);
      case 'down': return this.move(n, n + 1);
      case 'delete':
        this.remove(n);
        return this.show(undefined);
      default: super.act(data);
    }
  }

  private openHtml(item: T, n: number) {
    const instead = this.instead(item);
    if (instead) return html`<div class="room part">${instead}</div>`;
    return html`<div class="room part">${this.notes(item)}${this.key === 'actions'
      ? topics.buttons.map(({ title, keys, id }) => html`<section class="room" data-group-id=${id}><h3>${say(title)}</h3>
        ${this.fields.html(`actions/${n}`, { only: keys })}</section>`)
      : topics.devices.map(({ title, id }) => html`<section class="room" data-group-id=${id}><h3>${say(title)}</h3>
        ${this.fields.html(`devices/${n}`, id === 'identity' ? { only: identity } : { without: identity })}</section>`)}
      <nav class="btns"><button class="btn" data-do="up" data-n=${n} ?disabled=${!n}>${say('Earlier')}</button>
        <button class="btn" data-do="down" data-n=${n} ?disabled=${n === this.list.length - 1}>${say('Later')}</button>
        ${this.more(item, n)}<button class="btn" data-do="delete" data-n=${n}>${say('Delete')}</button></nav></div>`;
  }

  private changedAt(item: T, n: number) {
    const before = this.source[this.key]?.[n];
    return !same(before, item);
  }

  html() {
    const { list, open, find } = this, words = find.toLowerCase().split(/\s+/);
    const rows = list.map((item, n) => ({ item, n, ...this.row(item) }))
      .filter(({ n, name, about }) => n === open || words.every((word) => `${name} ${about}`.toLowerCase().includes(word)));
    return html`${this.searches ? html`<div class="room"><label>${say('Search')}<input type="search" name="find" .value=${find} autocomplete="off"
        placeholder=${say('Name, kind or room')}></label></div>` : ''}
      <div class="listed">${this.addHtml()}<div class="picker-list" style=${`--rows:${rows.length}`}>
        ${rows.map(({ item, n, icon, name, about }) => html`<section><button class="row" data-do="open" data-n=${n} aria-expanded=${
        open === n}>
        ${haIcon(icon)}<span>${name}
          ${this.changedAt(item, n) ? html`<small>${haIcon('mdi:pencil')}${say('changed')}</small>` : ''}<small>${about}</small></span>
          ${haIcon(`mdi:chevron-${open === n ? 'up' : 'down'}`)}</button>${
        open === n ? this.openHtml(item, n) : ''}</section>`)}</div>${rows.length || !find ? '' : html`<p>${say('Nothing found')}</p>`}</div>`;
  }
}
