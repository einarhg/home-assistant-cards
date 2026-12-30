// A room or a door that goes from the settings, with all that names it. What was in the room stays: its devices belong to no room then.

import type { Settings } from '../../home/settings.ts';

const without = <T extends object>(from: T, ...keys: string[]) => Object.fromEntries(Object.entries(from).filter(([key]) => !keys.includes(key))) as T;

/** Sensors that say whether a door is open no longer stand for one that isn't on the plan any more. */
export function withoutLostDoors(settings: Settings): Settings {
  const doors = new Set(settings.plan?.floors.flatMap(({ openings = [] }) => openings.flatMap(({ id }) => id ?? [])));
  const isLost = (device: NonNullable<Settings['devices']>[number]) => device.kind === 'door' && !!device.opening && !doors.has(device.opening);
  return settings.devices?.some(isLost) ? { ...settings, devices: settings.devices.map((device) => (isLost(device) ? without(device, 'opening') : device)) }
    : settings;
}

/** No collection shows a device or a button any more that goes. */
export function withoutInCollections(settings: Settings, of: 'devices' | 'actions', id: string): Settings {
  const { home } = settings;
  if (!home?.collections?.some(({ sections }) => sections.some((one) => one[of]?.includes(id)))) return settings;
  return { ...settings, home: { ...home, collections: home.collections.map((one) => ({ ...one, sections: one.sections.map((section) =>
    (section[of]?.includes(id) ? { ...section, [of]: section[of].filter((other) => other !== id) } : section)) })) } };
}

export function withoutRoom(settings: Settings, id: string): Settings {
  const { home, devices, actions, plan, films } = settings;
  const named = (['outside', 'main_room'] as const).filter((key) => home?.[key] === id);
  type Device = NonNullable<Settings['devices']>[number];
  const leaves = (device: Device) => {
    const next = device.room === id ? without(device, 'room') : device;
    return ('rooms' in next && next.rooms ? { ...next, rooms: without(next.rooms, id) } : next) as Device;
  };
  return {
    ...settings, rooms: without(settings.rooms, id),
    ...(home && named.length && { home: without(home, ...named) }),
    ...(devices && { devices: devices.map(leaves) }),
    ...(actions && { actions: actions.map((action) => {
      if (!action.rooms?.includes(id)) return action;
      const rooms = action.rooms.filter((room) => room !== id);
      // A button that was only on the panel of this room doesn't come to all others.
      return rooms.length ? { ...action, rooms } : { ...without(action, 'rooms'), show: (action.show ?? ['map']).filter((screen) => screen !== 'room-panel') };
    }) }),
    ...(films?.room === id && { films: without(films, 'room') }),
    ...(plan && { plan: { ...plan, floors: plan.floors.map((floor) => ({
      ...floor, rooms: Object.fromEntries(Object.entries(without(floor.rooms, id)).map(([key, room]) =>
        [key, room.colours_from === id ? without(room, 'colours_from') : room])),
    })) } }),
  } as Settings;
}
