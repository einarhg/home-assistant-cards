// How this Home Assistant shows numbers and times: its unit system, and the language and clock of whoever is signed in.
// Sensors, thermostats and weather already report in its units. What the code compares or colours is in °C inside.

import { languageFor } from './languages.ts';
import { numberText } from './say.ts';

export interface Units {
  temperature: '°C' | '°F';
  area: 'm²' | 'ft²';
  language: string;
  hour12: boolean;
}

export interface UnitSource {
  config?: { unit_system?: { temperature?: string; area?: string; length?: string } } | undefined;
  locale?: { language?: string; time_format?: string } | undefined;
}

/** The home's own wishes: another language than the profile's, and '12' or '24' hours. */
interface Wishes { language?: string | undefined; clock?: string | undefined }

export function unitsOf({ config, locale }: UnitSource = {}, own: Wishes = {}): Units {
  const { temperature, area, length } = config?.unit_system ?? {};
  const language = own.language ?? (locale?.language || 'en-GB');
  // Home Assistant follows the language, or with "system" the computer, unless the profile says 12 or 24.
  const wish = own.clock ?? locale?.time_format;
  const speaks = wish === 'system' ? undefined : language;
  const usual = (speaks && languageFor(speaks)?.file?.clock) ?? (new Intl.DateTimeFormat(speaks, { hour: 'numeric' }).resolvedOptions().hour12 ? '12' : '24');
  const hour12 = (wish === '12' || wish === '24' ? wish : usual) === '12';
  return {
    temperature: temperature === '°F' ? '°F' : '°C', area: area === 'ft²' || (!area && length === 'mi') ? 'ft²' : 'm²',
    language: language === 'en' && !hour12 ? 'en-GB' : language, hour12,
  };
}

export const celsius = (t: number, { temperature }: Pick<Units, 'temperature'>) => (temperature === '°F' ? ((t - 32) * 5) / 9 : t);
export const areaText = (squareMetres: number, { area }: Pick<Units, 'area'>) =>
  (area === 'ft²' ? `${Math.round(squareMetres * 10.7639)} ft²` : `${numberText(squareMetres.toFixed(1))} m²`);
