// The settings on their way into the editor and out of it. There the code of the private modules is apart from the rest.

import type { HassRegistry, HassStates } from '../../../core/ha.ts';
import { say } from '../../../core/say.ts';
import { inspectCandidate } from '../inspect.ts';
import { print } from '../../../home/print.ts';
import { isRecord } from '../../../home/rules.ts';
import type { Problem } from '../../../home/rules.ts';
import type { SettingsHass } from '../../../home/store.ts';

type Hass = HassRegistry & HassStates & SettingsHass;

/** The text for the editor, and the code of each module. */
export function apart(settings: unknown) {
  const { modules, ...rest } = isRecord(settings) ? settings : {};
  const codes = Object.fromEntries(Object.entries(isRecord(modules) ? modules : {}).map(([id, code]) => [id, String(code)]));
  return { codes, text: print(isRecord(modules) ? rest : settings) };
}

/** What `source` gives, with the modules from their boxes, and what is wrong with it. An empty box is a module less. */
export function together(source: () => unknown, codes: Record<string, string>, hass: Hass | undefined):
{ settings?: unknown; problems: Problem[] } {
  try {
    const settings = source();
    if (isRecord(settings) && Object.keys(codes).length && (settings.modules === undefined || isRecord(settings.modules))) {
      const all = Object.entries({ ...settings.modules, ...codes }).filter(([, code]) => typeof code !== 'string' || code.trim());
      delete settings.modules;
      if (all.length) settings.modules = Object.fromEntries(all);
    }
    const { errors } = inspectCandidate(settings, { areas: hass?.areas, timeZone: hass?.config?.time_zone });
    return { settings, problems: errors.map(({ path, message }) => ({ path, message })) };
  } catch (error) {
    return { problems: [{ path: '', message: say('isn’t JSON: {why}', { why: error instanceof Error ? error.message : String(error) }) }] };
  }
}
