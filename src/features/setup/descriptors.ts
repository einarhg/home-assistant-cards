// The module choices and entity roles used by both inspection and settings forms.
import { applianceModules } from '../../devices/appliance/index.ts';
import type { Described } from '../../devices/facts.ts';
import { otherModules } from '../../devices/other/index.ts';
import { filmModules } from '../../devices/player/film.ts';
import { playerModules } from '../../devices/player/index.ts';
import { vacuumModules } from '../../devices/vacuum/index.ts';
import type { Settings } from '../../home/settings.ts';

type Device = NonNullable<Settings['devices']>[number];
/** The modules of a kind of device. The general one is what a device has without a choice. */
export const modulesOf = (kind: unknown): readonly Described[] =>
  (kind === 'vacuum' ? vacuumModules : kind === 'appliance' ? applianceModules : kind === 'player' ? playerModules : kind === 'other' ? otherModules : []);

export const builtIns = (kind: unknown): readonly { id: string; name: string }[] => (kind === 'film' ? filmModules : modulesOf(kind));

/** The entities that the module of a device can use, by what for. */
export function rolesOf({ kind, module }: Pick<Device, 'kind'> & { module?: string | undefined }, settings?: Settings) {
  const all = modulesOf(kind);
  const spec = settings?.home?.adapters?.find(a => a.id === module && a.kind === kind);
  const base = (all.find(({ id }) => id === (spec?.base ?? module ?? 'general')) ?? all.find(({ id }) => id === 'general'))?.roles ?? {};
  const own = Object.fromEntries((spec?.roles ?? []).map(({ id, domain }) => [id, { domain, ends: /$^/, about: id }]));
  return { ...base, ...own };
}
