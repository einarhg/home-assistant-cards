// Music players, whatever plays them.

import { stateObj } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { devicesOf } from '../../home/home.ts';
import type { Device, Home } from '../../home/home.ts';
import { ownModules } from '../../home/modules.ts';
import { musicAssistant } from './music-assistant.ts';
import type { PlayerModule } from './types.ts';

export type Player = Device<'player'>;

/** The project's modules. A new one is a file and a line here. */
export const playerModules: readonly PlayerModule[] = [musicAssistant];

/** The library behind a player, or nothing: then its picture opens Home Assistant's details. */
export const libraryOf = (player: Pick<Player, 'module'> | undefined): PlayerModule | undefined => {
  if (!player?.module) return undefined;
  return ([...ownModules('player') as unknown as PlayerModule[], ...playerModules]).find(({ id }) => id === player.module);
};

/** A speaker's short name: the home's, else Home Assistant's. */
export const speakerName = (home: Home, hass: HassStates | undefined, id: string) =>
  devicesOf(home, 'player').find((player) => player.entity === id)?.name ?? String(stateObj(hass, id)?.attributes?.friendly_name || id);
