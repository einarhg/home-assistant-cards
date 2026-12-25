// The example with a larger house on its plan, as hard as a house gets for a phone: sixteen rooms on one floor, names in one long word that are
// wider than their rooms and stand at the lower wall, slanted walls, narrow strips outside, furniture, many lamps that are on, and more
// devices than there is room for. All made up.
import type { Settings } from '../config/load.mts';
import { s } from './states.mts';

type Box = readonly [x: number, y: number, w: number, h: number];
type Corner = readonly [x: number, y: number];
interface Room {
  name: string;
  icon: string;
  outdoor?: boolean;
  /** Where it is. A room with a slanted wall has `outline` as well. */
  box: Box;
  outline?: readonly Corner[];
  /** Where its name stands, if not at its lower wall. */
  label?: Corner;
  /** Where its lamps hang. All of them are on. */
  lamps?: readonly Corner[];
}
const ROOMS: Record<string, Room> = {
  garden: { name: 'Garten', icon: 'mdi:flower', outdoor: true, box: [120, 20, 820, 100] },
  drive: { name: 'Einfahrt', icon: 'mdi:car', outdoor: true, box: [10, 700, 100, 570] },
  path: { name: 'Seitenweg', icon: 'mdi:walk', outdoor: true, box: [950, 130, 100, 500] },
  balcony: { name: 'Terrasse', icon: 'mdi:grill', outdoor: true, box: [430, 1280, 510, 110] },
  bedroom: { name: 'Schlafzimmer', icon: 'mdi:bed', box: [120, 130, 300, 270], lamps: [[190, 200], [350, 230]] },
  bathroom: { name: 'Badezimmer', icon: 'mdi:shower', box: [420, 130, 200, 270], lamps: [[540, 230]] },
  office: { name: 'Arbeitszimmer', icon: 'mdi:desk', box: [620, 130, 320, 270], lamps: [[700, 220], [860, 250]] },
  storage: { name: 'Abstellraum', icon: 'mdi:package-variant', box: [120, 400, 300, 200] },
  hallway: { name: 'Flur', icon: 'mdi:shoe-print', box: [420, 400, 200, 240], outline: [[420, 400], [740, 400], [620, 520], [620, 640], [420, 640]], lamps: [[500, 470]] },
  guest: { name: 'Kinderzimmer', icon: 'mdi:teddy-bear', box: [620, 400, 320, 240], outline: [[740, 400], [940, 400], [940, 640], [620, 640], [620, 520]], lamps: [[840, 480]] },
  laundry: { name: 'Garage', icon: 'mdi:garage', box: [120, 600, 300, 380], lamps: [[260, 720], [260, 860]] },
  living: { name: 'Wohnzimmer', icon: 'mdi:sofa', box: [420, 640, 520, 340], label: [640, 900], lamps: [[470, 700], [470, 800], [470, 900], [800, 720]] },
  entry: { name: 'Vorzimmer', icon: 'mdi:door', box: [120, 980, 220, 290], lamps: [[230, 1080]] },
  toilet: { name: 'WC', icon: 'mdi:toilet', box: [340, 980, 140, 290] },
  kitchen: { name: 'Küche', icon: 'mdi:stove', box: [480, 980, 220, 290], lamps: [[560, 1080]] },
  dining: { name: 'Esszimmer', icon: 'mdi:table-chair', box: [700, 980, 240, 290], lamps: [[820, 1130]] },
};
/** What stands where. Those that are of no kind only show their icon. */
const OTHERS: readonly [id: string, room: string, icon: string, x: number, y: number][] = [
  ['camera', 'office', 'mdi:cctv', 905, 165], ['cat', 'dining', 'mdi:cat', 905, 1020], ['fountain', 'dining', 'mdi:cup-water', 855, 1020],
  ['charger', 'laundry', 'mdi:ev-station', 150, 950], ['car', 'drive', 'mdi:car-electric', 60, 1180], ['trailer', 'drive', 'mdi:caravan', 60, 760],
  ['doorbell', 'entry', 'mdi:doorbell', 145, 1240], ['freezer', 'laundry', 'mdi:fridge', 390, 690],
];
const FURNITURE = [
  { symbol: 'bed', at: [205, 230], turn: 270 }, { symbol: 'corner-shower', at: [465, 175] }, { symbol: 'basin', at: [580, 165] }, { symbol: 'desk', at: [780, 165] },
  { symbol: 'wardrobe', at: [200, 430] }, { symbol: 'single-bed', at: [895, 500] }, { symbol: 'sofa', at: [830, 860], turn: 180 }, { symbol: 'rug', at: [830, 770] },
  { symbol: 'shelf', at: [150, 1060], turn: 270 }, { symbol: 'toilet', at: [410, 1015] }, { symbol: 'counter', at: [515, 1120], turn: 270 }, { symbol: 'stove', at: [515, 1080], turn: 270 },
  { symbol: 'table', at: [820, 1130], turn: 90 }, { symbol: 'chair', at: [765, 1090], turn: 270 }, { symbol: 'chair', at: [765, 1170], turn: 270 },
  { symbol: 'chair', at: [875, 1090], turn: 90 }, { symbol: 'chair', at: [875, 1170], turn: 90 },
];

