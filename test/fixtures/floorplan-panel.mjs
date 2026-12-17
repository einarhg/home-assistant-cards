// Fake HA states for the Home Map (floorplan-panel-card): the map card from floorplan-panel.js
// with the top bar, side panel and music popup from floorplan-panel-ui.js. The overview card is
// loaded too, because the laundry popup shows it.
// `base` is the flat's real states (17 Dec 2026, 04:15); each scenario changes what it needs.

const s = (state, attributes = {}, extra = {}) => ({ state, attributes, ...extra });
const NOW = Date.parse('2026-12-17T04:15:00Z');
const iso = (ms) => new Date(ms).toISOString();
const ago = (min, from = NOW) => iso(from - min * 6e4);

const V = 'xiaomi_ov21gl_39cb_';
const W = 'laundry_room_siemens_washer_';
const POS = 'sensor.xiaomi_robot_vacuum_5_pro_vacuum_position';
const CHARGER = 'sensor.xiaomi_robot_vacuum_5_pro_charger_position';
const at = (x, y, time) => s(JSON.stringify({ x, y, a: 148.59 }).replace(/,/g, ', ').replace(/:/g, ': '), { x, y, a: 148.59 }, { last_changed: time, last_updated: time });

// Lights: [state, brightness, rgb, kelvin]
const light = (name, on, brightness, rgb, kelvin) =>
  s(on, on === 'on' ? { brightness, rgb_color: rgb || null, color_temp_kelvin: kelvin || null, friendly_name: name } : { friendly_name: name });
const group = (name, on, members, brightness, rgb) => s(on, { brightness: on === 'on' ? brightness : null, rgb_color: on === 'on' ? rgb : null, entity_id: members, friendly_name: name });
const AMBER = [255, 161, 40];
const QUAD = [255, 189, 86];
const TRI = [255, 179, 68];

const thermostat = (name, current, target, action, extra = {}) =>
  s('heat', {
    hvac_modes: ['heat', 'sleep', 'off'],
    min_temp: 7,
    max_temp: 35,
    target_temp_step: 0.5,
    current_temperature: current,
    temperature: target,
    hvac_action: action,
    specific_states: { last_temperature_datetime: ago(20), unavailable_underlying_entities: [], ...(extra.specific || {}) },
    safety_manager: { safety_state: extra.safety || 'off' },
    ...(extra.humidity != null ? { current_humidity: extra.humidity } : {}),
    friendly_name: name,
  });

