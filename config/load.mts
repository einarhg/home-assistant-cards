// Read profiles only at build time. Local deployment settings never enter the bundles.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { devicesConfig, homeConfig, planConfig, roomsConfig } from '../src/shared/profile-schema.ts';
import type { ProfileLayers } from '../src/shared/profile-schema.ts';
import type { CompiledHome } from '../src/shared/profile-types.ts';
import { isDashboardPath } from '../src/shared/text.ts';

export const selected = process.env.CARDS_HOME || (existsSync(new URL('./local/home.json', import.meta.url)) ? 'local' : 'example');

export function profilePath(name: string) {
  if (!/^[a-z0-9][a-z0-9_-]*$/i.test(name)) throw new Error('Invalid CARDS_HOME profile name');
  return fileURLToPath(new URL('./' + name + '/', import.meta.url));
}

export function loadHome(name: string) {
  const dir = profilePath(name);
  const json = (file: string): unknown => JSON.parse(readFileSync(dir + file + '.json', 'utf8'));
  const home = json('home');
  const devices = json('devices');
  const rooms = json('rooms');
  const plan = json('floorplan');
  const svg = readFileSync(dir + 'floorplan.svg', 'utf8');
  // The drawing is trusted local artwork. Use named groups, one per line of the outer SVG.
  const layers: ProfileLayers = {};
  for (const row of svg.split(/(?=^<g data-layer=)/m)) {
    const match = row.match(/^<g data-layer="(\w+)">([\s\S]*)<\/g>\s*(?:<\/svg>)?\s*$/);
    if (match) layers[match[1]!] = match[2]!;
  }
  if (!Object.keys(layers).length) {
    const body = svg.match(/<svg\b[^>]*>([\s\S]*)<\/svg>/);
    if (!body) throw new Error('Invalid floorplan.svg');
    layers.furniture = body[1]!;
  }
  return compileHome({ home, devices, rooms, plan, layers });
}

interface ProfileInput {
  home: unknown;
  devices: unknown;
  rooms: unknown;
  plan: unknown;
  layers: ProfileLayers;
}

function check(ok: unknown, field: string): asserts ok {
  if (!ok) throw new Error('Invalid home profile field ' + field);
}

