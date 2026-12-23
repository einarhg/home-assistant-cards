import type { HassStates } from '../../core/ha.ts';
import type { MapConfig, MapFixture, MapRoom } from './config.ts';
import type { Point } from '../../features/floorplan/geometry.ts';
import type { fixtureState } from '../../devices/light/lights.ts';
// The room sheet as HTML: its head (name, temperature, someone here), and its sections (thermostat,
// lights, cleaning, scenes, and the door, curtains, hot tub or washer for the rooms that have them).

import { attrOf, canLock, stateObj, stateOf, stateText } from '../../core/ha.ts';
import { levelBarHtml } from '../../ui/level-bar.ts';
import { brightnessTargets } from '../../devices/light/lights.ts';
import { oneDecimal } from '../../core/num.ts';
import { u } from '../../ui/styles.ts';
import { cap, esc } from '../../core/text.ts';
import { inPolygon } from '../../features/floorplan/geometry.ts';
import { vacuumBusy } from '../../devices/vacuum/vacuum.ts';

const kv = (icon: string, label: string, right: string) => `<div class="kv"><div class="k"><ha-icon icon="${icon}"></ha-icon>${label}</div>${right}</div>`;

/** The head. x: { temp: { t, hu }, washer (text), occupied } */
export function sheetHeadHtml(room: MapRoom, ri: number, x: { lights: { anyOn: boolean; ids: string[] }; temp: { t: number | null; hu: number | null }; washer: string; occupied: boolean }) {
  const nFx = (room.fixtures || []).length;
  const sub = x.temp.t != null ? `${oneDecimal(x.temp.t)}°${x.temp.hu != null ? ` · ${Math.round(x.temp.hu)}%` : ''}` : room.laundry ? esc(x.washer) : `${nFx} light${nFx === 1 ? '' : 's'}`;
  const power = x.lights.ids.length
    ? `<button class="rb room-power" aria-label="Toggle ${esc(room.name)} lights" aria-pressed="${x.lights.anyOn}" ${x.lights.anyOn ? `data-roff="${ri}"` : 'data-act="roompower"'}><ha-icon icon="mdi:power"></ha-icon></button>`
    : '';
  return `<div class="ttl">${esc(room.name)}<div class="sub">${sub}${x.occupied ? ' · Occupied' : ''}</div></div>${power}<button class="x" data-act="close" aria-label="Close"><ha-icon icon="mdi:close"></ha-icon></button>`;
}

/** "Clean this room": send the vacuum there, or home when it is cleaning there (its point is in the room). */
function cleanSection(hass: HassStates | undefined, c: MapConfig, room: MapRoom, vacuumPoint: Point | null | undefined) {
  const id = (c.vac_rooms || {})[room.id];
  if (id == null) return '';
  const vs = stateObj(hass, c.vacuum);
  const ss = stateObj(hass, c.vacuum_status);
  const busy = vacuumBusy(vs ? vs.state : '', ss ? String(ss.state) : '');
  const here = busy && !!vacuumPoint && inPolygon(vacuumPoint, room.poly);
  return `<button class="pill clean ${here ? 'on' : 'go'}" data-act="${here ? 'vacreturn' : 'cleanroom'}" data-id="${id}" data-n="${esc(room.name)}"><ha-icon icon="mdi:robot-vacuum"></ha-icon>${here ? 'Send vacuum home' : 'Vacuum this room'}</button>`;
}

