// A form for a list in the settings, such as the buttons or the devices: a row for each, and the fields of the one that is open.

import { same } from './merge.ts';
import { valueAt } from './fields/paths.ts';
import { identity } from './topics.ts';
import type { Topic } from './topics.ts';
import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { withoutInCollections } from './take-out.ts';
import type { FormField } from './form.ts';
import { DraftForm } from './form.ts';
import { sorted, sortHandle } from './sorting.ts';

/** So many are found without a search. */
const MANY = 10;

export abstract class ListForm<T extends object> extends DraftForm {
  /** Its name in the settings. */
  protected abstract readonly key: 'actions' | 'devices' | 'home/collections';
  /** Its fields, by what they are about. One that names none has all but those of the identity. */
  protected abstract readonly topics: readonly Topic[];
  get listKey() { return this.key; }
  protected open: number | undefined;
  private added = false;
  private find = '';

  protected override restarted() { this.open = undefined; }

  protected get list() { return (valueAt(this.draft, this.key) ?? []) as T[]; }
  protected set list(items: T[]) { this.fields.set(this.key, items.length ? items : undefined); }

  /** What a row says: the icon, the name, and what it is in small letters. */
  protected abstract row(item: T): { icon: string; name: string; about: string };
  /** Its own search is there, unless there are few of them, or somebody looks for a new one. */
  protected get searches() { return this.list.length > MANY; }
  /** What makes a new one, above the list. */
  protected abstract addHtml(): Html;
  /** What there is to say about the open one, besides its fields. */
  protected notes(_item: T): Html | '' { return ''; }
  /** The same below one of its fields, by the name of that. */
  protected below(_item: T): Readonly<Record<string, Html | ''>> { return {}; }
  /** What takes the place of the open one's fields, while something else is done with it. */
  protected instead(_item: T): Html | undefined { return undefined; }
  /** What else can be done with it, beside its place in the list. */
  protected more(_item: T, _n: number): Html | '' { return ''; }
  /** One is taken out, also of the collections that show it. */
  protected remove(n: number) {
    const { id } = this.list[n] as { id?: string }, { key } = this;
    this.list = this.list.filter((_, at) => at !== n);
    if (id && key !== 'home/collections') this.draft = withoutInCollections(this.draft, key, id);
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
    const { open, list } = this;
    this.list = sorted(list, from, to);
    if (open !== undefined) this.show(sorted(list.map((_, i) => i), from, to).indexOf(open));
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
      case 'sort': return data.at === this.key ? this.move(n, Number(data.to)) : super.act(data);
      case 'delete':
        this.remove(n);
        return this.show(undefined);
      default: super.act(data);
    }
  }

  private openHtml(item: T, n: number) {
    const instead = this.instead(item);
    if (instead) return html`<div class="room part" data-folds=${this.key}>${instead}</div>`;
    return html`<div class="room part" data-folds=${this.key}>${this.notes(item)}${this.topics.map(({ title, keys, id }) =>
      html`<section class="room" data-group-id=${id}><h3>${say(title)}</h3>
        ${this.fields.html(`${this.key}/${n}`, { ...(keys.length ? { only: keys } : { without: identity }), notes: this.below(item) })}</section>`)}
      <nav class="btns">${this.more(item, n)}<button class="btn" data-do="delete" data-n=${n}>${say('Delete')}</button></nav></div>`;
  }

  private changedAt(item: T, n: number) {
    return !same(valueAt(this.source, `${this.key}/${n}`), item);
  }

  html() {
    const { list, open, find } = this, words = find.toLowerCase().split(/\s+/);
    const rows = list.map((item, n) => ({ item, n, ...this.row(item) }))
      .filter(({ n, name, about }) => n === open || words.every((word) => `${name} ${about}`.toLowerCase().includes(word)));
    return html`${this.searches ? html`<div class="room"><label>${say('Search')}<input type="search" name="find" .value=${find} autocomplete="off"
        placeholder=${say('Name, kind or room')}></label></div>` : ''}
      <div class="listed">${this.addHtml()}<div class="picker-list" style=${`--rows:${rows.length}`}>
        ${rows.map(({ item, n, icon, name, about }) => html`<section><div class="entry" data-sorts=${this.key}><button class="row" data-do="open" data-n=${n}
          aria-expanded=${open === n}>
        ${haIcon(icon)}<span>${name}
          ${this.changedAt(item, n) ? html`<small>${haIcon('mdi:pencil')}${say('changed')}</small>` : ''}<small>${about}</small></span>
          ${haIcon(`mdi:chevron-${open === n ? 'up' : 'down'}`)}</button>${
        // Among what a search has found, the next place isn't the next in the list.
        find ? '' : sortHandle(this.key, n, list.length, name)}</div>${
        open === n ? this.openHtml(item, n) : ''}</section>`)}</div>${rows.length || !find ? '' : html`<p>${say('Nothing found')}</p>`}</div>`;
  }
}
