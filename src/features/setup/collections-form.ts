// The form for the home's collections: lists of devices and buttons that somebody puts together, for a tab of the Home Map or another dashboard.

import { say } from '../../core/say.ts';
import { RESERVED } from '../../home/extensions.ts';
import type { Settings } from '../../home/settings.ts';
import { html } from '../../ui/html.ts';
import { withIds } from './draft.ts';
import { ListForm } from './list-form.ts';
import { topics } from './topics.ts';

type Collection = NonNullable<NonNullable<Settings['home']>['collections']>[number];

export class CollectionsForm extends ListForm<Collection> {
  readonly title = say('Collections');
  protected readonly key = 'home/collections';
  protected readonly topics = topics.collections;

  get missingPath() {
    for (const [n, { name, sections }] of this.list.entries()) {
      const at = `${this.key}/${n}`, unnamed = sections.findIndex((one) => !one.name);
      if (!name) return `${at}/name`;
      if (!sections.length) return `${at}/sections`;
      if (unnamed >= 0) return `${at}/sections/${unnamed}/name`;
    }
    return '';
  }
  get lacks() { return this.missingPath ? say('A collection needs a name, and at least one section with a name.') : ''; }

  override act(data: DOMStringMap) {
    if (data.do !== 'add') return super.act(data);
    const { plan } = this.draft;
    this.put({ ...(plan?.floors.length && { map: true }), sections: [{}] } as Collection);
    this.fields.item = `${this.key}/${this.list.length - 1}/sections/0`;
  }

  /** A collection gets its ID from its name, and keeps it: cards and links go by it. */
  override settings() {
    const { home } = this.draft;
    return home?.collections ? { ...this.draft, home: { ...home, collections: withIds(home.collections, RESERVED) } } : this.draft;
  }

  protected row({ name, icon, map, sections }: Collection) {
    const about = [map && say('On the map'), ...sections.map((one) => one.name)];
    return { icon: icon ?? 'mdi:view-grid', name: name || say('New collection'), about: about.filter(Boolean).join(' · ') };
  }

  protected override below(item: Collection) {
    const id = item.id ?? this.settings().home?.collections?.[this.list.indexOf(item)]?.id;
    return { map: id ? html`<p class="hint">${say('For a card “{card}” on another dashboard:', { card: say('Fancy device list') })}
      <code>collection: ${id}</code></p>` : '' };
  }

  protected addHtml() {
    return html`<p>${say('Devices and buttons of your choice together, on a tab of the Home Map or on another dashboard.')}</p>
      <button class="btn" data-do="add">${say('Add a collection')}</button>`;
  }
}
