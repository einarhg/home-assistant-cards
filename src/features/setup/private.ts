// The home's private device modules: which devices use them, and whether they work with what Home Assistant says now.

import { applianceModules, moduleOf as applianceModule } from '../../devices/appliance/index.ts';
import { buttonsOf, otherModules, readOther } from '../../devices/other/index.ts';
import { libraryOf, playerModules } from '../../devices/player/index.ts';
import { moduleOf as vacuumModule, vacuumModules } from '../../devices/vacuum/index.ts';
import type { Device, Home } from '../../home/home.ts';
import { privateModule } from '../../home/modules.ts';
import { isRecord } from '../../home/rules.ts';
import type { SetupHass } from './inventory.ts';

export interface PrivateReport {
  id: string;
  /** The devices that ask for it. */
  devices: Device[];
  /** So does the film menu. */
  films: boolean;
  /** Why it isn't used. Only known where the cards run. */
  trouble?: string | undefined;
  /** The project has a module with this ID too. The private one wins. */
  replaces: boolean;
}

const PROJECT = new Set([...vacuumModules, ...applianceModules, ...playerModules, ...otherModules].map(({ id }) => id));
const moduleIn = (device: Device) => ('module' in device ? device.module : undefined);

/** Asks a device's module everything there is to read. One that fails is put aside. */
function ask(hass: SetupHass, home: Home, device: Device) {
  if (device.kind === 'vacuum') {
    const module = vacuumModule(device);
    module.read(hass, device);
    for (const list of [module.choices, module.switches, module.jobs, module.dockJobs, module.parts]) list(hass, device);
    module.zones(hass, device, home.rooms);
    module.layout(hass, device);
    module.call(hass, device, { do: 'start' });
    module.track(device);
    module.watches(device);
  } else if (device.kind === 'appliance') {
    const module = applianceModule(device);
    module.read(hass, device);
    module.choices(hass, device);
    module.facts(hass, device);
    module.call(hass, device, { do: 'start' });
  } else if (device.kind === 'other') {
    readOther(hass, device);
    buttonsOf(hass, device);
  } else if (device.kind === 'player') libraryOf(device);
}

/** The home's private modules, and the devices that ask for a module that is nowhere. */
export function privateModules(hass: SetupHass, settings: unknown, home: Home): { own: PrivateReport[]; nowhere: Device[] } {
  const ids = Object.keys(isRecord(settings) && isRecord(settings.modules) ? settings.modules : {});
  const own = ids.map((id): PrivateReport => {
    const devices = home.devices.filter((device) => moduleIn(device) === id);
    if (privateModule(id)) for (const device of devices) ask(hass, home, device);
    return { id, devices, films: home.films?.module === id, trouble: privateModule(id)?.trouble, replaces: PROJECT.has(id) };
  });
  const nowhere = home.devices.filter((device) => {
    const id = moduleIn(device);
    return id && !PROJECT.has(id) && !ids.includes(id);
  });
  return { own, nowhere };
}
