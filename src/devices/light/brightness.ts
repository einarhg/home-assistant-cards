// Setting lights with a level bar.

import { say } from '../../core/say.ts';
import type { CardHost } from '../../ui/host.ts';
import { dragLevel } from '../../ui/level-bar.ts';
import type { LevelBar, LevelPointer } from '../../ui/level-bar.ts';
import { brightnessTargets, lightCall, lightMembers, switchLights } from './lights.ts';

type BrightnessHost = Pick<CardHost, 'hass' | 'call'>;
type LightTarget = string | readonly string[];

/** Snapshot the addressed bulbs on press, including groups whose ID stays the same. */
export function sameLightTargets(card: BrightnessHost, target: LightTarget) {
  const ids = typeof target === 'string' ? [target] : target;
  const key = () => lightMembers(card.hass, ids).sort().join(',');
  const initial = key();
  return () => !!initial && key() === initial;
}

export function setBrightness(card: BrightnessHost, entity_id: LightTarget, pct: number) {
  if (pct < 2) return card.call(...switchLights('off', entity_id));
  return card.call(...lightCall(entity_id, { brightness: pct }));
}

interface BrightnessOptions {
  preview?(value: number): void;
  finish?(value: number | null): void;
}

/** A brightness gesture previews locally, then sends one command on release. */
export function dragBrightness(
  bar: LevelBar, ev: LevelPointer | KeyboardEvent, card: BrightnessHost, target: LightTarget | undefined,
  { preview, finish }: BrightnessOptions = {},
) {
  ev.preventDefault();
  const ids = typeof target === 'string' ? [target] : target ?? [];
  const unchanged = sameLightTargets(card, ids);
  const value = bar.querySelector('.lvb-v');
  return dragLevel(bar, ev, {
    ...('key' in ev && { step: 2 }), // one percent counts as off
    onMove: (v) => {
      const pct = v < 2 ? 0 : v;
      bar.classList.toggle('on', pct > 0);
      if (value) value.textContent = pct ? pct + '%' : say('Off');
      if (preview) preview(pct);
    },
    onEnd: (v) => {
      const valid = v != null && bar.isConnected !== false && unchanged();
      const lights = valid ? brightnessTargets(card.hass, ids) : [];
      const pct = v == null || !lights.length ? null : v < 2 ? 0 : v;
      if (pct != null) setBrightness(card, typeof target === 'string' && lights.length === 1 ? lights[0]! : lights, pct);
      if (finish) finish(pct);
    },
  });
}
