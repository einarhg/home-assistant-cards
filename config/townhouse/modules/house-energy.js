// What the house takes from the grid, and what for. Its meter is above 0 while it takes power and below while it gives some back. The battery's sensor is
// above 0 while it charges. The car charges behind the same meter: that is a part of what the house uses, so it is named and never added.

/** @type {import('../../../src/devices/other/types.ts').PrivateOtherModule} */
export default ({ base, wattsOf, powerText }) => ({
  read(hass, house) {
    const state = base.read(hass, house);
    const { solar, battery, car } = house.entities ?? {};
    const [grid, sun, stored, charging] = [house.entity, solar, battery, car].map((id) => wattsOf(hass, id));
    if (grid == null) return state;
    /**
     * A reading that isn't there is said to be missing. As 0 it would be a guess.
     * @param {string} name @param {number | null | undefined} watts
     */
    const line = (name, watts) => `${name} ${watts == null ? 'unknown' : powerText(watts)}`;
    return {
      ...state,
      says: grid > 0 ? `Taking ${powerText(grid)}` : `Giving back ${powerText(-grid)}`,
      tone: grid > 0 ? '' : 'good',
      facts: [
        line('Solar panels', sun),
        stored != null && stored < 0 ? line('Battery gives', -stored) : line('Battery takes', stored),
        // Only with every reading of the sum.
        ...(sun != null && stored != null ? [line('The house uses', grid + sun - stored)] : []),
        line('Of that the car', charging),
      ],
    };
  },
});
