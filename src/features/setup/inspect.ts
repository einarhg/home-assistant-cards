// Non-writing inspection. Neither the draft nor its modules are installed.
import { say } from '../../core/say.ts';
import { filmModules } from '../../devices/player/film.ts';
import { readHome } from '../../home/home.ts';
import type { Surroundings } from '../../home/home.ts';
import { entity } from '../../home/rules.ts';
import type { Settings } from '../../home/settings.ts';
import { mentions } from '../../home/used.ts';
import { modulesOf } from './fields/choices.ts';
import { rolesOf } from './fields/device-parts.ts';
import { differences } from './merge.ts';

export function inspectCandidate(value: unknown, around?: Surroundings, inventory?: ReadonlySet<string>, previous?: unknown) {
  const { home, problems, missing } = readHome(value, around);
  const errors = [...problems, ...missing].map(p => ({ ...p, code: 'settings' }));
  const warnings: { path: string; code: string; message: string }[] = [];
  const set = value as Settings;
  const catalog = (kind: string) => kind === 'film' ? filmModules : modulesOf(kind);
  const unknown = (kind: string, id: string) => !catalog(kind).some(m => m.id === id);
  const check = (kind: string, id: string | undefined, path: string) => {
    if (id && !set.modules?.[id] && unknown(kind, id))
      warnings.push({ path, code: 'unknown_module', message: `${kind} / ${id}` });
  };
  if (home) {
    set.home?.adapters?.forEach(({ kind, base }, i) => {
      if (base && unknown(kind, base)) errors.push({ path: `home.adapters[${i}].base`, code: 'unknown_base', message: `${base} ${say('is missing')}` });
    });
    check('film', set.films?.module, 'films.module');
    set.devices?.forEach((device, i) => {
      const path = `devices[${i}]`;
      if ('module' in device) check(device.kind, device.module, path + '.module');
      if (!('entities' in device)) return;
      const roles = rolesOf(device, set);
      for (const [key, id] of Object.entries(device.entities ?? {})) {
        const domain = roles[key]?.domain;
        if (!domain || id.startsWith(domain + '.')) continue;
        const issues: typeof problems = [];
        entity(domain).check(id, path + '.entities.' + key, issues);
        // A command would go to what can't take it. A reading of another kind has always worked, and must not keep a home from being saved.
        (/sensor$/.test(domain) ? warnings : errors).push(...issues.map(p => ({ ...p, code: 'role_domain' })));
      }
    });
    if (inventory) for (const { path, entity: id } of mentions(set)) {
      if (!inventory.has(id)) warnings.push({ path, code: 'missing_entity', message: id });
    }
  }
  return {
    home, errors, warnings, inventory: inventory ? 'checked' : 'unverified', execution: 'unverified',
    changes: previous === undefined ? undefined : differences(previous, value).map(d => ({ path: d.path, order: !!d.order })),
    actions: home?.actions.map(({ id, run, confirm }) => ({ id, run, confirm })),
    controls: home?.devices.flatMap(d => d.kind === 'other' && d.controls ? [{ id: d.id, controls: d.controls }] : []),
  };
}
