// All devices of the home, by room, what needs a look first: also the ones that are on no plan and in no room. The way to any of them, whatever
// a home has. Lights and thermostats aren't here: they are the room's, and have lists of their own.

import { say } from '../../core/say.ts';
import type { PlayerHass } from '../../devices/player/player.ts';
import type { Action, Device, Home } from '../../home/home.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { deviceSections } from './rows.ts';
import type { Look } from './rows.ts';

/** What a warning is about: a device by its entity, or an appliance by its ID. */
interface About { entity?: string | undefined; appliance?: string | undefined }
interface Group { name: string; devices: Device[]; warns: boolean }

/** The devices in their rooms, and then the ones of the whole home. `worst`: the warnings, the worst first: what they are about leads, and its room too. */
export function devicesByRoom(home: Home, worst: readonly About[]): Group[] {
  const placeOf = ({ id, entity }: Device) => {
    const at = worst.findIndex((one) => one.entity === entity || one.appliance === id);
    return at < 0 ? worst.length : at;
  };
  const group = (name: string, some: Device[]) => {
    const devices = some.map((device) => ({ device, at: placeOf(device) })).sort((a, b) => a.at - b.at);
    return { name, devices: devices.map(({ device }) => device), at: devices[0]?.at ?? worst.length };
  };
  // Where people are is on the map, and in Home Assistant's own list.
  const all = home.devices.filter(({ kind }) => kind !== 'person');
  const rooms = home.rooms.map((room) => group(room.name, all.filter((device) => device.room?.id === room.id)));
  return [...rooms, group(say('The whole home'), all.filter((device) => !device.room))].filter(({ devices }) => devices.length)
    .sort((a, b) => a.at - b.at).map(({ name, devices, at }) => ({ name, devices, warns: at < worst.length }));
}

/** A box for each room with the rows of its devices, or nothing in a home without any. */
export const devicesHtml = (hass: PlayerHass | undefined, home: Home, worst: readonly About[], look: Look) =>
  devicesByRoom(home, worst).map(({ name, devices, warns }) =>
    html`<section class=${`dev-room${warns ? ' warns' : ''}`} aria-label=${name}><h3>${name}</h3>${
      deviceSections(hass, devices, { ...look, byRoom: true })}</section>`);

/** A collection reuses the home's devices and buttons. Its order is the owner's. */
export function collectionHtml(hass: PlayerHass | undefined, home: Home, id: string, look: Look, button: (action: Action) => Html) {
  const collection = home.collections?.find(c => c.id === id);
  const devices = new Map(home.devices.map(d => [d.id, d]));
  const actions = new Map(home.actions.map(a => [a.id, a]));
  return collection?.sections.map(section => html`<section class="dev-room"><h3>${section.name}</h3>
    ${deviceSections(hass, (section.devices ?? []).map(key => devices.get(key)!), look)}
    <div class="collection-links">${section.actions?.map(key => button(actions.get(key)!))}
      ${section.links?.map(link => html`<a class="btn" href=${link.page}>${link.name}</a>`)}</div>
  </section>`) ?? [];
}
