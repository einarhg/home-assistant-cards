// Find a field in a grouped editor without assuming the list is still in its original order.
import { html } from '../../../ui/html.ts';
import { stepsOf, valueAt } from '../fields/paths.ts';
import type { SetupForm } from '../form.ts';
import { topics } from '../topics.ts';

export function destination(form: SetupForm, path: string) {
  const [part, item, field] = stepsOf(path), { listKey } = form;
  if (part === 'home' && form.sections) return topics.home.some(({ keys }) => keys.some(key => key === item)) ? path : '';
  if (part === 'rooms' && form.savedId === item && field) return path;
  if (listKey && path.startsWith(listKey + '/')) {
    const [own, ...inside] = stepsOf(path.slice(listKey.length)), settings = form.settings();
    const list = valueAt(settings, listKey), value = valueAt(settings, `${listKey}/${own}`);
    const n = Array.isArray(list) ? list.indexOf(value) : -1;
    if (n >= 0 && inside.length) return [listKey, n, ...inside].join('/');
  }
  if (part === 'films' && form.lighting && item) return path;
  return '';
}

export function jump(path: string, label: string) {
  return path ? html`<button class="row" data-do="jump" data-path=${path}>${label}</button>` : label;
}

export function reveal(root: ShadowRoot, path: string, press: (action: DOMStringMap) => void) {
  const [part, item, field] = stepsOf(path);
  const section = part === 'home' ? topics.home : part === 'rooms' ? topics.rooms : [];
  const topic = section.find(({ keys }) => keys.some(key => key === (part === 'home' ? item : field)));
  if (topic) press({ do: 'topic', topic: topic.id });
  const n = /^(?:actions|devices|home\/collections)\/(\d+)\//.exec(path)?.[1];
  if (n) press({ do: 'reveal', n });
  const scope = root.querySelector('.part:not([hidden]),.scroll:not(:has(.part))');
  if (!scope) return;
  const steps = stepsOf(path);
  let target: HTMLElement | null = null;
  while (!target && steps.length > 1) {
    const at = CSS.escape(steps.join('/'));
    target = scope.querySelector(`[name="${at}"],[data-at="${at}"]`);
    steps.pop();
  }
  target ??= scope.querySelector(`[name="${CSS.escape(field ?? '')}"]`);
  if (!target) return;
  for (let node = target.parentElement; node; node = node.parentElement) {
    if (node instanceof HTMLDetailsElement) node.open = true;
  }
  target.focus();
  target.scrollIntoView({ block: 'nearest' });
}
