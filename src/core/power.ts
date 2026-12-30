// Electric power, whatever unit a sensor has.

import { attrOf, numberOf } from './ha.ts';
import type { HassStates } from './ha.ts';
import { numberText } from './say.ts';

const WATTS: Readonly<Record<string, number | undefined>> = { mW: 0.001, W: 1, kW: 1000, MW: 1e6 };

/** A power in watts, or null when nobody knows it. An energy, such as kWh, is none: that is a sum over time. */
export function wattsOf(hass: HassStates | null | undefined, id?: string | null) {
  const [value, factor] = [numberOf(hass, id), WATTS[String(attrOf(hass, id, 'unit_of_measurement') ?? '')]];
  return value === null || factor === undefined ? null : value * factor;
}

export function powerSample(hass: HassStates | undefined, id: string | undefined, state: string) {
  const scale = WATTS[String(attrOf(hass, id, 'unit_of_measurement') ?? 'W')];
  return scale && state.trim() && Number.isFinite(Number(state)) ? Number(state) * scale : null;
}

export const powerText = (watts: number) =>
  (Math.abs(watts) >= 1000 ? `${numberText((watts / 1000).toFixed(2))} kW` : `${numberText(String(Math.round(watts)))} W`);
