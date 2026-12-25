// Movements that belong together, on one clock. They can turn back halfway, and nothing of them stays.

/** From one moment to another, in milliseconds since it began. */
export type Span = readonly [from: number, to: number];

export class Motion {
  private readonly length: number;
  private readonly parts: Animation[] = [];
  private readonly guests: Element[] = [];

  /** `length`: how long all of it takes, in milliseconds. */
  constructor(length: number) {
    this.length = length;
  }

  /**
   * Takes `el` from one look to another between two moments. Until then it has the first one, and from then on the second. Every part lasts
   * as long as the whole, which keeps them together. Waiting is in the keyframes, because browsers leave an `endDelay` to the processor.
   */
  add(el: Element, [first, second]: readonly [Keyframe, Keyframe], [from, to]: Span = [0, this.length], easing = 'linear') {
    const { length } = this;
    this.parts.push(el.animate([
      { ...first, offset: 0 }, { ...first, offset: from / length, easing }, { ...second, offset: to / length }, { ...second, offset: 1 },
    ], { duration: length, fill: 'both' }));
  }

  /** Puts something on the page that is only there while it moves. */
  bring(el: Element, into: Element) {
    this.guests.push(el);
    into.append(el);
  }

  /** From where everything is, back the way it came. reverse() would start at the end when nothing has moved yet. */
  turnBack() {
    for (const part of this.parts) part.playbackRate = -1;
  }

  /** Everything is as it would be without it. */
  cancel() {
    for (const part of this.parts) part.cancel();
    for (const guest of this.guests) guest.remove();
  }

  /** Waits until all of it is over. False when it was cancelled. */
  ended() {
    return Promise.all(this.parts.map(({ finished }) => finished)).then(() => true, () => false);
  }
}
