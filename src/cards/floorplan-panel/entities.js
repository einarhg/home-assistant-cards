// Entities both Home Map files fall back on (kept apart from config.js, so floorplan-panel-ui doesn't
// take the whole config along).

/** The script that opens the downstairs door, and the hot tub's power sensor (config keys downstairs, hot_tub_power). */
export const DOWNSTAIRS = 'script.open_downstairs_door';
export const HOT_TUB_POWER = 'sensor.hot_tub_power';

/** The room the robot vacuum says it is in, used when its position is unknown. */
export const VACUUM_ROOM = 'sensor.xiaomi_robot_vacuum_5_pro_vacuum_room_name';
