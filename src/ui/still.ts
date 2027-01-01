// Whoever asks for less motion gets a page that stands still, but for what somebody does on it. The device can ask for that, which goes for
// everything on it. Without that, a switch in the window behind the heart of the Home Map does it for the cards on this screen.

/** Where this browser remembers it. */
const CHOSEN = 'home-cards-less-motion';

export const deviceAsks = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

class LessMotion {
  /** Where nothing can be kept, it counts until the page is loaded again. */
  private chosen = false;
  private listeners = new Set<() => void>();

  constructor() {
    try { this.chosen = localStorage.getItem(CHOSEN) === 'on'; } catch { /* Storage may be forbidden. */ }
  }

  get here() { return this.chosen; }

  /** `changed` runs when somebody uses the switch. Returns what ends that. */
  listen(changed: () => void) {
    this.listeners.add(changed);
    return () => { this.listeners.delete(changed); };
  }

  toggle() {
    this.chosen = !this.chosen;
    try {
      if (this.chosen) localStorage.setItem(CHOSEN, 'on');
      else localStorage.removeItem(CHOSEN);
    } catch { /* full or forbidden */ }
    for (const changed of [...this.listeners]) changed();
  }
}
/** One for the whole page. A card that goes by it has the attribute `still` (base-card.ts), and `stillCss` does the rest. */
export const lessMotion = new LessMotion();

/** Whether nothing is to move in the card that this is in, or whose shadow root it is. */
export function still(within: Node) {
  const root = within.getRootNode();
  return deviceAsks() || (root instanceof ShadowRoot && root.host.hasAttribute('still'));
}
