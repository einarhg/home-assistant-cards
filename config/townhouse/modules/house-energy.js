// What the house takes from the grid, and what for. Its meter is above 0 while it takes power and below while it gives some back. The battery's sensor is
// above 0 while it charges. The car charges behind the same meter: that is a part of what the house uses, so it is named and never added.

const DAY = 86_400_000;

/** @type {import('../../../src/devices/other/types.ts').PrivateOtherModule} */
export default ({ base, stateObj, wattsOf, powerText }) => ({
  read(hass, house) {
    const state = base.read(hass, house);
    const { solar, battery, car } = house.entities ?? {};
    /**
     * Power never stands still for a day, unless it is 0: then its sensor is stuck, and what it says is no reading.
     * @param {string | undefined} id
     */
    const now = (id) => {
      const watts = wattsOf(hass, id), since = Date.parse(stateObj(hass, id)?.last_updated ?? '');
      return watts && Date.now() - since > DAY ? null : watts;
    };
    const [grid, sun, stored, charging] = [house.entity, solar, battery, car].map(now);
    if (grid == null) return wattsOf(hass, house.entity) == null ? state : { ...state, says: 'Its meter stands still', tone: 'attention', facts: [] };
    /**
     * A reading that isn't there is said to be missing. As 0 it would be a guess.
     * @param {string} name @param {number | null | undefined} watts
     */
    const line = (name, watts) => `${name} ${watts == null ? 'unknown' : powerText(watts)}`;
    // Only with every reading of the sum. No house uses less than nothing, or less than its car: then one of the readings is wrong.
    const uses = sun != null && stored != null ? grid + sun - stored : null, isWrong = uses != null && uses < Math.max(0, (charging ?? 0) * 0.95);
    return {
      ...state,
      says: !grid ? 'Nothing to or from the grid' : grid > 0 ? `Taking ${powerText(grid)}` : `Giving back ${powerText(-grid)}`,
      tone: grid < 0 ? 'good' : '',
      facts: [
        line('Solar panels', sun),
        stored != null && stored < 0 ? line('Battery gives', -stored) : line('Battery takes', stored),
        ...(isWrong ? ['These don’t add up, so one of them is wrong'] : uses != null ? [line('The house uses', uses)] : []),
        line('Of that the car', charging),
      ],
    };
  },
});