function sceneButtons(hass: HassStates | undefined, c: MapConfig, room: MapRoom) {
  if (!room.scenes) return '';
  const prefix = `scene.${room.scenes}_`;
  const scenes = Object.keys(hass?.states ?? {}).filter(id => id.startsWith(prefix) && !id.endsWith('_off')).sort();
  if (!scenes.length) return '';
  const preferred = c.preferred_scenes.filter(s => scenes.includes(s.entity));
  const buttons = [...new Set([...preferred.map(s => s.entity), ...scenes])].map(id => {
    const label = preferred.find(s => s.entity === id)?.name ?? cap(id.slice(prefix.length).replace(/_[0-9]+$/, '').replace(/_/g, ' '));
    return `<button class="pill" data-act="scene" data-e="${esc(id)}">${esc(label)}</button>`;
  });
  const more = buttons.length > 2
    ? `<details><summary class="pill" aria-label="More scenes">+${buttons.length - 2}</summary><div class="scn">${buttons.slice(2).join('')}</div></details>`
    : '';
  return `<div class="scn" role="group" aria-label="Scenes">${buttons.slice(0, 2).join('')}${more}</div>`;
}

/**
 * The sections. x: { fixtureState(f), heating (thermostat heating), target (one just set, or null),
 * vacuumPoint, washer (text) }
 */
