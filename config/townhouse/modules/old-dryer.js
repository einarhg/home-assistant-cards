// The old dryer is on a plug that measures its power, and that is all it says. It seems off while the clothes are still too
// hot to take out. This home put a thermometer (°F) on the drum: `drum` in the entities of the dryer.

/** @type {import('../../../src/devices/appliance/types.ts').PrivateApplianceModule} */
export default ({ base, numberOf }) => ({
  read(hass, dryer) {
    const state = base.read(hass, dryer);
    const cool = dryer.parameters?.find(p => p.id === 'cool')?.value ?? 105;
    const hot = (numberOf(hass, dryer.entities?.drum) ?? 0) > cool;
    return state.off && hot ? { ...state, off: false, says: 'Cooling down' } : state;
  },
});
