// Non-writing inspection of settings: all that is wrong or doubtful with a draft, by codes that stay the same (home/diagnostics.ts), and which checks
// were made. Neither the draft nor its modules are installed, and no private code runs.

import { isMissing, stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { wattsOf } from '../../core/power.ts';
import { say } from '../../core/say.ts';
import { repeatedMeters } from '../../devices/other/flows.ts';
import { builtInFilm } from '../../devices/player/film.ts';
import { readHome } from '../../home/home.ts';
import type { Home, Surroundings } from '../../home/home.ts';
import { CODES } from '../../home/diagnostics.ts';
import type { Code } from '../../home/diagnostics.ts';
import { entity } from '../../home/rules.ts';
import type { Problem } from '../../home/rules.ts';
import type { Settings } from '../../home/settings.ts';
import { mentions } from '../../home/used.ts';
import { builtIns, rolesOf } from './descriptors.ts';
import { filmBlueprints } from './film-blueprints.ts';
import { impliedBy, impliedChanges } from './implied.ts';
import { differences } from './merge.ts';

/** `fix`: what to do about it, in English for whoever repairs it. */
export interface Diagnostic extends Problem { severity: 'error' | 'warning'; fix: string }
/** `unverified`: nobody looked, because something was missing for it or another check failed first. It says nothing about the settings. */
export type Outcome = 'passed' | 'failed' | 'unverified';

export const diagnosed = (severity: Diagnostic['severity'], problems: readonly Problem[]): Diagnostic[] =>
  problems.map((one) => ({ ...one, severity, fix: CODES[one.code] }));

/** What only shows once the home as a whole is known: modules that are nowhere, and entities of the wrong kind for what they are for. */
function lookInside(set: Settings) {
  const errors: Problem[] = [], warnings: Problem[] = [];
  const isKnown = (kind: string, id: string) => builtIns(kind).some((module) => module.id === id);
  const moduleIsThere = (kind: string, id: string | undefined, path: string) => {
    if (id && !set.modules?.[id] && !isKnown(kind, id)) warnings.push({ path, code: 'unknown_module', message: `${kind} / ${id}` });
  };
  set.home?.adapters?.forEach(({ kind, base }, i) => {
    if (base && !isKnown(kind, base)) errors.push({ path: `home.adapters[${i}].base`, code: 'unknown_base', message: `${base} ${say('is missing')}` });
  });
  moduleIsThere('film', set.films?.module, 'films.module');
  for (const [path, { entity: id }] of repeatedMeters(set.devices ?? [])) {
    warnings.push({ path, code: 'duplicate_meter', message: say('{id} is used twice', { id }) });
  }
  set.devices?.forEach((device, i) => {
    const path = `devices[${i}]`;
    if ('module' in device) moduleIsThere(device.kind, device.module, path + '.module');
    if (!('entities' in device)) return;
    const roles = rolesOf(device, set);
    for (const [key, id] of Object.entries(device.entities ?? {})) {
      const domain = roles[key]?.domain;
      if (!domain || id.startsWith(domain + '.')) continue;
      const issues: Problem[] = [];
      entity(domain).check(id, path + '.entities.' + key, issues);
      // A command would go to what can't take it. A reading of another kind has always worked, and must not keep a home from being saved.
      (/sensor$/.test(domain) ? warnings : errors).push(...issues.map((p) => ({ ...p, code: 'role_domain' as const })));
    }
  });
  return { errors, warnings };
}

/** What Home Assistant has now: whether each entity is there and answers, and whether a power is one. */
function lookAround(set: Settings, hass: HassStates): Problem[] {
  const named = mentions(set).flatMap(({ path, entity: id }): Problem[] => {
    if (!stateObj(hass, id)) return [{ path, code: 'missing_entity', message: id }];
    return stateOf(hass, id) === 'unavailable' ? [{ path, code: 'unavailable_entity', message: id }] : [];
  });
  const powers = (set.devices ?? []).flatMap((device, i): { path: string; id: string }[] => {
    if (device.kind === 'heater' && device.power) return [{ path: `devices[${i}].power`, id: device.power }];
    return device.kind === 'appliance' && device.running_watts ? [{ path: `devices[${i}].entity`, id: device.entity }] : [];
  });
  return [...named, ...powers.filter(({ id }) => !isMissing(stateOf(hass, id)) && wattsOf(hass, id) === null)
    .map(({ path, id }): Problem => ({ path, code: 'power_unit', message: id }))];
}

const targetsOf = (home: Home | undefined) => ({
  actions: home?.actions.map(({ id, run, confirm }) => ({ id, run, confirm })),
  controls: home?.devices.flatMap((d) => (d.kind === 'other' && d.controls ? [{ id: d.id, controls: d.controls }] : [])),
});

/** `hass`: the states of Home Assistant, if they are known. `previous`: the settings that these would replace. */
export function inspectCandidate(value: unknown, around?: Surroundings, hass?: HassStates, previous?: unknown) {
  const { home, problems, missing, further } = readHome(value, around);
  const set = value as Settings, inside = home && lookInside(set), nearby = home && hass ? lookAround(set, hass) : [];
  const resolve = (id: string | undefined) => id && set.modules?.[id] ? undefined : builtInFilm(id);
  const errors = diagnosed('error', [...problems, ...missing, ...inside?.errors ?? []]);
  const warnings = diagnosed('warning', [...inside?.warnings ?? [], ...nearby]);
  const has = (...codes: Code[]) => [...errors, ...warnings].some(({ code }) => codes.includes(code));
  const outcome = (looked: unknown, failed: boolean): Outcome => (!looked ? 'unverified' : failed ? 'failed' : 'passed');
  return {
    home, errors, warnings,
    checks: {
      fields: outcome(true, !further),
      references: outcome(further, further && problems.length > 0),
      areas: outcome(further && around?.areas, missing.length > 0),
      modules: outcome(home, has('unknown_module', 'unknown_base')),
      roles: outcome(home, has('role_domain')),
      entities: outcome(home && hass, has('missing_entity')),
      availability: outcome(home && hass, has('unavailable_entity')),
      units: outcome(home && hass, has('power_unit')),
      // Private code only runs where the cards do.
      ...(home?.films?.script && { filmBlueprints: outcome(resolve(home.films.module), false) }),
      execution: outcome(false, false),
    },
    inventory: hass ? 'checked' : 'unverified', execution: 'unverified',
    /** What the settings leave open, and what that makes of it. */
    defaults: home && impliedBy(set, home),
    changes: previous === undefined ? undefined : differences(previous, value).map((d) => ({ path: d.path, order: !!d.order })),
    defaultChanges: previous === undefined ? undefined : impliedChanges(previous, value, around),
    ...targetsOf(home),
    /** What to fill into the blueprints for films. */
    blueprints: home && filmBlueprints(home, hass, resolve),
  };
}