const base = {
  'sun.sun': s('below_horizon', {
    elevation: -41.56,
    azimuth: 52.14,
    next_rising: '2026-12-17T11:13:15+00:00',
    next_setting: '2026-12-17T15:33:40+00:00',
    friendly_name: 'Sun',
  }),
  'weather.forecast_home': s('partlycloudy', {
    temperature: -1.7,
    humidity: 83,
    wind_speed: 6.11,
    wind_speed_unit: 'm/s',
    wind_bearing: 355.2,
    friendly_name: 'Home',
  }),
  'sensor.outside_temp_hum_sensor_temperature': s('5.84', { unit_of_measurement: '°C', device_class: 'temperature' }),
  'sensor.outside_temp_hum_sensor_humidity': s('43.07', { unit_of_measurement: '%', device_class: 'humidity' }),
  'lock.aqara_smart_lock_u200_2': s('unlocked', { friendly_name: 'Aqara Smart Lock U200' }),
  'binary_sensor.door_sensor_contact': s('off', { device_class: 'door' }, { last_changed: '2026-12-16T21:30:19+00:00' }),
  'binary_sensor.smoke_detector_smoke': s('off', { device_class: 'smoke' }),
  [`vacuum.${V}robot_cleaner`]: s('docked', { 'vacuum.sweep_mop_type': 4, battery_level: 100, friendly_name: 'Xiaomi Robot Vacuum 5 Pro Robot Cleaner' }),
  [`sensor.${V}status`]: s('charged'),
  [`sensor.${V}battery_level`]: s('100.0', { unit_of_measurement: '%', device_class: 'battery' }),
  'input_boolean.vacuum_mop_phase': s('off'),
  [POS]: at(612, 15, '2026-12-17T01:03:21+00:00'),
  [CHARGER]: at(613, 15, '2026-12-17T01:03:21+00:00'),
  'sensor.xiaomi_robot_vacuum_5_pro_vacuum_room_name': s('unknown'),
  [`sensor.${W}operation_state`]: s('inactive', { friendly_name: 'Siemens Washer Operation State' }, { last_changed: '2026-12-15T18:39:57+00:00' }),
  [`sensor.${W}remaining_program_time`]: s('unavailable', { unit_of_measurement: 'h', device_class: 'duration' }),
  'input_boolean.laundry_waiting': s('off', { friendly_name: 'Laundry waiting' }),
  'script.goodnight': s('off', { friendly_name: 'Goodnight' }),
  'script.open_downstairs_door': s('off', { friendly_name: 'Open downstairs door' }),
  'switch.hot_tub': s('on', { friendly_name: 'Hot tub' }),
  'sensor.hot_tub_power': s('0', { unit_of_measurement: 'W', device_class: 'power' }),
  'switch.scooter_charger': s('on', { friendly_name: 'Scooter charger' }),
  'cover.aqara_curtain_driver_e1': s('open', { current_position: 100, device_class: 'curtain' }),
  'cover.aqara_curtain_driver_e1_2': s('open', { current_position: 100, device_class: 'curtain' }),
  'media_player.lg_webos_tv_oled77b46la_deuqljp_3': s('on', { source: 'HDMI 4', friendly_name: 'LG webOS TV OLED77B46LA.DEUQLJP' }),
  'media_player.oled77b46la_deuqljp4095': s('off', { friendly_name: '[LG] webOS TV OLED77B46LA' }),

  // Music Assistant players (and two other players that are not Music Assistant's)
  'media_player.emergency_2': s('idle', {
    volume_level: 1,
    is_volume_muted: false,
    media_content_id: 'spotify://track/5uuJruktM9fMdN9Va0DUMl',
    media_duration: 300,
    media_position: 203,
    media_position_updated_at: '2026-12-16T20:57:29+00:00',
    media_title: 'Play That Funky Music',
    media_artist: 'Wild Cherry',
    media_album_name: 'Wild Cherry',
    shuffle: true,
    entity_picture: '/api/media_player_proxy/media_player.emergency_2?token=test',
    friendly_name: 'Emergency',
  }),
  'media_player.home_assistant_voice_097482_media_player_2': s('idle', { volume_level: 0.73, is_volume_muted: false, shuffle: false, friendly_name: 'Home Assistant Voice 097482 Media Player' }),
  'media_player.lg_webos_tv_oled77b46la_4': s('idle', {
    volume_level: 1,
    media_content_id: 'spotify://track/5cwN1htZyoWqZCc33f3RfE',
    media_duration: 232,
    media_position: 2,
    media_title: 'The High Road',
    media_artist: 'Broken Bells/Danger Mouse/James Mercer',
    shuffle: false,
    friendly_name: '[LG] webOS TV OLED77B46LA',
  }),
  'media_player.lg_webos_tv_oled48cx6lb': s('unavailable', { friendly_name: '[LG] webOS TV OLED48CX6LB' }),
  'media_player.home_assistant_voice_097482_media_player': s('idle', { friendly_name: 'Home Assistant Voice 097482 Media Player' }),

  // Rooms
  'sensor.kitchen_temp_hum_sensor_temperature': s('23.46', { unit_of_measurement: '°C' }),
  'sensor.kitchen_temp_hum_sensor_humidity': s('32.86', { unit_of_measurement: '%' }),
  'sensor.living_room_temp_hum_sensor_temperature': s('22.37', { unit_of_measurement: '°C' }),
  'sensor.living_room_temp_hum_sensor_humidity': s('38.75', { unit_of_measurement: '%' }),
  'sensor.bedroom_temp_hum_sensor_temperature': s('19.48', { unit_of_measurement: '°C' }),
  'sensor.bedroom_temp_hum_sensor_humidity': s('41.67', { unit_of_measurement: '%' }),
  'climate.living_room_thermostat': thermostat('Living room thermostat', 22.4, 22, 'heating', { humidity: 38.75 }),
  'climate.bathroom_bathroom_thermostat': thermostat('Bathroom thermostat', 24.9, 22, 'off'),
  'climate.office_office_thermostat': thermostat('Office thermostat', 21.1, 19, 'off'),
  'climate.bedroom_thermostat': thermostat('Bedroom thermostat', 19.5, 19, 'off', { humidity: 41.67 }),
  'binary_sensor.living_room_presence_occupancy': s('on', { device_class: 'occupancy' }, { last_changed: '2026-12-17T03:27:33+00:00' }),
  'binary_sensor.entry_presence_occupancy': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-16T09:31:17+00:00' }),
  'binary_sensor.ikea_motion_sensor_occupancy': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-16T21:31:03+00:00' }),
  'binary_sensor.bathroom_presence_sensor_presence': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-17T03:27:47+00:00' }),
  'binary_sensor.bathroom_motion_sensor_occupancy': s('off', { device_class: 'occupancy' }, { last_changed: '2026-12-15T18:40:37+00:00' }),

  // Lights
  'light.kitchen_kitchen_ceiling_1': light('Kitchen ceiling 1', 'on', 164, AMBER),
  'light.kitchen_kitchen_ceiling_2': light('Kitchen ceiling 2', 'on', 165, AMBER),
  'light.kitchen_kitchen_ceiling_3': light('Kitchen ceiling 3', 'on', 90, AMBER),
  'light.kitchen_kitchen_ceiling_4': light('Kitchen ceiling 4', 'on', 166, AMBER),
  'light.hue_color_lamp_1': light('Kitchen table 1', 'on', 90, AMBER),
  'light.hue_color_lamp_2': light('Kitchen table 2', 'on', 90, AMBER),
  'light.extended_color_light_6': light('Living room quad 1', 'on', 138, QUAD),
  'light.extended_color_light_8': light('Living room quad 2', 'on', 138, QUAD),
  'light.extended_color_light_5': light('Living room quad 3', 'on', 138, QUAD),
  'light.extended_color_light_7': light('Living room quad 4', 'on', 138, QUAD),
  'light.extended_color_light_5_2': light('Living room tri 1', 'on', 138, TRI),
  'light.extended_color_light_1_2': light('Living room tri 2', 'on', 138, TRI),
  'light.extended_color_light_6_2': light('Living room tri 3', 'on', 138, TRI),
  'light.extended_color_light_2_2': light('Hallway 1', 'on', 120, TRI),
  'light.extended_color_light_3_2': light('Hallway 2', 'on', 120, TRI),
  'light.extended_color_light_4_2': light('Hallway 3', 'on', 120, TRI),
  'light.hue_filament_bulb_1': light('Globe 1', 'on', 83, [255, 147, 40], 2207),
  'light.hue_filament_bulb_2': light('Globe 2', 'on', 81, [255, 147, 40], 2207),
  'light.hue_filament_bulb_3': light('Globe 3', 'on', 83, [255, 147, 40], 2207),
  'light.hue_color_lamp_3': light('Floor lamp', 'on', 69, [255, 138, 18], 2028),
  'light.tv_backlight': light('TV backlight', 'on', 255, [255, 138, 17], 2020),
  'light.lava_lamp': light('Lava lamp', 'on', 138, TRI),
  'light.extended_color_light_2_3': light('Entry 1', 'off'),
  'light.extended_color_light_1_3': light('Entry 2', 'off'),
  'light.extended_color_light_3_3': light('Entry 3', 'off'),
  'light.color_temperature_light_1_2': light('Bathroom ceiling 1', 'off'),
  'light.color_temperature_light_2_2': light('Bathroom ceiling 2', 'off'),
  'light.hue_smart_plug_1': light('Bathroom mirror', 'off'),
  'light.hue_color_lamp_3_2': light('Office ceiling', 'off'),
  'light.hue_play_1': light('Monitor light', 'off'),
  'light.hue_lightstrip_plus_1': s('unavailable', { friendly_name: 'Desk lightstrip' }),
  'light.hue_color_lamp_4': light('Office lamp', 'off'),
  'light.bedroom_ceiling': light('Bedroom ceiling', 'off'),
  'light.dimmable_light_1': light('Bedroom wall', 'off'),
  'light.hue_color_spot_1': light('Bed 1', 'off'),
  'light.hue_color_spot_2': light('Bed 2', 'off'),
  'light.outdoor_stringlight': s('on', { color_mode: 'brightness', brightness: 3, friendly_name: 'Outdoor stringlight' }),
  'light.christmas_light': s('unavailable', { friendly_name: 'Christmas light' }),
  // light groups: a fixture with several lights switches the group that has exactly those lights
  'light.hallway': group('Hallway', 'on', ['light.extended_color_light_4_2', 'light.extended_color_light_3_2', 'light.extended_color_light_2_2'], 120, TRI),
  'light.entry': group('Entry', 'off', ['light.extended_color_light_1_3', 'light.extended_color_light_3_3', 'light.extended_color_light_2_3']),
  'light.bathroom_ceiling': group('Bathroom ceiling', 'off', ['light.color_temperature_light_1_2', 'light.color_temperature_light_2_2']),
  'light.kitchen': group('Kitchen', 'on', ['light.hue_color_lamp_2', 'light.kitchen_kitchen_ceiling_3', 'light.kitchen_kitchen_ceiling_1', 'light.hue_color_lamp_1', 'light.kitchen_kitchen_ceiling_2', 'light.kitchen_kitchen_ceiling_4'], 128, AMBER),
  'light.bedroom': group('Bedroom', 'off', ['light.hue_color_spot_1', 'light.dimmable_light_1', 'light.hue_color_spot_2']),
  'light.office': group('Office', 'off', ['light.hue_play_1', 'light.hue_color_lamp_3_2', 'light.hue_color_lamp_4', 'light.hue_lightstrip_plus_1']),

  // Scenes (the room sheets list them)
  ...Object.fromEntries(
    [
      'living_room_chill_2', 'living_room_concentrate', 'living_room_energize', 'living_room_natural_light', 'living_room_nightlight',
      'living_room_read', 'living_room_relax', 'living_room_rest', 'living_room_ceiling_off', 'bedroom_chill', 'bedroom_off',
      'kitchen_chill_2', 'kitchen_natural_light', 'kitchen_off', 'entry_natural_light', 'entry_relax', 'office_bright',
      'office_chill_2', 'office_orange_fields', 'office_off', 'bathroom_natural_light', 'bathroom_relax', 'bathroom_off', 'hallway_off',
    ].map((x) => [`scene.${x}`, s('2026-12-16T21:29:26+00:00', { friendly_name: x })]),
  ),
};

