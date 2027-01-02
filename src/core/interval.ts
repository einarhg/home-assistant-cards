/** An owner may ask for updates on every draw. The first starts the clock and stop ends it. */
export class Interval {
  private timer: ReturnType<typeof setInterval> | undefined;
  private readonly period: number;
  private readonly tick: () => void;

  constructor(period: number, tick: () => void) {
    this.period = period;
    this.tick = tick;
  }

  start() {
    this.timer ??= setInterval(this.tick, this.period);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
  }
}
