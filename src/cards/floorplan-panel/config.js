// Default config of the Home Map: its entities, and the flat drawn in plan units (geometry.js has the
// part of the plan that is drawn; north is up). Any key can be overridden in the card's YAML; the dashboard uses these as they are.
//
// A room: id, name, icon; chip = where its name chip sits on the map (chipP: in portrait, when it differs);
// poly = its floor outline; temp/humidity/climate/presence = its sensors; radiator = a line x1 y1 x2 y2;
// scenes = prefix of its Hue scenes (scene.<prefix>_*); fixtures = its lights: name, icon, ids (one light,
// or the lights of a group), x, y, r = radius of the glow, string = path of a light string,
// hide_na = hidden while unavailable; outdoor = open to the sky (sunlight comes in over its open sides,
// not through windows); no_daylight = no window, so sun and moon never light it.

import { SHAPES } from './room-shapes.js';
import { SUN, DOOR, SMOKE, GOODNIGHT, LEFT_CURTAIN, RIGHT_CURTAIN, BEDROOM_CEILING } from '../../shared/entities.js';
import { LOCK, ROOM, SENSORS, OUTSIDE_TEMP, SPEAKER, WEATHER } from '../../shared/house.js';
import { VACUUM } from '../../shared/vacuum.js';
import { LAUNDRY_WAITING, WASHER } from '../../shared/washer.js';

/** The script that opens the downstairs door, and the hot tub's power sensor (config keys downstairs, hot_tub_power). */
export { DOWNSTAIRS } from '../../shared/entities.js';
export const HOT_TUB_POWER = 'sensor.hot_tub_power';

/** The room the robot vacuum says it is in, used when its position is unknown. */
export const VACUUM_ROOM = 'sensor.xiaomi_robot_vacuum_5_pro_vacuum_room_name';

/** Rooms with no walls between them: they share one floor outline and one light mask. */
export const OPEN_PLAN = ['kitchen', 'living', 'hallway', 'entry'];