export function compileHome({ home, devices, rooms, plan, layers }: ProfileInput): CompiledHome {
  const numbers = (p: unknown, n: number) => Array.isArray(p) && p.length === n && p.every(Number.isFinite);
  check(!/"(?:password|access_token|refresh_token|ha_token|api_key|client_secret)"\s*:/i.test(
    JSON.stringify({ home, devices, rooms, plan })), 'credentials are forbidden in public card data');
  check(homeConfig(home), 'home');
  check(devicesConfig(devices), 'devices');
  check(roomsConfig(rooms), 'rooms');
  check(planConfig(plan), 'floorplan');
  const known = (key: string) => Object.hasOwn(rooms, key);
  for (const path of Object.values(home.wallPaths ?? {})) check(isDashboardPath(path), 'wallPaths');
  check(known(home.mainRoom), 'mainRoom');
  check(!home.outside || known(home.outside), 'outside');
  new Intl.DateTimeFormat('en', { timeZone: home.time_zone });
  const order = home.roomOrder ?? Object.keys(rooms).filter((id) => rooms[id]?.light);
  for (const id of order) check(known(id) && rooms[id]?.light, 'roomOrder.' + id + '.light');
  for (const [id, room] of Object.entries(rooms)) {
    check(/^[a-z][\w-]*$/.test(id) && room.name && !room.id, 'rooms.' + id);
    for (const key of ['temp', 'humidity', 'light', 'climate'] as const) {
      const entity = room[key];
      if (entity) check(/^[a-z_]+\.[a-z0-9_]+$/.test(entity), id + '.' + key);
    }
  }
  const { view, rooms: shapes } = plan;
  const cell = plan.cell ?? 8;
  check(numbers([view.x, view.y, view.w, view.h], 4) && view.w > 0 && view.h > 0, 'view');
  check(Number.isFinite(plan.north ?? 0) && (plan.unitsPerMetre ?? 85) > 0, 'floorplan scale and north');
  check(Number.isFinite(cell) && cell > 0 && Math.ceil(view.w / cell) * Math.ceil(view.h / cell) <= 500000, 'cell');
  check(!plan.frontDoor || plan.doors?.some((door) => door.id === plan.frontDoor), 'frontDoor');
  check(Object.keys(shapes).length, 'floorplan.rooms');
  for (const [key, id] of Object.entries(plan.roles ?? {})) check(Object.hasOwn(shapes, id), 'roles.' + key);
  for (const id of plan.open ?? []) check(Object.hasOwn(shapes, id), 'open.' + id);
  for (const [id, shape] of Object.entries(shapes)) {
    check(known(id) && !shape.id && numbers(shape.chip, 2), 'floorplan.rooms.' + id);
    if (shape.climateColorFrom) check(Object.hasOwn(shapes, shape.climateColorFrom), 'climateColorFrom.' + id);
    check(shape.poly?.length >= 3 && shape.poly.every((p) => numbers(p, 2)), id + '.poly');
    for (const f of shape.fixtures ?? []) {
      check(f.ids?.length && f.ids.every((entity) => /^(light|switch)\.[a-z0-9_]+$/.test(entity)) &&
        numbers([f.x, f.y], 2), id + '.fixtures.' + f.name);
    }
  }
  for (const key of ['outer', 'inner', 'windows', 'rail'] as const) {
    check(/^[\d\sMHV.,-]*$/.test(plan.walls[key] ?? ''), 'walls.' + key);
  }
  if (plan.vacuum?.transform) check(numbers(plan.vacuum.transform, 6), 'vacuum.transform');
  const history = (home.history ?? []).map(({ room, name, color }) => {
    check(rooms[room]?.temp, 'history.' + room);
    return { entity: rooms[room].temp, name: name || rooms[room].name, ...(color !== undefined && { color }) };
  });
  const actions = home.actions ?? [];
  for (const a of actions) check(/^script\.[a-z0-9_]+$/.test(a.script), 'actions.' + a.name);
  const script = (id: string) => actions.find((a) => a.id === id)?.script;
  const features: CompiledHome['home']['features'] = {
    music: !!devices.player, laundry: !!devices.washer, vacuum: !!devices.vacuum,
    security: !!(devices.lock || devices.door || devices.smoke || devices.curtains?.length), weather: !!devices.weather, history: !!history.length,
    climate: order.some((id) => rooms[id]?.climate), hotTub: !!devices.hot_tub,
    shower: !!plan.roles?.shower, ...home.features,
  };
  for (const [flag, entity] of Object.entries({ music: devices.player, vacuum: devices.vacuum?.vacuum,
    laundry: devices.washer?.op, security: devices.lock || devices.door || devices.smoke || devices.curtains?.length, weather: devices.weather, history: history.length })) {
    check(!features[flag] || entity, 'features.' + flag);
  }
  const command = devices.vacuum?.roomCommand;
  if (command) check(/^[a-z_]+\.[a-z_]+$/.test(command.service), 'vacuum.roomCommand.service');
  if (plan.vacuum?.rooms && features.vacuum) check(command, 'vacuum.roomCommand');
  for (const id of Object.keys(plan.vacuum?.rooms ?? {})) check(known(id), 'vacuum.rooms.' + id);
  for (const [key, point] of Object.entries(plan.badges ?? {})) check(numbers(point, 2), 'badges.' + key);
  for (const [key, id] of Object.entries(devices)) {
    if (typeof id === 'string' && key !== 'music_library') check(/^[a-z_]+\.[a-z0-9_]+$/.test(id), 'devices.' + key);
  }
  for (const id of Object.keys(devices.speakers ?? {})) check(/^media_player\.[a-z0-9_]+$/.test(id), 'devices.speakers.' + id);
  if (devices.washer && features.laundry) {
    for (const key of ['powerSwitch', 'program', 'start', 'pause', 'abort'] as const) check(devices.washer[key], 'washer.' + key);
  }
  const labels = { outside: 'Outside', entry: 'Front door', night: 'Goodnight', downstairs: 'Open door', doorAction: 'Open door', doorMessage: 'Opening door', ...home.labels };
  const d: CompiledHome['devices'] = {
    sun: 'sun.sun', curtains: [], tv: [], ...devices,
    washer: devices.washer && { errors: [], ...devices.washer },
    goodnight: script('goodnight'), downstairs: script('downstairs'),
  };
  if (!features.vacuum) delete d.vacuum;
  if (!features.laundry) { delete d.washer; delete d.laundry; }
  if (!features.music) delete d.player;
  if (!features.security) { delete d.door; delete d.lock; d.curtains = []; }
  if (!features.weather) delete d.weather;
  if (!features.hotTub) { delete d.hot_tub; delete d.hot_tub_power; }
  return {
    home: { ...home, actions, history, roomOrder: order, labels, features },
    devices: d, rooms, layers,
    plan: { badges: {}, roles: {}, doors: [], curtains: [], vacuum: {}, open: [], unitsPerMetre: 85, ...plan, cell },
  };
}
