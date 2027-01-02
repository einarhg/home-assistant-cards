// The meter of the house. Its readings are `flows` in the settings, and the tab Energy puts them together. This only knows better when one of them counts:
// power never stands still for a day, unless it is 0. Then the sensor is stuck, and what it says is no reading.

const DAY = 86_400_000;

/** @type {import('../../../src/devices/other/types.ts').PrivateOtherModule} */
export default ({ base, silentFor, wattsOf, powerText }) => {
  /** @param {Parameters<typeof wattsOf>[0]} hass @param {string | undefined} id */
  const isStuck = (hass, id) => !!wattsOf(hass, id) && (silentFor(hass, id) ?? 0) > DAY;
  return {
    read(hass, house) {
      const state = base.read(hass, house), grid = wattsOf(hass, house.entity);
      if (grid == null) return state;
      if (isStuck(hass, house.entity)) return { ...state, says: 'Its meter stands still', tone: 'attention', facts: [] };
      const says = !grid ? 'Nothing to or from the grid' : grid > 0 ? `Taking ${powerText(grid)}` : `Giving back ${powerText(-grid)}`;
      return { ...state, says, tone: grid < 0 ? 'good' : '' };
    },
    flows(hass, house) {
      return base.flows(hass, house).map((flow, n) => (isStuck(hass, house.flows?.[n]?.entity) ? { ...flow, watts: null, why: 'stale' } : flow));
    },
  };
};
