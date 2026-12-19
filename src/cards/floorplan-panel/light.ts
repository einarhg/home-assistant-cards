// What a light fixture on the map shows: on, brightness, colour. A fixture is one light or several
// (a lamp with several bulbs); it counts as on when any of them is.

import { isMissing, stateObj, stateOf } from '../../shared/ha.ts';
import type { HassStates } from '../../shared/ha.ts';
import type { MapFixture } from './config.ts';
import { WARM_RGB, brightnessPct, lightRgb } from '../../shared/lights.ts';

/**
 * A fixture's state: na (all its lights unavailable), on, pct (brightness 1–100 of the brightest light),
 * rgb (colour of the first light that is on), and n of `of` lights on.
 */
type FixtureState =
  | { on: true; pct: number; rgb: number[]; n: number; of: number; na?: undefined }
  | { on: false; pct: 0; rgb: number[]; na?: true };

export function fixtureState(hass: HassStates | undefined, fixture: Pick<MapFixture, 'ids'>): FixtureState {
  const known = fixture.ids.filter((id) => stateObj(hass, id) && !isMissing(stateOf(hass, id)));
  const on = known.filter((id) => stateOf(hass, id) === 'on');
  if (!known.length) return { na: true, on: false, pct: 0, rgb: WARM_RGB };
  if (!on.length) return { on: false, pct: 0, rgb: WARM_RGB };
  return { on: true, pct: Math.max(...on.map((id) => brightnessPct(hass, id))), rgb: lightRgb(hass, on[0]), n: on.length, of: known.length };
}
