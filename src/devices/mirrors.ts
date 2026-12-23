// Integrations that show a device a second time, and ones whose devices come and go. Home health groups the first and
// is easy on the second.

/** Pairs of integrations that show the same device. Only joined when name, area and (if asked) model are the same. */
const PAIRS: readonly { platforms: readonly [string, string]; sameModel?: boolean }[] = [
  { platforms: ['hue', 'matter'], sameModel: true },
  { platforms: ['music_assistant', 'webostv'] },
];
/** Their players disconnect when idle. */
const MEDIA = ['music_assistant', 'plex', 'cast'];

export const isMirrored = (a: { platform?: string | undefined; model?: string | null | undefined }, b: typeof a) =>
  PAIRS.some(({ platforms: [p, q], sameModel }) => (a.platform === p && b.platform === q || a.platform === q && b.platform === p) &&
    (!sameModel || !!a.model && a.model === b.model));
export const comesAndGoes = (platform?: string) => MEDIA.includes(platform ?? '');
