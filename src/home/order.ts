// Where the order of names in the settings is on the screen. In any other part it says nothing: JSON that was written by another program may have
// another one, and nobody changed anything.

/** `steps`: the parts of a path, with a device by its ID or its place in the list. A device's entities are its facts and buttons. */
export const isOrdered = (steps: readonly string[]) =>
  (steps.length === 1 && steps[0] === 'rooms') || (steps.length === 3 && steps[0] === 'devices' && ['controls', 'entities'].includes(steps[2]!));
