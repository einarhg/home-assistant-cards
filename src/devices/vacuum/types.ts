// What every robot vacuum module offers. The cards see only this: they never read a brand's words or call its actions.

import type { HassState, HassStates } from '../../core/ha.ts';
import type { Device, Room } from '../../home/home.ts';
import type { Call, Described } from '../facts.ts';
import type { MakeModule } from '../registry.ts';

export type Vacuum = Device<'vacuum'>;
export type Hass = HassStates | undefined;

/** A place on the robot's own map, in its own units. Heading in radians. */
export interface Place { x: number; y: number; heading?: number }

export interface VacuumState {
  /** A job is under way, short visits to the dock included. */
  cleaning: boolean;
  paused: boolean;
  returning: boolean;
  docked: boolean;
  error: boolean;
  offline: boolean;
  /** In the dock in the middle of a job. */
  resting: boolean;
  /** Works in the dock, so it may set off in a moment. */
  preparing: boolean;
  /** What it is doing, in the words of words.ts. A status the module doesn't know is shown as the robot gives it. */
  text: string;
  battery: number | null;
  charging: boolean;
  /** Of this clean, or the last one. */
  squareMetres: number | null;
  minutes: number | null;
  progress: number | null;
  /** Whether a mop is attached, or null for a robot that doesn't say. */
  mop: boolean | null;
  /** The room it is in, by its own name for it. */
  room: string;
}

/** The robot's own map, as it is now. */
export interface RobotMap {
  /** Every zone on it. */
  zones: string[];
  /** Another one for another map. */
  id?: string | undefined;
}

/** A setting with a few options, such as suction. */
export interface Choice {
  id: string;
  name: string;
  icon: string;
  options: { value: string; label: string }[];
  value: string;
  /** Vacuum, mop or both: the choice that Chores shows beside the map. */
  how?: boolean;
}
export interface Button { id: string; name: string; icon: string }
export interface Switch extends Button { on: boolean; quiet?: boolean }
export interface Part extends Button {
  /** What is left of it, 0–100, or null when unknown. */
  percent: number | null;
  left: string;
  reset: boolean;
}

export type VacuumCommand =
  | { do: 'start' | 'resume' | 'pause' | 'home' | 'locate' }
  | { do: 'rooms'; zones: string[] }
  | { do: 'job' | 'dock' | 'reset'; id: string }
  | { do: 'choose'; id: string; value: string }
  | { do: 'switch'; id: string; on: boolean };

export interface VacuumModule extends Described {
  kind: 'vacuum';
  read(hass: Hass, vacuum: Vacuum): VacuumState;
  /** The call for a command, or nothing when this robot can't. Then it gets no button either. */
  call(hass: Hass, vacuum: Vacuum, command: VacuumCommand): Call | undefined;
  /** The rooms it can clean on their own: the robot's zone for each. Rooms it knows as one share a zone. */
  zones(hass: Hass, vacuum: Vacuum, rooms: readonly Room[]): Record<string, string>;
  /** Its map now, or nothing when it doesn't say: then nobody is warned when the settings no longer fit it. */
  layout(hass: Hass, vacuum: Vacuum): RobotMap | undefined;
  choices(hass: Hass, vacuum: Vacuum): Choice[];
  switches(hass: Hass, vacuum: Vacuum): Switch[];
  /** Start buttons for one kind of clean. */
  jobs(hass: Hass, vacuum: Vacuum): Button[];
  /** Jobs the dock does. */
  dockJobs(hass: Hass, vacuum: Vacuum): Button[];
  parts(hass: Hass, vacuum: Vacuum): Part[];
  /** The sensor with its place, whose history draws the track, and how to read a state of it. */
  track(vacuum: Vacuum): { entity: string; dock?: string | undefined; read(state: Partial<HassState>): Place | null } | undefined;
  /** Every entity the cards must watch. */
  watches(vacuum: Vacuum): string[];
}
/** The code of a private module (docs/devices.md) exports this. */
export type PrivateVacuumModule = MakeModule<VacuumModule>;
