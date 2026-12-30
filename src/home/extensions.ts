// Cross-references for home-owned views and adapter contracts.
import { say } from '../core/say.ts';
import type { Code } from './diagnostics.ts';
import { entity } from './rules.ts';
import type { Problem } from './rules.ts';
import { TABS } from './settings.ts';
import type { Settings } from './settings.ts';

/** What the Home Map calls its own tabs, so no collection can have it as its ID. */
export const RESERVED: readonly string[] = [...TABS, 'open', 'media'];

export function checkExtensions(set: Settings, known: Set<string>, problems: Problem[]) {
  const problem = (code: Code, path: string, message: string) => problems.push({ path, code, message });
  const checkIds = (items: readonly { id?: string | undefined }[], path: string, reserved: readonly string[] = []) => {
    const ids = new Set(reserved);
    items.forEach(({ id }, i) => {
      if (id && ids.has(id)) problem('duplicate_id', `${path}[${i}].id`, say('{id} is used twice', { id }));
      if (id) ids.add(id);
    });
    return ids;
  };
  checkIds(set.home?.adapters ?? [], 'home.adapters');
  set.home?.adapters?.forEach((spec, i) => {
    const path = `home.adapters[${i}]`;
    checkIds(spec.roles ?? [], path + '.roles');
    checkIds(spec.parameters ?? [], path + '.parameters');
    if (!set.modules?.[spec.id]) problem('module_missing', `modules.${spec.id}`, say('is missing'));
    for (const p of spec.parameters ?? []) if (p.min !== undefined && p.max !== undefined && p.max < p.min)
      problem('out_of_range', `${path}.parameters.${p.id}`, say('expected {what}, got {value}', { what: `min ≤ ${p.max}`, value: p.min }));
  });
  const film = set.home?.adapters?.find(a => a.id === set.films?.module);
  if (film && film.kind !== 'film') problem('module_kind', 'films.module', say('expected {what}, got {value}', { what: 'film', value: film.kind }));
  set.devices?.forEach((device, i) => {
    if (!('module' in device || 'parameters' in device)) return;
    const spec = set.home?.adapters?.find(a => a.id === device.module);
    const path = `devices[${i}]`;
    if (spec && spec.kind !== device.kind)
      problem('module_kind', path + '.module', say('expected {what}, got {value}', { what: device.kind, value: spec.kind }));
    const named = 'entities' in device ? device.entities : undefined;
    for (const role of spec?.roles ?? []) {
      const value = named?.[role.id];
      const wrong: Problem[] = [];
      if (role.required || value !== undefined) entity(role.domain).check(value, `${path}.entities.${role.id}`, wrong);
      problems.push(...wrong.map((one) => ({ ...one, code: value === undefined ? 'missing' as const : 'role_domain' as const })));
    }
    if (!('parameters' in device)) return;
    checkIds(device.parameters ?? [], path + '.parameters');
    device.parameters?.forEach(({ id, value }, j) => {
      const def = spec?.parameters?.find(p => p.id === id);
      const at = `${path}.parameters[${j}]`;
      if (!def) {
        const names = spec?.parameters?.map((p) => p.id).join(', ') || '–';
        problem('unknown_parameter', `${at}.id`, `"${id}" ${say('is not a setting. Known here: {names}', { names })}`);
      } else if (value < (def.min ?? -Infinity) || value > (def.max ?? Infinity))
        problem('out_of_range', `${at}.value`, say('expected {what}, got {value}', { what: `${def.min ?? '-∞'}…${def.max ?? '∞'}`, value }));
    });
  });
  const buttons = checkIds(set.actions ?? [], 'actions');
  const collections = set.home?.collections;
  checkIds(collections ?? [], 'home.collections', RESERVED);
  collections?.forEach((group, i) => group.sections.forEach((section, n) => {
    for (const kind of ['devices', 'actions'] as const) {
      const ids = section[kind] ?? [];
      const path = `home.collections[${i}].sections[${n}].${kind}`;
      checkIds(ids.map(id => ({ id })), path);
      ids.forEach((id, j) => {
        if (!(kind === 'devices' ? known : buttons).has(id))
          problem(kind === 'devices' ? 'unknown_device' : 'unknown_action', `${path}[${j}]`, `"${id}" ${say('is missing')}`);
      });
    }
  }));
  return collections;
}