/** `base` with some states replaced (null removes the entity; a function gets the old state). */
const states = (changes, from = base) => {
  const out = { ...from };
  Object.entries(changes).forEach(([id, v]) => {
    if (v == null) delete out[id];
    else out[id] = typeof v === 'function' ? v(out[id]) : v;
  });
  return out;
};
const attrs = (more) => (st) => ({ ...st, attributes: { ...st.attributes, ...more } });
const turn = (state, more = {}) => (st) => ({ ...st, state, attributes: { ...st.attributes, ...more } });

// Music Assistant: registry entries, devices and areas (the header names the room music plays in).
const REGISTRY = {
  entities: {
    'media_player.emergency_2': { entity_id: 'media_player.emergency_2', platform: 'music_assistant', device_id: 'dev_emergency' },
    'media_player.home_assistant_voice_097482_media_player_2': { entity_id: 'media_player.home_assistant_voice_097482_media_player_2', platform: 'music_assistant', device_id: 'dev_voice_ma' },
    'media_player.lg_webos_tv_oled77b46la_4': { entity_id: 'media_player.lg_webos_tv_oled77b46la_4', platform: 'music_assistant', device_id: 'dev_tv_ma' },
    'media_player.lg_webos_tv_oled48cx6lb': { entity_id: 'media_player.lg_webos_tv_oled48cx6lb', platform: 'music_assistant', device_id: 'dev_tv48_ma' },
    'media_player.home_assistant_voice_097482_media_player': { entity_id: 'media_player.home_assistant_voice_097482_media_player', platform: 'esphome', device_id: 'dev_voice' },
    'media_player.lg_webos_tv_oled77b46la_deuqljp_3': { entity_id: 'media_player.lg_webos_tv_oled77b46la_deuqljp_3', platform: 'webostv', device_id: 'dev_tv' },
  },
  devices: {
    dev_emergency: { id: 'dev_emergency', area_id: 'living_room' },
    dev_voice_ma: { id: 'dev_voice_ma', area_id: 'living_room' },
    dev_tv_ma: { id: 'dev_tv_ma', area_id: null },
    dev_tv48_ma: { id: 'dev_tv48_ma', area_id: null },
  },
  areas: { living_room: { area_id: 'living_room', name: 'Living Room' }, office: { area_id: 'office', name: 'Office' } },
  config: { latitude: 64.1, longitude: -21.9 }, // Reykjavik, for the moon
};

