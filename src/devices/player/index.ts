// Music players, whatever plays them.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import { devicesOf, mainPlayer } from '../../home/home.ts';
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

/** The player to show where there is place for one: the main one if it plays, else one that does or is paused, `picked`, or the main one. */
export function playerNow(hass: HassStates | undefined, home: Home, others = devicesOf(home, 'player').map(({ entity }) => entity), picked?: string | null) {
  const main = mainPlayer(home)?.entity;
  const first = (state: string) => (main && stateOf(hass, main) === state ? main : others.find((id) => stateOf(hass, id) === state));
  return first('playing') ?? first('paused') ?? (picked || main);
}

/** A speaker's short name: the home's, else Home Assistant's. */
export const speakerName = (home: Home, hass: HassStates | undefined, id: string) =>
  devicesOf(home, 'player').find((player) => player.entity === id)?.name ?? String(stateObj(hass, id)?.attributes?.friendly_name || id);
