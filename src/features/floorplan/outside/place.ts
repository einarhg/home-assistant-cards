// Directions on the screen: which way north, the wind and the light are on a plan as it lies there.

import { smooth } from '../../../core/num.ts';
import { moonPosition } from '../moon.ts';

/** A direction on the screen, of length 1. */
export type Way = readonly [right: number, down: number];
/** The light that casts shadows, and how strong it is: 0 to 1. */
export interface MoonOrSun { way: Way; height: number; light: number }

/** Where on Earth the home is. */
export interface Place { latitude?: number | undefined; longitude?: number | undefined }

/** `bearing`: degrees clockwise from north. `turned`: the plan is turned a quarter, against the clock. */
export function wayTo(bearing: number, { north, turned }: { north: number; turned: boolean }): Way {
  const angle = ((bearing + north) * Math.PI) / 180;
  const [right, down] = [Math.sin(angle), -Math.cos(angle)];
  return turned ? [down, -right] : [right, down];
}

/** The moon once it is dark: the higher and the fuller it is, the more light it gives. */
export function moonAt(now: number, place: Place, sunHeight: number, lies: Parameters<typeof wayTo>[1]): MoonOrSun {
  if (place.latitude == null || sunHeight > -4) return { way: [0, -1], height: 0, light: 0 };
  const { alt, az, frac } = moonPosition(now, place.latitude, Number(place.longitude));
  return { way: wayTo(az, lies), height: alt, light: smooth(0, 14, alt) * frac * smooth(-4, -10, sunHeight) };
}