/** Hourly forecast from `start` (ms): one entry per item of `hours`: [condition, temp, precipitation, wind]. */
const hourly = (start, hours) =>
  hours.map(([condition, temperature, precipitation, wind_speed], i) => ({ datetime: iso(start + i * 36e5), condition, temperature, precipitation, wind_speed }));
const DAILY = [
  ['partlycloudy', 1.2, -3.1],
  ['snowy', -0.4, -4.8],
  ['cloudy', 2.6, -1.0],
  ['rainy', 4.1, 1.5],
  ['sunny', 0.3, null],
  ['fog', 1.0, -2.0],
].map(([condition, temperature, templow], i) => ({ datetime: iso(Date.parse('2026-12-17T12:00:00Z') + i * 864e5), condition, temperature, templow }));
const forecast = (hours) => ({ response: { 'weather.forecast_home': { forecast: hours } } });
const CALM = (start) =>
  hourly(start, [
    ['partlycloudy', -1.7, 0, 6.1], ['cloudy', -1.9, 0, 6.5], ['cloudy', -2.0, 0, 7.0], ['partlycloudy', -1.6, 0, 7.4], ['partlycloudy', -0.8, 0, 7.1],
    ['cloudy', 0.2, 0, 6.6], ['cloudy', 0.9, 0.1, 6.0], ['partlycloudy', 1.1, 0, 5.2], ['partlycloudy', 0.6, 0, 4.8], ['cloudy', 0.1, 0, 4.4],
    ['cloudy', -0.3, 0, 4.1], ['clear-night', -1.2, 0, 3.9], ['clear-night', -1.8, 0, 3.5],
  ]);

