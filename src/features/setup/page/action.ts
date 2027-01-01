// Decode the settings page's buttons before closing a dialog, staging a draft or changing navigation.
import { entity, id } from '../../../home/rules.ts';
import type { Problem } from '../../../home/rules.ts';
import { ADDS } from './add.ts';

const pages = ['rooms', 'room', 'order', 'devices', 'buttons', 'collections', 'home', 'films', 'background',
  'replace', 'ignored', 'plan', 'draft', 'edit', 'texts', 'dashboard'] as const;
const destinations = ['overview', 'search', 'request', 'menu'] as const;
const buttons = ['create', 'hide-create', 'review', 'resume', 'apply', 'done', 'clear-query', 'undo', 'ask',
  'make', 'unmake', 'unmake-yes', 'unmake-no', 'copy-card', 'add', 'module', 'parent', 'back', 'shut',
  'directory', 'cancel', 'keep', 'discard', 'copy', 'save'] as const;

export type Action =
  | { kind: 'visit'; a: typeof destinations[number] }
  | { kind: 'launch'; a: typeof pages[number]; first: readonly DOMStringMap[] }
  | { kind: 'button'; a: typeof buttons[number] }
  | { kind: 'index'; a: 'level' | 'copy-setup' | 'revert'; index: number }
  | { kind: 'view'; a: 'view'; list: boolean }
  | { kind: 'link'; a: 'link'; room: string; lights: string[]; linked: boolean }
  | { kind: 'merge'; a: 'merge'; keep: 'mine' | 'theirs' | undefined };

function indexOf(value: string | undefined) {
  if (value && /^(0|[1-9]\d*)$/.test(value) && Number.isSafeInteger(Number(value))) return Number(value);
  return undefined;
}

export function pageAction(input: DOMStringMap): Action | undefined {
  const visiting = input.a === 'visit';
  const task = visiting ? input.task : input.a;
  if (!task) return;
  const added = visiting && Object.prototype.hasOwnProperty.call(ADDS, task) ? ADDS[task] : undefined;
  const a = added?.page ?? (task === 'draw' ? 'plan' : task);
  const destination = destinations.find(name => name === a);
  if (destination) return { kind: 'visit', a: destination };
  const page = pages.find(name => name === a);
  const errors: Problem[] = [];
  if (page) {
    if (input.room) id.check(input.room, 'room', errors);
    if (input.entity) entity().check(input.entity, 'entity', errors);
    if (errors.length || input.n && indexOf(input.n) === undefined || input.level && indexOf(input.level) === undefined) return;
    return { kind: 'launch', a: page, first: added?.first ?? [] };
  }
  if (visiting && a !== 'copy') return;
  if (a === 'level' || a === 'copy-setup' || a === 'revert') {
    const index = indexOf(a === 'level' ? input.level : input.n);
    return index === undefined ? undefined : { kind: 'index', a, index };
  }
  if (a === 'merge') {
    const { keep } = input;
    if (keep === undefined || keep === 'mine' || keep === 'theirs') return { kind: 'merge', a, keep };
    return;
  }
  if (a === 'view' && (input.list === 'true' || input.list === 'false')) return { kind: 'view', a, list: input.list === 'true' };
  if (a === 'link' && input.id && input.lights && (input.linked === 'true' || input.linked === 'false')) {
    const lights = input.lights.split(',');
    id.check(input.id, 'room', errors);
    for (const light of lights) entity('light', 'switch').check(light, 'lights', errors);
    if (!errors.length) return { kind: 'link', a, room: input.id, lights, linked: input.linked === 'true' };
  }
  const button = buttons.find(name => name === a);
  return button && { kind: 'button', a: button };
}
