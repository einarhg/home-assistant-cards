// The directory stays beside the current editor. Only its search results change while typing.
import { say } from '../../../core/say.ts';
import type { Home } from '../../../home/home.ts';
import { homeStore } from '../../../home/store.ts';
import type { Settings } from '../../../home/settings.ts';
import { haIcon } from '../../../ui/icon.ts';
import { draw, html, live, nothing } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { HomeForm } from '../home-form.ts';
import type { SetupHass } from '../inventory.ts';
import { versionHtml } from './beside.ts';
import type { Beside } from './beside.ts';
import type { Saved } from './outcome.ts';
import { requestHtml } from './llm.ts';
import { nextHtml, found, requestFor, restHtml, statusHtml } from './status.ts';
import { tasksHtml } from './tasks.ts';
import { searchHome } from './search.ts';
import { Overview } from './overview.ts';

interface Context { home: Home; hass: SetupHass; settings: Settings }
const action = (task: string, icon: string, text: string, current = false) =>
  html`<button class="row" aria-current=${current ? 'page' : nothing} data-a="visit" data-task=${task}>${haIcon(icon)}${text}</button>`;

export class FirstPage {
  readonly overview = new Overview();
  target: string | undefined;
  roomTopic: string | undefined;
  query = '';
  advanced = false;
  active = '';
  context: Context | undefined;
  quick: HomeForm | undefined;

  filter(root: ShadowRoot, query = this.query) {
    const list = root.querySelector<HTMLElement>('.task-list');
    if (!list || !this.context) return;
    this.advanced = list.querySelector<HTMLDetailsElement>('.advanced')?.open ?? this.advanced;
    this.query = query;
    const { home, settings, hass } = this.context;
    const text = this.active ? '' : query.trim();
    this.quick = text ? new HomeForm(settings, hass) : undefined;
    const results = this.quick && searchHome(home, settings, hass, text, this.quick);
    const entries = results?.entries ?? [];
    list.classList.toggle('searching', !!text);
    draw(html`${results?.field ?? ''}${entries.length ? html`<section class="matches">${entries}</section>` : ''}
      ${tasksHtml(home, settings, text, this.advanced, entries.length, this.active)}
      ${!text ? action('request', 'mdi:creation', say('Ask an LLM')) : ''}`, list);
  }

  leave(root: ShadowRoot) {
    this.reset();
    const input = root.querySelector<HTMLInputElement>('.lookup input');
    if (input) input.value = '';
    const advanced = root.querySelector<HTMLDetailsElement>('.advanced');
    if (advanced) advanced.open = false;
    this.filter(root);
  }

  reset() {
    this.query = '';
    this.active = '';
    this.advanced = false;
    this.quick = undefined;
  }

  /** `searchBelow`: the search has a line of its own below the button that adds, and comes after it. */
  tools(searchBelow: boolean, close: Html | '') {
    if (!this.context) return close;
    const label = say('Find a setting');
    const add = html`<button class="btn plus" data-a="create" aria-label=${say('Add')}>${haIcon('mdi:plus')}<b>${say('Add')}</b></button>`;
    const isBelow = searchBelow && !this.active;
    return html`${isBelow ? html`${add}${close}` : ''}${this.active ? html`<button class="btn quiet round" data-a="search"
      aria-label=${label}>${haIcon('mdi:magnify')}</button>` : html`<div class="lookup">${haIcon('mdi:magnify')}
        <input type="search" name="task-search" aria-label=${label} placeholder=${label} autocomplete="off" .value=${live(this.query)}>
        <button class="btn quiet" data-a="clear-query" aria-label=${say('Clear [button]')}>${haIcon('mdi:close')}</button>
      </div>`}
      ${isBelow ? '' : html`${add}${close}`}`;
  }

  rail() {
    return this.context && this.active !== 'plan' ? html`<aside class="task-list"></aside>` : '';
  }

  navigation() {
    if (!this.context) return '';
    const tab = (task: string, icon: string, text: string) => action(task, icon, text, (this.active || 'overview') === task);
    return html`<nav class="dock">
        ${tab('overview', 'mdi:home-outline', say('Home [tab]'))}${tab('rooms', 'mdi:sofa-outline', say('Rooms'))}
        ${tab('devices', 'mdi:devices', say('Devices'))}${tab('background', 'mdi:palette-outline', say('Style [tab]'))}
        ${tab('menu', 'mdi:dots-horizontal', say('More'))}
      </nav>
      <dialog class="create" aria-label=${say('Add')}>
        ${action('room', 'mdi:sofa-outline', say('Add room'))}${action('new-device', 'mdi:devices', say('Add a device'))}
        ${action('new-button', 'mdi:gesture-tap-button', say('Add a button'))}
        <button class="btn quiet" data-a="hide-create">${say('Cancel')}</button>
      </dialog>`;
  }

  html(current: SetupHass | undefined, mayEdit: boolean, beside: Beside, saved: Saved | null) {
    const { home, trouble } = homeStore, hass = current ?? {}, lock = (homeStore.settings as Settings | undefined)?.home?.settings_lock;
    const all = found(hass, this.context);
    const request = !mayEdit ? html`<p>${say('An administrator can change them.')}</p>`
      : !home && trouble.kind === 'missing' ? '' : requestHtml(requestFor(all));
    const tools = mayEdit && (!home && trouble.kind !== 'missing' || trouble.kind === 'wrong') ? tasksHtml(home, undefined) : '';
    const map = this.context && this.overview.html(this.context.home, hass);
    return html`${saved?.html(current, mayEdit, beside)}${map}
      ${map && this.context && all.length ? nextHtml(hass, this.context.settings, all) : ''}
      ${statusHtml(hass, mayEdit, all, this.context?.settings)}${tools}${restHtml(hass, mayEdit, all)}${mayEdit && home ? beside.html() : ''}
      ${request}${mayEdit && home ? beside.extrasHtml(home) : ''}${versionHtml(lock)}`;
  }
}