const LIBRARY = {
  playlist: {
    response: {
      items: [
        { uri: 'spotify://playlist/1', media_type: 'playlist', name: 'Friday night', image: '/api/image_proxy/playlist1.jpg', artists: [] },
        { uri: 'spotify://playlist/2', media_type: 'playlist', name: 'Christmas <classics> & more', artists: [] },
        { uri: 'spotify://playlist/3', media_type: 'playlist', name: 'Morning coffee', image: '/api/image_proxy/playlist3.jpg' },
      ],
    },
  },
  track: {
    response: {
      items: [
        { uri: 'spotify://track/5uuJruktM9fMdN9Va0DUMl', media_type: 'track', name: 'Play That Funky Music', artists: [{ name: 'Wild Cherry' }], image: '/api/image_proxy/track1.jpg' },
        { uri: 'spotify://track/5cwN1htZyoWqZCc33f3RfE', media_type: 'track', name: 'The High Road', artists: [{ name: 'Broken Bells' }, { name: 'Danger Mouse' }] },
      ],
    },
  },
};

const hass = (start, hours, more = {}) => ({
  ...REGISTRY,
  ws: {
    'weather.get_forecasts hourly': forecast(hours || CALM(start)),
    'weather.get_forecasts daily': forecast(DAILY),
    'music_assistant.get_library playlist': LIBRARY.playlist,
    'music_assistant.get_library track': LIBRARY.track,
    ...more,
  },
});

// --- Afternoon: everything busy -------------------------------------------------------------
const DAY = Date.parse('2026-12-17T13:20:00Z');
const dayClimate = (st, more = {}) => attrs({ specific_states: { ...st.attributes.specific_states, last_temperature_datetime: ago(15, DAY) }, ...more })(st);
/** The vacuum's track over the last 40 minutes as HA's history gives it (position sensor, minimal response). */
const TRACK = [
  [612, 15], [613, 15], [-928, 1537], [-3045, 1972], [-2456, -893], [-1486, -1371], [-1958, -2214], [-3860, -1874], [-4412, -3132], [-3173, -2879],
].map(([x, y], i) => ({ s: JSON.stringify({ x, y, a: 90 }), lu: (DAY - (40 - i * 4) * 6e4) / 1e3 }));
const dayBusy = states({
  'sun.sun': attrs({ elevation: 2.6, azimuth: 181.2 }),
  'weather.forecast_home': turn('sunny', { temperature: 1.4, humidity: 71, wind_speed: 3.2 }),
  'lock.aqara_smart_lock_u200_2': turn('locked'),
  [`vacuum.${V}robot_cleaner`]: turn('cleaning', { 'vacuum.sweep_mop_type': 3 }),
  [`sensor.${V}status`]: s('sweeping'),
  [`sensor.${V}battery_level`]: s('64.0', { unit_of_measurement: '%' }),
  [POS]: at(-2768, -2657, ago(1, DAY)),
  [`sensor.${W}operation_state`]: s('run', { friendly_name: 'Siemens Washer Operation State' }, { last_changed: ago(50, DAY) }),
  [`sensor.${W}remaining_program_time`]: s('0.75', { unit_of_measurement: 'h', device_class: 'duration' }),
  'sensor.hot_tub_power': s('1500', { unit_of_measurement: 'W' }),
  'script.open_downstairs_door': s('on', { friendly_name: 'Open downstairs door' }),
  'cover.aqara_curtain_driver_e1': s('open', { current_position: 40, device_class: 'curtain' }),
  'cover.aqara_curtain_driver_e1_2': s('closed', { device_class: 'curtain' }),
  'media_player.lg_webos_tv_oled77b46la_deuqljp_3': turn('off'),
  'media_player.emergency_2': turn('playing', { media_position: 120, media_position_updated_at: ago(10 / 60, DAY), shuffle: false }),
  'binary_sensor.living_room_presence_occupancy': s('on', { device_class: 'occupancy' }, { last_changed: ago(3 / 60, DAY) }),
  'binary_sensor.bathroom_presence_sensor_presence': s('on', { device_class: 'occupancy' }, { last_changed: ago(30, DAY) }),
  'climate.living_room_thermostat': (st) => dayClimate(st, { hvac_action: 'off' }),
  'climate.bathroom_bathroom_thermostat': (st) => dayClimate(st),
  'climate.office_office_thermostat': (st) => dayClimate(st),
  'climate.bedroom_thermostat': (st) => dayClimate(st, { hvac_action: 'heating', temperature: 21 }),
  'light.hue_color_spot_1': light('Bed 1', 'on', 200, null, 2700),
  'light.hue_color_spot_2': light('Bed 2', 'on', 40, null, 4000),
  'light.hue_play_1': light('Monitor light', 'on', 255, [80, 120, 255]),
  'light.bedroom': group('Bedroom', 'on', ['light.hue_color_spot_1', 'light.dimmable_light_1', 'light.hue_color_spot_2'], 120, null),
});

