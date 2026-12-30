// Visible map tabs, including the household's own collections.
import { devicesOf, lightRooms } from './home.ts';
import type { Home } from './home.ts';
import { DEVICE_TABS, TABS } from './settings.ts';
import type { Tab } from './settings.ts';

/** The ones that a home has without picking any. */
const USUAL = TABS.filter((tab) => !DEVICE_TABS.some((one) => one === tab));

/** The tabs this home picked, or else the usual ones, as far as it has something for them. Security and Energy say themselves what is missing. */
export function tabsOf(home: Home) {
  const has: Record<Tab, boolean> = {
    home: true,
    lights: lightRooms(home).length > 0 || home.floors.some((floor) => floor.rooms.some((room) => room.lamps.length)),
    climate: home.rooms.some((room) => room.climate || room.temperature || room.humidity),
    chores: devicesOf(home, 'vacuum').length + devicesOf(home, 'appliance').length > 0,
    security: true, energy: true,
  };
  const extra = home.collections?.filter(c => c.map).map(c => c.id) ?? [];
  return [...(home.tabs ?? USUAL).filter((tab) => has[tab]), ...extra];
}
