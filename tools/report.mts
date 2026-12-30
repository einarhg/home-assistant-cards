// What Home Assistant has, and how the settings fit it. Reads only.
//
//   npm run report                 entities that are gone, lights missing on the plan, devices a card or module could show
//   npm run report -- --draft      first settings for a new home from what Home Assistant knows, into config/local, and what
//                                  to ask about them. Never replaces settings that are there

import { mkdirSync } from 'node:fs';
import { folderOf, hasHome, readSettings, sayProblems, writeSettings } from '../config/load.mts';
import { draft } from '../src/features/setup/draft.ts';
import type { SetupHass } from '../src/features/setup/inventory.ts';
import { report, reportLines } from '../src/features/setup/report.ts';
import { inspectCandidate } from '../src/features/setup/inspect.ts';
import { readHome } from '../src/home/home.ts';
import { isRecord } from '../src/home/rules.ts';
import { readSettings as readLive } from '../src/home/store.ts';
import type { Connection } from './connection.mts';
import { makeModules } from './modules.mts';
import { open } from './target.mts';

const list = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : []);
const byKey = (items: Record<string, unknown>[], key: string) => Object.fromEntries(items.map((item) => [String(item[key]), item]));

/** Home Assistant's registries and states, in the form the cards get them. */
async function readHass(ha: Connection): Promise<SetupHass & { config: { time_zone: string } }> {
  const [states, entities, devices, areas, config] = await Promise.all([
    ha.send({ type: 'get_states' }), ha.send({ type: 'config/entity_registry/list' }), ha.send({ type: 'config/device_registry/list' }),
    ha.send({ type: 'config/area_registry/list' }), ha.send({ type: 'get_config' }),
  ]);
  const shown = list(entities).filter((e) => !e.disabled_by).map((e): Record<string, unknown> => ({ ...e, hidden: !!e.hidden_by }));
  return {
    states: byKey(list(states), 'entity_id'), entities: byKey(shown, 'entity_id'), devices: byKey(list(devices), 'id'), areas: byKey(list(areas), 'area_id'),
    config: { time_zone: isRecord(config) ? String(config.time_zone) : 'UTC' },
  } as unknown as SetupHass & { config: { time_zone: string } };
}

const ha = await open();
try {
  const hass = await readHass(ha);
  if (process.argv.includes('--draft')) {
    const { settings, questions } = draft(hass);
    if (hasHome('local')) throw new Error('config/local has settings already. Move them away first');
    mkdirSync(folderOf('local'), { recursive: true });
    writeSettings('local', settings);
    console.log(`Wrote config/local/settings.json: ${Object.keys(settings.rooms).length} rooms, ${settings.devices?.length ?? 0} devices.\n\nTo ask or look at:\n${questions.map((q) => '- ' + q).join('\n')}`);
  } else {
    const live = await readLive(ha.send);
    if (process.argv.includes('--candidate')) {
      await makeModules('local');
      const value = readSettings('local');
      const around = { areas: hass.areas, timeZone: hass.config.time_zone };
      const { home: _, ...result } = inspectCandidate(value, around, new Set(Object.keys(hass.states ?? {})), live);
      console.log(JSON.stringify({ source: 'local', ...result }, null, 2));
      if (result.errors.length) process.exitCode = 1;
    } else {
    const settings = live ?? (hasHome('local') ? readSettings('local') : undefined);
    if (settings === undefined) throw new Error('this home has no settings yet: npm run report -- --draft makes a first version');
    const { home, problems } = readHome(settings, { areas: hass.areas, timeZone: hass.config.time_zone });
    if (!home) throw new Error(`the settings have mistakes:\n${sayProblems(problems)}`);
    console.log(live === undefined ? 'Settings: config/local (Home Assistant has none yet)' : 'Settings: in Home Assistant');
    for (const { title, lines } of reportLines(report(hass, settings, home, false))) console.log(`\n${title}\n${lines.map((line) => '  ' + line).join('\n')}`);
    }
  }
} catch (error) {
  console.error(`report: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
} finally {
  ha.close();
}
