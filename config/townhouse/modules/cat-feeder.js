// Somebody built this cat feeder: a bowl on a scale (grams), and a script that turns the drum. Empty means under 40 g.

/** @type {import('../../../src/devices/other/types.ts').PrivateOtherModule} */
export default ({ base, numberOf }) => ({
  read(hass, feeder) {
    const state = base.read(hass, feeder);
    const grams = numberOf(hass, feeder.entity);
    if (grams === null) return state;
    return { ...state, ...(grams < 40 ? { says: 'Bowl is empty', tone: 'attention' } : { says: 'Has food', tone: 'good' }) };
  },
  // Cleaning takes the drum apart, so it has no button here. One meal too many does no harm, but a tap by mistake is likely.
  buttons: () => [{ id: 'feed', name: 'Feed now', confirm: true }],
});
