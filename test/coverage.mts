// Keep a floor even when a fixture and its baseline are accidentally removed together.
export const minimumScenarios: Readonly<Record<string, number>> = {
  'fancy-cards': 35,
  'floorplan-panel': 39,
  'home-settings': 6,
  'lights-panel': 10,
  'overview-panel': 9,
  'room-panel': 22,
  'vacuum-panel': 13,
};

export function checkScenarios(card: string, names: string[], files: string[]) {
  const expected = new Set(['styles.css.txt']);
  for (const name of names) {
    const file = name + '.txt';
    if (!name.trim() || expected.has(file)) throw new Error(card + ': empty or duplicate scenario ' + name);
    expected.add(file);
  }
  const stale = files.filter((file) => file.endsWith('.txt') && !expected.has(file));
  if (stale.length) throw new Error(card + ': orphan snapshots: ' + stale.join(', '));
  const minimum = minimumScenarios[card];
  if (!minimum || names.length < minimum) throw new Error(card + ': missing scenario coverage');
}