// --- Evening: moonlight, washer done, door open ---------------------------------------------------
const EVE = Date.parse('2026-12-17T20:30:00Z');
const eveClimate = (st) => attrs({ specific_states: { ...st.attributes.specific_states, last_temperature_datetime: ago(5, EVE) } })(st);
const evening = states({
  'sun.sun': attrs({ elevation: -40.2, azimuth: 290.1, next_rising: '2026-12-18T11:14:02+00:00', next_setting: '2026-12-18T15:34:20+00:00' }),
  'weather.forecast_home': turn('clear-night', { temperature: -4.2, humidity: 77, wind_speed: 1.4 }),
  'sensor.outside_temp_hum_sensor_temperature': s('-2.31', { unit_of_measurement: '°C' }),
  'binary_sensor.door_sensor_contact': s('on', { device_class: 'door' }, { last_changed: ago(2, EVE) }),
  [`vacuum.${V}robot_cleaner`]: turn('returning'),
  [`sensor.${V}status`]: s('go charging'),
  [`sensor.${V}battery_level`]: s('31.0', { unit_of_measurement: '%' }),
  [`sensor.${W}operation_state`]: s('finished', { friendly_name: 'Siemens Washer Operation State' }, { last_changed: ago(25, EVE) }),
  'input_boolean.laundry_waiting': s('on', { friendly_name: 'Laundry waiting' }),
  'switch.hot_tub': s('off', { friendly_name: 'Hot tub' }),
  'switch.scooter_charger': s('off', { friendly_name: 'Scooter charger' }),
  'media_player.emergency_2': turn('paused', { media_position: 61, media_position_updated_at: ago(4, EVE) }),
  'climate.living_room_thermostat': eveClimate,
  'climate.bathroom_bathroom_thermostat': eveClimate,
  'climate.office_office_thermostat': eveClimate,
  'climate.bedroom_thermostat': eveClimate,
  'light.outdoor_stringlight': s('off', { friendly_name: 'Outdoor stringlight' }),
  'light.christmas_light': s('on', { brightness: 255, friendly_name: 'Christmas light' }),
  'light.extended_color_light_2_3': light('Entry 1', 'on', 254, null, 3000),
  'light.extended_color_light_1_3': light('Entry 2', 'off'),
  'light.extended_color_light_3_3': light('Entry 3', 'off'),
  'light.entry': group('Entry', 'on', ['light.extended_color_light_1_3', 'light.extended_color_light_3_3', 'light.extended_color_light_2_3'], 254, null),
  'binary_sensor.entry_presence_occupancy': s('on', { device_class: 'occupancy' }, { last_changed: ago(1, EVE) }),
});

