// The time and date the panels show, in the house's time zone.

/** { time "08:20", date in HA's language "Thursday 17 December", hour 0–23 } now, in `timeZone`. */
export function clock(timeZone: string | undefined, hass?: { locale?: { language?: string } } | null) {
  const now = new Date();
  const lang = (hass && hass.locale && hass.locale.language) || 'en-GB';
  try {
    return {
      time: new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', timeZone }).format(now),
      date: new Intl.DateTimeFormat(lang, { weekday: 'long', day: 'numeric', month: 'long', timeZone }).format(now),
      hour: parseInt(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone }).format(now), 10),
    };
  } catch (e) {
    // unknown time zone: the browser's own
    return { time: now.toTimeString().slice(0, 5), date: now.toDateString(), hour: now.getHours() };
  }
}

/** The hour now (0–23) in the home's time zone. */
export const hourNow = (timeZone: string | undefined) => clock(timeZone).hour;

export const greeting = (hour: number) => (hour < 5 ? 'Good night' : hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening');
