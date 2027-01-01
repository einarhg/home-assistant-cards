// Frozen format 2 examples. See v3.2.0 config/townhouse and v3.6.1 docs/devices.md.
// Keep these documents independent of today's settings generator and device defaults.
const dryer = { id: 'dryer', kind: 'appliance', type: 'dryer', room: 'utility', entity: 'sensor.demo_power', running_watts: 20 };
const washer = { id: 'washer', kind: 'appliance', type: 'washer', room: 'utility', entity: 'sensor.demo_cycle', module: 'home-connect' };
const rooms = { utility: { name: 'Utility' } };
export const earlier = [
  {
    release: '3.2.0', card: { type: 'custom:fancy-washer-card', device: 'dryer' }, status: 'Cooling down',
    settings: {
      version: 2, rooms,
      home: { language: 'en', adapters: [{ id: 'plug-dryer', kind: 'appliance', base: 'general',
        roles: [{ id: 'drum', domain: 'sensor' }], parameters: [{ id: 'cool', min: 60, max: 150 }] }] },
      devices: [washer, { ...dryer, module: 'plug-dryer', entities: { drum: 'sensor.demo_drum' }, parameters: [{ id: 'cool', value: 105 }] }],
      modules: { 'plug-dryer': `export default ({ base, numberOf }) => ({
  read(hass, device) {
    const state = base.read(hass, device);
    return numberOf(hass, device.entities.drum) > device.parameters[0].value
      ? { ...state, off: false, says: 'Cooling down' } : state;
  }
});` },
    },
  },
  {
    release: '3.6.1', card: { type: 'custom:fancy-washer-card', device: 'washer' }, status: 'Error',
    settings: {
      version: 2, rooms, home: { language: 'en' }, devices: [dryer, washer],
      modules: { 'home-connect': 'export default ({ base }) => ({ read: (hass, device) => ({ ...base.read(hass, device), error: true }) });' },
    },
  },
];