// --- Problems: smoke, jammed lock, vacuum error, thermostats in trouble -------------------------
const alerts = states({
  'binary_sensor.smoke_detector_smoke': s('on', { device_class: 'smoke' }),
  'lock.aqara_smart_lock_u200_2': turn('jammed'),
  [`vacuum.${V}robot_cleaner`]: turn('error'),
  [`sensor.${V}status`]: s('error'),
  [`sensor.${W}operation_state`]: s('error', { friendly_name: 'Siemens Washer Operation State' }),
  'input_boolean.laundry_waiting': s('on'),
  'weather.forecast_home': turn('exceptional'),
  'climate.living_room_thermostat': attrs({ specific_states: { last_temperature_datetime: ago(5), unavailable_underlying_entities: ['number.living_room_radiator_valve_opening_degree'] } }),
  'climate.bathroom_bathroom_thermostat': s('unavailable', { friendly_name: 'Bathroom thermostat' }),
  'climate.office_office_thermostat': attrs({ specific_states: { last_temperature_datetime: ago(8 * 60 + 10), unavailable_underlying_entities: [] } }),
  'climate.bedroom_thermostat': attrs({ safety_manager: { safety_state: 'on' } }),
  'media_player.emergency_2': s('unavailable', { friendly_name: 'Emergency' }),
  'cover.aqara_curtain_driver_e1': s('unavailable'),
});

// --- Everything offline ---------------------------------------------------------------------
const offline = Object.fromEntries(Object.entries(base).map(([id, st]) => [id, s('unavailable', { friendly_name: st.attributes.friendly_name })]));

const SHEET = '#sheet [data-act],#sheet [data-roff]';
// Long presses on the map: washer (laundry emptied), speaker (music popup), a light (its details).
const MAP_HOLDS = [
  { sel: '#b-wash', how: 'hold' },
  { sel: '#spk', how: 'hold' },
  { sel: '#fx1-0', how: 'hold' },
];

