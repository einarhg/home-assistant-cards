// In which order the parts of the page come. A narrow page shows the overview above the directory, and the search below the button that adds:
// the keyboard and a screen reader go the same way, so there the parts are in another order on the page too, and not only moved by the styles.

/** Up to these widths the styles (workspace-styles.ts) move the directory below the overview, and the search below the title. */
const DIRECTORY_BELOW = 740, SEARCH_BELOW = 600;

export class Order {
  directoryBelow = false;
  searchBelow = false;
  private readonly page: HTMLElement;
  private readonly changed: () => void;
  private readonly watch = new ResizeObserver(() => { if (this.measure()) this.changed(); });

  constructor(page: HTMLElement, changed: () => void) {
    this.page = page;
    this.changed = changed;
  }

  start() {
    this.measure();
    this.watch.observe(this.page);
  }
  stop() { this.watch.disconnect(); }

  /** True when it is another order now. */
  private measure() {
    const width = this.page.clientWidth, { directoryBelow, searchBelow } = this;
    if (!width) return false;
    this.directoryBelow = width < DIRECTORY_BELOW;
    this.searchBelow = width < SEARCH_BELOW;
    return directoryBelow !== this.directoryBelow || searchBelow !== this.searchBelow;
  }
}
