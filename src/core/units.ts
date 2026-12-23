// How this Home Assistant shows numbers and times: its unit system, and the language and clock of whoever is signed in.
// Sensors, thermostats and weather already report in its units. What the code compares or colours is in °C inside.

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

/** `clock` is the home's own wish: '12' or '24'. */
export function unitsOf({ config, locale }: UnitSource = {}, clock?: string): Units {
  const { temperature, area, length } = config?.unit_system ?? {};
  const language = locale?.language || 'en-GB';
  const wish = clock ?? locale?.time_format;
  // Home Assistant follows the language, or with "system" the computer, unless the profile says 12 or 24.
  const speaks = wish === 'system' ? undefined : language;
  const hour12 = wish === '12' || (wish !== '24' && !!new Intl.DateTimeFormat(speaks, { hour: 'numeric' }).resolvedOptions().hour12);
  return {
    temperature: temperature === '°F' ? '°F' : '°C', area: area === 'ft²' || (!area && length === 'mi') ? 'ft²' : 'm²',
    language: language === 'en' && !hour12 ? 'en-GB' : language, hour12,
  };
}

export const celsius = (t: number, { temperature }: Pick<Units, 'temperature'>) => (temperature === '°F' ? ((t - 32) * 5) / 9 : t);
export const fromCelsius = (t: number, { temperature }: Pick<Units, 'temperature'>) => (temperature === '°F' ? (t * 9) / 5 + 32 : t);
export const areaText = (squareMetres: number, { area }: Pick<Units, 'area'>) =>
  (area === 'ft²' ? `${Math.round(squareMetres * 10.7639)} ft²` : `${squareMetres.toFixed(1)} m²`);
