// Finding the control a tap or press was on.

/** `el` or its nearest ancestor below `root` that has attribute `attr`, or null. */
export const closestWith = (root, el, attr) => {
  while (el && el !== root && el.getAttribute) {
    if (el.hasAttribute(attr)) return el;
    el = el.parentNode;
  }
  return null;
};