export default {
  tag: 'floorplan-panel-card',
  files: ['overview-panel', 'floorplan-panel', 'floorplan-panel-ui'],
  controls:
    '[data-act],[data-fx],[data-room],[data-more],[data-wash],[data-cover],[data-mu],[data-vac],[data-dn],[data-aoff],[data-rl],[data-alert],[data-roff],[data-seek],#alloff,input',
  actions: [...MAP_HOLDS, { sel: '[data-rl="1"]', how: 'hold' }, { sel: '[data-rl="0"]', how: 'slide' }],
  dom: true,
  time: '2026-12-17T04:15:00Z',
  timezone: 'Atlantic/Reykjavik',
  scenarios: [
    {
      name: 'now',
      about: 'Real states at 04:15: kitchen, living room and hallway lights on, TV on, music idle, vacuum docked, door unlocked. Calm forecast.',
      states: base,
      hass: hass(NOW),
    },
    {
      name: 'day-busy',
      about: 'Low winter sun: music playing, vacuum cleaning the living room (with its track), washer running, hot tub heating, bedroom heating, curtains half shut, someone just walked in.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
    },
    {
      name: 'evening',
      about: 'Clear night with the moon up: front door open, washer done and laundry waiting, vacuum heading home, music paused, Christmas light on.',
      time: iso(EVE),
      states: evening,
      hass: hass(EVE),
    },
    {
      name: 'alerts',
      about: 'Smoke, jammed lock, vacuum error, washer error, laundry waiting, a radiator offline, a thermostat offline, a stale sensor, safety mode, speaker offline.',
      states: alerts,
      hass: hass(NOW),
    },
    {
      name: 'offline',
      about: 'Every entity unavailable and no forecast.',
      states: offline,
      hass: { ...REGISTRY },
    },
    {
      name: 'weather-rain',
      about: 'Raining now, dry from 16:00.',
      time: iso(DAY),
      states: states({ 'weather.forecast_home': turn('rainy'), 'sun.sun': attrs({ elevation: 2.6, azimuth: 181.2 }) }),
      hass: hass(DAY, hourly(DAY - 18e5, [['rainy', 1, 1.2, 5], ['rainy', 1, 0.8, 5], ['pouring', 1, 2.1, 6], ['cloudy', 2, 0, 5], ['cloudy', 2, 0, 4]])),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'weather-snow-ahead',
      about: 'Before dawn, dry now, snow from 10:00.',
      time: '2026-12-17T08:05:00Z',
      states: states({ 'sun.sun': attrs({ elevation: -14.2 }) }),
      hass: hass(Date.parse('2026-12-17T08:00:00Z'), hourly(Date.parse('2026-12-17T08:00:00Z'), [['cloudy', -1, 0, 4], ['cloudy', -1, 0, 4], ['snowy', -2, 0.6, 5], ['snowy', -2, 1.1, 6]])),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'weather-snowing-wind',
      about: 'Snowing on the balcony; forecast dry but strong wind this evening.',
      time: '2026-12-17T14:50:00Z',
      states: states({ 'weather.forecast_home': turn('snowy', { wind_speed: 9 }) }),
      hass: hass(Date.parse('2026-12-17T14:00:00Z'), hourly(Date.parse('2026-12-17T14:00:00Z'), [['snowy', 0, 0.4, 9], ['cloudy', 0, 0, 12], ['cloudy', 0, 0, 17.4], ['windy', -1, 0, 16]])),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'sunset',
      about: 'Calm afternoon 40 minutes before sunset, nothing going on.',
      time: '2026-12-17T14:53:40Z',
      states: states({ 'sun.sun': attrs({ elevation: 0.9, azimuth: 214 }), 'switch.hot_tub': s('off') }),
      hass: hass(Date.parse('2026-12-17T14:00:00Z')),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'morning',
      about: 'Good morning line: dry forecast, a few lights.',
      time: '2026-12-17T09:30:00Z',
      states: states({ 'sun.sun': attrs({ elevation: -8.4, next_rising: '2026-12-17T11:13:15+00:00' }) }),
      hass: hass(Date.parse('2026-12-17T09:00:00Z')),
      controls: '[data-more]',
      actions: [],
    },
    {
      name: 'room-living',
      about: 'Living room sheet open: thermostat, six light fixtures, scenes, clean this room.',
      states: base,
      hass: hass(NOW),
      prep: [{ click: '[data-room="1"]' }],
      controls: SHEET,
      actions: [
        { sel: '#sheet [data-bar]', how: 'slide' },
        { sel: '#sheet [data-act="temp"]', how: 'click', wait: 1000 },
      ],
    },
    {
      name: 'room-bedroom',
      about: 'Bedroom sheet in the afternoon: heating, bed lights on, curtains, the vacuum cleaning elsewhere.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '[data-room="6"]' }],
      controls: SHEET,
      actions: [{ sel: '#sheet [data-bar]', how: 'slide' }],
    },
    {
      name: 'room-living-cleaning',
      about: 'Living room sheet while the vacuum cleans it: Return button.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '#rc1' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'room-entry',
      about: 'Entry sheet in the evening: door open, light on, motion.',
      time: iso(EVE),
      states: evening,
      hass: hass(EVE),
      prep: [{ click: '[data-room="3"]' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'room-balcony',
      about: 'Balcony sheet: hot tub, string lights, Christmas light.',
      states: base,
      hass: hass(NOW),
      prep: [{ click: '#rc8' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'room-office-offline',
      about: 'Office sheet with the thermostat and lights offline.',
      states: offline,
      hass: { ...REGISTRY },
      prep: [{ click: '[data-room="5"]' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'music',
      about: 'Music popup from the side panel: speakers, playlists, while music plays.',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '[data-mu="open"]' }],
      controls: '#mpop [data-mu],#mpop input,#mpop',
      actions: [{ sel: '#mpop [data-mu="tab"]', how: 'click', wait: 30 }],
    },
    {
      name: 'music-held',
      about: 'Music popup opened by holding the speaker on the map, nothing playing.',
      states: base,
      hass: hass(NOW),
      prep: [{ hold: '#spk' }],
      controls: '#mpop [data-mu],#mpop',
      actions: [],
    },
    {
      name: 'laundry',
      about: 'Laundry popup (the overview card) from the washer on the map, washer done.',
      time: iso(EVE),
      states: evening,
      hass: hass(EVE),
      prep: [{ click: '#b-wash' }, { wait: 100 }],
      controls: '#wpop,#wpop [data-act]',
      actions: [],
    },
    {
      name: 'classic',
      about: 'layout: classic (the old top bar, no side panel).',
      config: { layout: 'classic' },
      states: base,
      hass: hass(NOW),
      actions: MAP_HOLDS,
    },
    {
      name: 'classic-alerts',
      about: 'layout: classic with problems.',
      config: { layout: 'classic' },
      states: alerts,
      hass: hass(NOW),
      controls: '[data-more],#alloff,[data-act]',
      actions: [],
    },
    {
      name: 'phone',
      about: 'Phone (portrait): the map turned, side panel below it.',
      viewport: 'phone',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
    },
    {
      name: 'phone-room',
      about: 'Phone with the bedroom sheet open.',
      viewport: 'phone',
      time: iso(DAY),
      states: dayBusy,
      hass: hass(DAY, null, { 'history/history_during_period': { [POS]: TRACK } }),
      prep: [{ click: '#rc6' }],
      controls: SHEET,
      actions: [],
    },
    {
      name: 'phone-music',
      about: 'Phone with the music popup open.',
      viewport: 'phone',
      states: base,
      hass: hass(NOW),
      prep: [{ click: '[data-mu="open"]' }],
      controls: '#mpop [data-mu="close"],#mpop',
      actions: [],
    },
  ],
};
