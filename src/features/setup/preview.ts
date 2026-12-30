// Pictures of settings use the Home Map's drawing, with a local copy of just the states that should look different.
import { stateObj } from '../../core/ha.ts';
import { say, sayCount } from '../../core/say.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { lampsIn, lightRow } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { readHome } from '../../home/home.ts';
import type { Floor, Home, MapRoom } from '../../home/home.ts';
import type { Settings } from '../../home/settings.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { EDGE, SKY, SOFT, TYPE, WELL } from '../../ui/styles.ts';
import type { SetupHass } from './inventory.ts';

export interface Picture {
  home: Home;
  floor: Floor;
  hass: SetupHass & { config?: { latitude?: number; longitude?: number; time_zone?: string } };
  room?: MapRoom | undefined;
  open?: (room: string) => void;
  toggle?: ((lights: string) => void) | undefined;
  linked?: Set<string>;
  /** Something on it is being dragged. The light stays as it is until that ends: working it out for each step is slow. */
  moving?: boolean;
}

export const pictureHtml = (picture: Picture) => html`<home-plan-preview .picture=${picture}></home-plan-preview>`;

function levels(hass: SetupHass, groups: { lights: readonly string[]; pct: number }[]) {
  const states = { ...hass.states };
  for (const { lights, pct } of groups) {
    for (const id of [...lights, ...lightMembers(hass, lights)]) {
      const attributes = { ...stateObj(hass, id)?.attributes, brightness: Math.round(255 * pct / 100) };
      states[id] = { state: pct ? 'on' : 'off', attributes };
    }
  }
  return { ...hass, states };
}

function place(home: Home, id?: string) {
  const floor = home.floors.find(f => f.rooms.some(room => room.id === id));
  const room = floor?.rooms.find(room => room.id === id);
  return { floor, room };
}

export function roomPicture(home: Home, hass: SetupHass, row: LightRow, off: boolean, toggle?: Picture['toggle']) {
  const { floor, room } = place(home, row.id);
  const groups = lampsIn(row).map(lamp => ({ lights: lamp.lights, pct: off && row.lamps.includes(lamp) ? 0 : 100 }));
  const linked = new Set(row.lamps.map(lamp => lamp.lights.join()));
  const caption = !off ? say('All lights on') : !row.lamps.length ? say('No room switch') :
    !row.apart.length ? say('All lights off') : row.apart.length === 1 ? say('{name} stays on', { name: row.apart[0]!.name })
      : sayCount(row.apart.length, '{n} light stays on|{n} lights stay on');
  return html`${floor && room?.lamps.length ? pictureHtml({ home, floor, room, hass: levels(hass, groups), linked, toggle }) : ''}
    <div class="effect" role="status">${caption}</div>`;
}

export function powerPreview(settings: Settings, hass: SetupHass, row: LightRow, off: boolean, toggle: NonNullable<Picture['toggle']>) {
  const { home } = readHome(settings, { areas: hass.areas });
  if (!home || !lampsIn(row).length) return '';
  return html`<div class="simulation">
    ${roomPicture(home, hass, row, off, toggle)}
    <div class="try"><small>${say('Preview only. Your lights won’t change.')}</small>
      <button class="btn" data-do="simulate" aria-pressed=${off}>${haIcon('mdi:power')}${off ? say('Reset preview') : say('Room off')}</button></div>
  </div>`;
}

export type Phase = 'film' | 'intermission';
function cinema(home: Home, hass: SetupHass, phase: Phase) {
  const { films } = home;
  if (!films?.lamps.length) return '';
  const groups = films.lamps.map(lamp => ({ lights: lamp.lights, pct: lamp[phase] }));
  const { floor, room } = place(home, films.room || home.devices.find(d => d.id === films.tv)?.room?.id);
  const active = floor ?? home.floors.find(f => f.rooms.some(r => r.lamps.some(l => l.lights.some(id => groups.some(g => g.lights.includes(id))))));
  return html`${active ? pictureHtml({ home, floor: active, room, hass: levels(hass, groups) }) : ''}
    <div class="effect">${films.lamps.map(lamp => `${lamp.name} ${lamp[phase]}%`).join(' · ')}</div>`;
}

export function filmPreview(settings: Settings, hass: SetupHass, phase: Phase) {
  const { home } = readHome(settings, { areas: hass.areas });
  if (!home?.films?.lamps.length) return '';
  return html`<div class="simulation">
    <div class="try"><small>${say('Preview only. Your lights won’t change.')}</small>
      <div class="pick">${(['film', 'intermission'] as const).map(p =>
        html`<button data-do="phase" data-phase=${p} aria-pressed=${p === phase}>${say(p === 'film' ? 'Film' : 'Intermission')}</button>`)}</div></div>
    ${cinema(home, hass, phase)}
    <div class="levels">${home.films.lamps.map((lamp, n) => html`<label>${lamp.name}
      <input data-level=${n} type="range" min="0" max="100" .value=${String(lamp[phase])}></label>`)}</div>
  </div>`;
}

/** The effect of a specific change on the same scene in both versions. */
export function comparison(before: Settings, after: Settings, hass: SetupHass, steps: readonly string[]) {
  const [field, key, part] = steps;
  const room = field === 'rooms' && key && part === 'lights_apart';
  if (!room && field !== 'plan' && field !== 'films') return '';
  const sample = (settings: Settings, label: string) => {
    const { home } = readHome(settings, { areas: hass.areas });
    if (!home) return '';
    const one = home.rooms.find(r => r.id === key);
    const floor = home.floors.find(f => steps.includes(f.id)) ?? home.floors[Number(part) || 0];
    const view = room && one ? roomPicture(home, hass, lightRow(hass, home, one), true)
      : field === 'films' ? cinema(home, hass, steps.includes('intermission') ? 'intermission' : 'film')
      : floor ? pictureHtml({ home, hass, floor }) : '';
    return view && html`<div class="simulation"><small>${label}</small>${view}</div>`;
  };
  return html`<div class="comparison">${sample(before, say('Saved settings'))}${sample(after, say('Draft'))}</div>`;
}

export const simulationCss = `
  .simulation{background:${WELL};border:1px solid ${EDGE};border-radius:16px;overflow:hidden;min-width:0;--height:222px;padding:12px}
  .simulation .try{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;margin:10px 0}
  .simulation .try:first-child{margin-top:0}
  .simulation .try:last-child{margin-bottom:0}
  .simulation .try .btn{max-width:100%;overflow-wrap:anywhere}
  .simulation .try small{flex:1 1 150px;line-height:1.45}
  .simulation .effect{font-size:${TYPE.words};font-weight:550;overflow-wrap:anywhere;line-height:1.45;margin:12px 0}
  .comparison{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0}
  .comparison .simulation{--height:160px}
  .comparison .simulation:last-child{border-color:${SKY}}
  .simulation small,.levels label{color:${SOFT};font-size:${TYPE.small}}
  .levels{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,144px),1fr));gap:8px 20px;
    padding-top:12px;border-top:1px solid ${EDGE}}
  .levels label{display:grid;align-content:space-between;line-height:1.4;min-width:0;overflow-wrap:anywhere}
  .levels input{padding:0;background:transparent;border:0;margin:0;min-width:0;width:100%;min-height:44px;accent-color:${SKY}}
`;
