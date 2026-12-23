/**
 * Two-tap confirm for risky buttons. The first tap arms the button for a few seconds
 * (the card shows "Tap again"); a second tap on the same button confirms.
 */
export class ConfirmTap {
  armed: string | null;
  ms: number;
  onExpire: () => void;
  private timer: ReturnType<typeof setTimeout> | undefined;

  /** `onExpire` runs when an armed button times out (the card redraws to drop "Tap again"). */
  constructor(onExpire: () => void, ms = 3000) {
    this.armed = null;
    this.ms = ms;
    this.onExpire = onExpire;
  }

  /** Returns true when this tap confirms `key`, false when it only armed it. */
  tap(key: string) {
    clearTimeout(this.timer);
    if (this.armed === key) {
      this.armed = null;
      return true;
    }
    this.armed = key;
    this.timer = setTimeout(() => {
      this.armed = null;
      this.onExpire();
    }, this.ms);
    return false;
  }

  isArmed(key: string) {
    return this.armed === key;
  }

  /** Disarms without confirming (another button was used). */
  clear() {
    clearTimeout(this.timer);
    this.armed = null;
  }
}
