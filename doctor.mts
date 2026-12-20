// Read-only profile and dashboard audit. Only report identifiers, never state attributes.
import { existsSync, readFileSync } from 'node:fs';
import { connect } from './deploy-connection.mts';
import { loadHome, profilePath, selected } from './config/load.mts';
import type { HassState } from './src/shared/ha.ts';

const { home, rooms, devices, plan } = loadHome(selected);
const path = profilePath(selected) + 'deploy.json';
const settings = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : {};
const url = process.env.HA_URL || settings.url;
if (!url || !process.env.HA_TOKEN) throw Error('Set HA_TOKEN and HA_URL or a profile deploy URL');
const api = await connect(url, process.env.HA_TOKEN);
let issues = 0;
function warn(message: string) { issues++; console.warn(message); }
try {
  const states = await api.send({type:'get_states'}) as Required<HassState>[];
  const byId = new Map(states.map(s => [s.entity_id, s]));
  const fixtures = Object.values(plan.rooms).flatMap(r => r.fixtures ?? []);
  const targets = fixtures.flatMap(f => f.ids);
  const ids = new Set<string>();
  function collect(value: unknown) {
    if (typeof value === 'string' && /^[a-z_]+\.[a-z0-9_]+$/.test(value)) ids.add(value);
    if (value && typeof value === 'object') for (const [key, item] of Object.entries(value))
      if (!['roomCommand','labels','entry','name','icon'].includes(key)) collect(item);
  }
  collect([devices, rooms, home.actions, home.scenes, targets]);
  for (const id of ids) {
    const state = byId.get(id);
    if (!state) warn('Missing ' + id);
    else if (state.state === 'unavailable') console.log('Unavailable ' + id);
  }
  function members(id: string) {
    const list = byId.get(id)?.attributes?.entity_id;
    return Array.isArray(list) ? list.map(String) : [id];
  }
  const lights = new Set(home.roomOrder.flatMap(key => {
    const room = rooms[key]!;
    return [room.light!, ...(room.extra ?? [])].flatMap(members);
  }));
  const mapped = new Set(targets.flatMap(members));
  for (const id of new Set([...lights, ...mapped])) {
    if (!lights.has(id) || !mapped.has(id)) warn((lights.has(id) ? 'Lights only ' : 'Map only ') + id);
    const modes = byId.get(id)?.attributes?.supported_color_modes;
    if (Array.isArray(modes) && modes.length === 1 && modes[0] === 'onoff') console.log('On/off only ' + id);
  }
  const resources = await api.send({type:'lovelace/resources'}) as {url:string,type:string}[];
  const versions: Record<string, string> = JSON.parse(readFileSync('dist/versions.json','utf8'));
  for (const [name, address] of Object.entries(versions)) {
    const matches = resources.filter(r => r.url.split('?')[0] === address.split('?')[0]);
    if (!matches.length && settings.fancy === false && name === 'fancy-cards.js') continue;
    if (matches.length !== 1 || matches[0]?.url !== address || matches[0]?.type !== 'module') warn('Check resource ' + name);
  }
  const dashboards = await api.send({type:'lovelace/dashboards/list'}) as {url_path:string}[];
  const paths = new Set<string>();
  for (const {url_path} of dashboards) {
    try {
      const config = await api.send({type:'lovelace/config',url_path}) as {views?:{path?:string}[]};
      for (const view of config.views ?? []) paths.add('/' + url_path + '/' + view.path);
      const types = JSON.stringify(config).match(/custom:(?:[a-z-]+-panel|fancy-[a-z]+)-card/g);
      if (types) console.log(url_path, ...new Set(types));
    } catch { warn('Cannot inspect ' + url_path); }
  }
  for (const path of [home.vacuum_path,...Object.values(home.wallPaths ?? {})])
    if (path && !paths.has(path)) warn('Check dashboard path ' + path);
  console.log(ids.size, 'configured entities checked,', issues, 'items to review');
} finally { api.close(); }