export function sheetBodyHtml(hass: HassStates | undefined, c: MapConfig, room: MapRoom, ri: number, x: {
  fixtureState(fixture: MapFixture): ReturnType<typeof fixtureState>;
  heating: boolean;
  target: number | null;
  vacuumPoint?: Point | null;
  washer: string;
}) {
  let climateBlock = '';
  if (room.climate && stateObj(hass, room.climate)) {
    const current = parseFloat(String(attrOf(hass, room.climate, 'current_temperature')));
    const target = x.target != null ? x.target : parseFloat(String(attrOf(hass, room.climate, 'temperature')));
    const mode = stateOf(hass, room.climate);
    const rawModes = attrOf(hass, room.climate, 'hvac_modes');
    const modes = Array.isArray(rawModes) ? rawModes.filter((mode: unknown): mode is string => typeof mode === 'string' && ['off', 'heat', 'auto'].includes(mode)) : [];
    const modeButtons = modes.map((m) => `<button class="pill ${m === mode ? (m === 'heat' ? 'warn' : 'on') : ''}" data-act="mode" data-m="${esc(m)}">${esc(cap(m))}</button>`).join('');
    const climate = c.heating
      ? '<div class="sec" data-shortcut="climate"><button class="h" aria-label="Open heating by room">Climate <ha-icon icon="mdi:arrow-top-right"></ha-icon></button>'
      : '<div class="sec"><div class="h">Climate</div>';
    climateBlock = `${climate}<div class="clim ${x.heating ? 'heat' : ''}"><div><div class="big">${Number.isFinite(current) ? oneDecimal(current) : '–'}<small>°C</small></div><div class="st"><ha-icon icon="mdi:radiator"></ha-icon>${x.heating ? 'Heating' : mode === 'off' ? 'Off' : ['unknown', 'unavailable'].includes(mode) ? 'Offline' : 'Idle'}</div></div><div class="tgt"><button class="rb" data-act="temp" data-d="-1" aria-label="Lower"><ha-icon icon="mdi:minus"></ha-icon></button><div class="val" id="tgt-v">${Number.isFinite(target) ? `${oneDecimal(target)}°` : '–'}</div><button class="rb" data-act="temp" data-d="1" aria-label="Higher"><ha-icon icon="mdi:plus"></ha-icon></button></div></div>${modes.length > 1 ? `<div class="btns" style="margin-top:${u(1.2)}">${modeButtons}</div>` : ''}</div>`;
  }
  let body = cleanSection(hass, c, room, x.vacuumPoint) + sceneButtons(hass, c, room);
  if (c.movie && room.id === c.movie_room) {
    body += '<button class="sec movie-link" data-shortcut="movie"><ha-icon icon="mdi:movie-open-outline"></ha-icon>Movie night</button>';
  }
  if ((room.fixtures || []).length) {
    const rows = room.fixtures
      .map((f, fi) => {
        const key = `${ri}-${fi}`;
        const q = x.fixtureState(f);
        const note = q.na ? 'Offline' : q.on ? (f.ids.length > 1 && q.n < q.of ? `${q.n} of ${q.of} on` : '') : 'Off';
        if (f.hide_na && q.na) return '';
        if (!q.na && !brightnessTargets(hass, f.ids).length) {
          return kv(esc(f.icon || 'mdi:lightbulb'), esc(f.name),
            `<button class="pill${q.on ? ' on' : ''}" data-act="tg" data-k="${key}" aria-label="Toggle ${esc(f.name)}">${q.on ? 'On' : 'Off'}</button>`);
        }
        // the shared level bar; its icon well is the fixture's on/off button
        return levelBarHtml({
          level: q.on ? q.pct : 0,
          rgb: q.rgb,
          on: q.on,
          name: f.name,
          label: `${f.name} brightness`,
          note: q.on && note ? esc(note) : '',
          value: q.on ? `${q.pct}%` : note,
          attrs: q.na ? 'inert' : `data-bar="${key}"`,
          iconHtml: `<button class="lvb-i tg" data-act="tg" data-k="${key}" aria-label="Toggle ${esc(f.name)}"><ha-icon icon="${esc(f.icon || 'mdi:lightbulb')}"></ha-icon></button>`,
        });
      })
      .join('');
    if (rows) body += `<div class="sec fixtures">${rows}</div>`;
  }
  body += climateBlock;
  if (room.entrance) {
    const lock = stateOf(hass, c.lock);
    const door = stateOf(hass, c.door);
    const lockButton = canLock(lock)
      ? `<button class="pill" data-act="lock" data-e="${esc(c.lock)}">Lock</button>` : '';
    body += `<div class="sec"><div class="h">Door</div>${kv(
      lock === 'locked' ? 'mdi:lock' : 'mdi:lock-open-variant',
      `${esc(c.labels.entry)} · ${esc(stateText(lock))}`,
      `<div class="btns">${lockButton}<button class="pill" data-act="more" data-e="${esc(c.lock)}">More</button></div>`,
    )}${kv(door === 'on' ? 'mdi:door-open' : door === 'off' ? 'mdi:door-closed' : 'mdi:help-circle', door === 'on' ? 'Door is open' : door === 'off' ? 'Door is closed' : 'Door sensor offline', '')}</div>`;
  }
  if (room.curtains && (c.curtains || []).length) {
    const curtains = c.curtains
      .map((id, i) => {
        let pos = parseFloat(String(attrOf(hass, id, 'current_position')));
        if (!Number.isFinite(pos)) pos = stateOf(hass, id) === 'closed' ? 0 : 100;
        return kv(
          'mdi:curtains',
          `${i ? 'Right' : 'Left'} <span class="mini" style="--p:${pos}%"><i></i></span>`,
          `<div class="btns"><button class="pill" data-act="svc" data-s="cover.open_cover" data-e="${esc(id)}"><ha-icon icon="mdi:arrow-expand-horizontal"></ha-icon></button><button class="pill" data-act="svc" data-s="cover.stop_cover" data-e="${esc(id)}"><ha-icon icon="mdi:pause"></ha-icon></button><button class="pill" data-act="svc" data-s="cover.close_cover" data-e="${esc(id)}"><ha-icon icon="mdi:arrow-collapse-horizontal"></ha-icon></button></div>`,
        );
      })
      .join('');
    body += `<div class="sec"><div class="h">Curtains</div>${curtains}</div>`;
  }
  if (room.hotTub) {
    const tubOn = stateOf(hass, c.hot_tub) === 'on';
    body += `<div class="sec"><div class="h">Outside</div>${kv('mdi:hot-tub', 'Hot tub', `<div class="btns"><button class="pill ${tubOn ? 'warn' : ''}" data-act="more" data-e="${esc(c.hot_tub)}">${tubOn ? 'On' : 'Off'}</button></div>`)}</div>`;
  }
  if (room.laundry) {
    body += `<div class="sec"><div class="h">Washer</div>${kv('mdi:washing-machine', esc(x.washer), `<div class="btns"><button class="pill" data-act="more" data-e="${esc(c.washer)}">Details</button></div>`)}</div>`;
  }
  return body;
}
