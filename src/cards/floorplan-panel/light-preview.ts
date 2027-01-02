import { lightTree } from '../../devices/light/lights.ts';
import type { MapHass } from './model.ts';

/** The states with some lights at another level. */
function atLevel(hass: MapHass, ids: readonly string[], level: number): MapHass {
  const states = { ...hass.states };
  for (const id of lightTree(hass, ids).ids) {
    const s = states[id];
    if (!s || s.state === 'unavailable') continue;
    states[id] = { ...s, state: level ? 'on' : 'off', attributes: { ...s.attributes, brightness: level ? Math.round(level * 2.55) : null } };
  }
  return { ...hass, states };
}

/** A held slider temporarily overrides the drawing, never the reported device states. */
export class LightPreview {
  private value: { ids: readonly string[]; level: number } | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  show(ids: readonly string[], level: number) {
    clearTimeout(this.timer);
    this.value = { ids, level };
  }

  apply(hass: MapHass | undefined) {
    return hass && this.value ? atLevel(hass, this.value.ids, this.value.level) : hass;
  }

  /** Leave time for the device to report its new level. A new drag supersedes this one. */
  release(expired: () => void) {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => {
      this.reset();
      expired();
    }, 800);
  }

  reset() {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.value = undefined;
  }
}
