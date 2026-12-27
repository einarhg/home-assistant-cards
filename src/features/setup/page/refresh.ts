// Draws the page again once Home Assistant's updates have come to rest. Each of them alone would be too often: the page looks through everything
// that the home has.

export class Refresh {
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly draw: () => void;

  constructor(draw: () => void) {
    this.draw = draw;
  }

  soon() {
    this.timer ??= setTimeout(() => {
      this.timer = undefined;
      this.draw();
    }, 750);
  }
  stop() {
    clearTimeout(this.timer);
    this.timer = undefined;
  }
}