const ROOM_DEVICES = [
  {
    ...ROOM.kitchen,
    scenes: 'kitchen',
    fixtures: [
      { name: 'Ceiling', icon: 'mdi:ceiling-light-multiple', ids: ['light.kitchen_kitchen_ceiling_1', 'light.kitchen_kitchen_ceiling_2', 'light.kitchen_kitchen_ceiling_3', 'light.kitchen_kitchen_ceiling_4'], x: 190, y: 430, r: 260 },
      { name: 'Table', icon: 'mdi:ceiling-light', ids: ['light.hue_color_lamp_1', 'light.hue_color_lamp_2'], x: 325, y: 372, r: 190 },
    ],
  },
  {
    ...ROOM.living,
    scenes: 'living_room',
    presence: ['binary_sensor.living_room_presence_occupancy'],
    fixtures: [
      { name: 'Ceiling', icon: 'mdi:ceiling-light-multiple', ids: ['light.extended_color_light_6', 'light.extended_color_light_8', 'light.extended_color_light_5', 'light.extended_color_light_7'], x: 600, y: 600, r: 280 },
      { name: 'Tri', icon: 'mdi:track-light', ids: ['light.extended_color_light_5_2', 'light.extended_color_light_1_2', 'light.extended_color_light_6_2'], x: 470, y: 380, r: 230 },
      { name: 'Globe', icon: 'mdi:globe-light', ids: ['light.hue_filament_bulb_1', 'light.hue_filament_bulb_2', 'light.hue_filament_bulb_3'], x: 505, y: 800, r: 210 },
      { name: 'Floor lamp', icon: 'mdi:floor-lamp', ids: ['light.hue_color_lamp_3'], x: 390, y: 765, r: 160 },
      { name: 'TV backlight', icon: 'mdi:television-ambient-light', ids: ['light.tv_backlight'], x: 692, y: 625, r: 170 },
      { name: 'Lava lamp', icon: 'mdi:lava-lamp', ids: ['light.lava_lamp'], x: 662, y: 795, r: 110 },
    ],
  },
  {
    id: 'hallway',
    name: 'Hallway',
    icon: 'mdi:shoe-print',
    scenes: 'hallway',
    fixtures: [
      { name: 'Hallway', icon: 'mdi:ceiling-light', ids: ['light.hallway'], x: 770, y: 360, r: 220 },
    ],
  },
  {
    ...ROOM.entry,
    scenes: 'entry',
    presence: ['binary_sensor.entry_presence_occupancy', 'binary_sensor.ikea_motion_sensor_occupancy'],
    fixtures: [
      { name: 'Ceiling', icon: 'mdi:ceiling-light', ids: ['light.extended_color_light_2_3', 'light.extended_color_light_1_3', 'light.extended_color_light_3_3'], x: 420, y: 160, r: 190 },
    ],
  },
  {
    ...ROOM.bathroom,
    scenes: 'bathroom',
    presence: ['binary_sensor.bathroom_presence_sensor_presence', 'binary_sensor.bathroom_motion_sensor_occupancy'],
    fixtures: [
      { name: 'Ceiling', icon: 'mdi:ceiling-light', ids: ['light.bathroom_ceiling'], x: 722, y: 152, r: 200 },
      { name: 'Mirror', icon: 'mdi:mirror', ids: ['light.hue_smart_plug_1'], x: 690, y: 104, r: 110 },
    ],
  },
  {
    ...ROOM.office,
    scenes: 'office',
    fixtures: [
      { name: 'Ceiling', icon: 'mdi:ceiling-light', ids: ['light.hue_color_lamp_3_2'], x: 840, y: 528, r: 220 },
      { name: 'Monitor', icon: 'mdi:monitor-shimmer', ids: ['light.hue_play_1'], x: 912, y: 652, r: 120 },
      { name: 'Desk strip', icon: 'mdi:led-strip-variant', ids: ['light.hue_lightstrip_plus_1'], x: 868, y: 700, r: 120 },
      { name: 'Lamp', icon: 'mdi:desk-lamp', ids: ['light.hue_color_lamp_4'], x: 916, y: 546, r: 120 },
    ],
  },
  {
    ...ROOM.bedroom,
    scenes: 'bedroom',
    fixtures: [
      { name: 'Ceiling', icon: 'mdi:ceiling-light', ids: [BEDROOM_CEILING], x: 1060, y: 470, r: 250 },
      { name: 'Wall', icon: 'mdi:wall-sconce-flat', ids: ['light.dimmable_light_1'], x: 960, y: 640, r: 150 },
      { name: 'Bed 1', icon: 'mdi:lamp', ids: ['light.hue_color_spot_1'], x: 1200, y: 372, r: 110 },
      { name: 'Bed 2', icon: 'mdi:lamp', ids: ['light.hue_color_spot_2'], x: 1200, y: 592, r: 110 },
    ],
  },
  {
    id: 'laundry',
    name: 'Laundry',
    icon: 'mdi:washing-machine',
    fixtures: [],
  },
  {
    id: 'balcony',
    name: 'Balcony',
    icon: 'mdi:balcony',
    ...SENSORS.balcony,
    fixtures: [
      { name: 'String lights', icon: 'mdi:string-lights', ids: ['light.outdoor_stringlight'], x: 848, y: 888, r: 0, string: 'M722 742 L1238 785 L722 850 L1238 920' },
      { name: 'Christmas', icon: 'mdi:pine-tree', hide_na: true, ids: ['light.christmas_light'], x: 1222, y: 757, r: 0, string: 'M73 899 V927 H1237 V783' },
    ],
  },
];

export const DEFAULTS = {
  time_zone: 'Atlantic/Reykjavik',
  sun: SUN,
  weather: WEATHER,
  outside_temp: OUTSIDE_TEMP,
  lock: LOCK,
  door: DOOR,
  smoke: SMOKE,
  vacuum: VACUUM.vacuum,
  vacuum_status: VACUUM.status,
  vacuum_battery: VACUUM.battery,
  washer: WASHER.op,
  washer_left: WASHER.remaining,
  laundry: LAUNDRY_WAITING,
  goodnight: GOODNIGHT,
  player: SPEAKER,
  tv: ['media_player.lg_webos_tv_oled77b46la_deuqljp_3', 'media_player.oled77b46la_deuqljp4095'],
  speaker_pos: [600, 468], // where the speaker sits on the plan
  vac_rooms: { kitchen: 5, living: 8, hallway: 8, entry: 7, bathroom: 6, office: 9, bedroom: 3 }, // the robot's room numbers
  hot_tub: 'switch.hot_tub',
  scooter: 'switch.scooter_charger',
  vacuum_pos: 'sensor.xiaomi_robot_vacuum_5_pro_vacuum_position',
  vac_tf: [0.00369, -0.096991, 352.471357, -0.09567, -0.00572, 319.96933], // robot map x, y to plan x, y: [a, b, c, d, e, f] gives (ax+by+c, dx+ey+f)
  vac_dock: [356, 238], // where the dock is on the plan
  charger_pos: 'sensor.xiaomi_robot_vacuum_5_pro_charger_position',
  curtains: [LEFT_CURTAIN, RIGHT_CURTAIN], // bedroom, left and right
  rooms: ROOM_DEVICES.map((room) => ({ ...room, ...SHAPES[room.id] })),
};
