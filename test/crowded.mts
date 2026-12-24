// The example with a larger house on its plan: sixteen rooms, some with long names, two floors and many devices. A small screen has no room for all of it.
import type { Settings } from '../config/load.mts';
import { s } from './states.mts';

type Box = readonly [x: number, y: number, w: number, h: number];
const ROOMS: Record<string, readonly [name: string, box: Box]> = {
  garden: ['Garden', [120, 20, 820, 100]],
  drive: ['Driveway', [10, 700, 100, 570]],
  path: ['Side path', [950, 130, 100, 500]],
  balcony: ['Terrace', [430, 1280, 510, 110]],
  bedroom: ['Master bedroom', [120, 130, 300, 270]],
  bathroom: ['Bathroom', [420, 130, 200, 270]],
  office: ['Children’s room', [620, 130, 320, 270]],
  storage: ['Storage', [120, 400, 300, 200]],
  hallway: ['Hallway', [420, 400, 200, 240]],
  guest: ['Guest room', [620, 400, 320, 240]],
  laundry: ['Garage', [120, 600, 300, 380]],
  living: ['Living room', [420, 640, 520, 340]],
  entry: ['Entrance', [120, 980, 220, 290]],
  toilet: ['Toilet', [340, 980, 140, 290]],
  kitchen: ['Kitchen', [480, 980, 220, 290]],
  dining: ['Dining room', [700, 980, 240, 290]],
};
/** What stands where. Those that are of no kind only show their icon. */
const OTHERS: readonly [id: string, room: string, icon: string, x: number, y: number][] = [
  ['camera', 'office', 'mdi:cctv', 905, 165], ['cat', 'dining', 'mdi:cat', 905, 1130], ['fountain', 'dining', 'mdi:cup-water', 855, 1130],
  ['charger', 'laundry', 'mdi:ev-station', 150, 950], ['car', 'drive', 'mdi:car-electric', 60, 1180], ['trailer', 'drive', 'mdi:caravan', 60, 760],
  ['doorbell', 'entry', 'mdi:doorbell', 145, 1240], ['freezer', 'laundry', 'mdi:fridge', 390, 690],
];

export const crowdedStates = Object.fromEntries(OTHERS.map(([id]) => [`sensor.crowded_${id}`, s('ok')]));

export function crowded(settings: Settings) {
  const { rooms } = settings;
  const middle = ([x, y, w, h]: Box) => [x + w / 2, y + h / 2];
  settings.rooms = Object.fromEntries(Object.entries(ROOMS).map(([id, [name]]) => [id, { icon: 'mdi:home', ...rooms[id], name }]));
  settings.home!.outside = 'garden';
  const outline = ([x, y, w, h]: Box) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const lamps = settings.plan!.floors[0]!.rooms;
  const plan = Object.fromEntries(Object.entries(ROOMS).map(([id, [, box]]) => {
    const own = lamps[id]?.lamps ?? [];
    return [id, { outline: outline(box), label: middle(box), ...(own[0] && { lamps: [{ name: own[0].name, icon: own[0].icon, lights: own[0].lights, at: middle(box), glow: 150 }] }) }];
  }));
  const inside = Object.values(ROOMS).slice(4).map(([, box]) => [...outline(box), outline(box)[0]]);
  const [first] = settings.plan!.floors;
  settings.plan!.floors = JSON.parse(JSON.stringify([
    { id: 'main', name: 'Main', view: [0, 0, 1060, 1400], walls: { outer: [outline([120, 130, 820, 1140])], inner: inside }, openings: [], rooms: plan, furniture: [] },
    { ...first, id: 'loft', name: 'Loft', rooms: { attic: { outline: outline([100, 100, 500, 500]), label: [350, 350] } }, walls: { outer: [outline([100, 100, 500, 500])] }, openings: [], furniture: [] },
  ]));
  settings.rooms.attic = { name: 'Attic', icon: 'mdi:home-roof' };
  const at: Record<string, readonly [room: string, at: number[]]> = {
    robot: ['hallway', [450, 610]], washer: ['bathroom', [450, 340]], 'lounge-speaker': ['dining', [800, 1070]], tv: ['living', [900, 800]], 'front-lock': ['entry', [145, 1180]],
    smoke: ['living', [560, 850]], 'hot-tub': ['balcony', [880, 1335]],
  };
  settings.devices = [
    ...settings.devices!.filter(({ id }) => id in at).map((device) => ({ ...device, room: at[device.id]![0], at: at[device.id]![1], opening: undefined })),
    ...OTHERS.map(([id, room, icon, x, y]) => ({ id, kind: 'other', name: id, icon, room, at: [x, y], entity: `sensor.crowded_${id}` })),
  ].map((device) => JSON.parse(JSON.stringify(device)));
}