const lamp = (room: string, i: number) => `light.crowded_${room}_${i + 1}`;
export const crowdedStates = {
  ...Object.fromEntries(OTHERS.map(([id]) => [`sensor.crowded_${id}`, s('ok')])),
  ...Object.fromEntries(Object.entries(ROOMS).flatMap(([id, { lamps = [] }]) =>
    lamps.map((_, i) => [lamp(id, i), s('on', { supported_color_modes: ['color_temp'], brightness: 180, rgb_color: [255, 170, 80] })]))),
};

export function crowded(settings: Settings) {
  const { rooms } = settings;
  const corners = ([x, y, w, h]: Box): Corner[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
  const outlineOf = ({ box, outline }: Room) => outline ?? corners(box);
  settings.rooms = Object.fromEntries(Object.entries(ROOMS).map(([id, { name, icon, outdoor }]) => [id, { ...rooms[id], name, icon, outdoor }]));
  settings.home!.outside = 'garden';
  const plan = Object.fromEntries(Object.entries(ROOMS).map(([id, room]) => {
    const { box: [x, y, w, h], label = [x + w / 2, y + h - 30], lamps = [] } = room;
    return [id, { outline: outlineOf(room), label, lamps: lamps.map((at, i) => ({ name: `Lamp ${i + 1}`, icon: 'mdi:ceiling-light', lights: [lamp(id, i)], at, glow: 150 })) }];
  }));
  // The living room, the kitchen and the dining room are open to each other.
  for (const id of ['living', 'kitchen', 'dining']) Object.assign(plan[id]!, { joined: true });
  const closed = Object.entries(ROOMS).slice(4).filter(([id]) => !['living', 'kitchen', 'dining'].includes(id)).map(([, room]) => [...outlineOf(room), outlineOf(room)[0]]);
  const [first] = settings.plan!.floors;
  settings.plan!.floors = JSON.parse(JSON.stringify([
    { id: 'main', name: 'Haus', view: [0, 0, 1060, 1400], walls: { outer: [[...corners([120, 130, 820, 1140]), [120, 130]]], inner: closed }, openings: [], rooms: plan, furniture: FURNITURE },
    {
      ...first, id: 'loft', name: 'Dachboden', rooms: { attic: { outline: corners([100, 100, 500, 500]), label: [350, 350] } }, walls: { outer: [corners([100, 100, 500, 500])] },
      openings: [], furniture: [],
    },
  ]));
  settings.rooms.attic = { name: 'Speicher', icon: 'mdi:home-roof' };
  const at: Record<string, readonly [room: string, at: Corner]> = {
    robot: ['hallway', [450, 610]], washer: ['bathroom', [450, 340]], 'lounge-speaker': ['dining', [800, 1070]], tv: ['living', [900, 800]], 'front-lock': ['entry', [145, 1180]],
    smoke: ['living', [560, 850]], 'hot-tub': ['balcony', [880, 1335]],
  };
  settings.devices = [
    ...settings.devices!.filter(({ id }) => id in at).map((device) => ({ ...device, room: at[device.id]![0], at: at[device.id]![1], opening: undefined })),
    ...OTHERS.map(([id, room, icon, x, y]) => ({ id, kind: 'other', name: id, icon, room, at: [x, y], entity: `sensor.crowded_${id}` })),
  ].map((device) => JSON.parse(JSON.stringify(device)));
}
