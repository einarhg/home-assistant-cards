// What every appliance module offers: washers, dryers, dishwashers.

import type { HassStates } from '../../core/ha.ts';
import type { Device } from '../../home/home.ts';
import type { Call, Described } from '../facts.ts';
import type { MakeModule } from '../registry.ts';

export type Appliance = Device<'appliance'>;
export type Hass = HassStates | undefined;

export interface ApplianceState {
  running: boolean;
  paused: boolean;
  /** Done, and not started again. */
  finished: boolean;
  /** Starts later by itself. */
  scheduled: boolean;
  /** Waits for somebody. */
  attention: boolean;
  error: boolean;
  off: boolean;
  offline: boolean;
  /** 0–100, 0 when unknown. */
  progress: number;
  secondsLeft: number | null;
  /** Its own word for what it is doing, when that is none of these. */
  says?: string | undefined;
  /** The program in words, or '' when there is none. */
  program: string;
  /** How often it has run, or ''. */
  cycles: string;
}

/** A setting of the next job: the program first, then what the program allows. */
export interface ProgramChoice {
  id: string;
  name: string;
  options: { value: string; label: string }[];
  /** Said instead of a choice: the program fixes it or doesn't use it. */
  fixed?: string | undefined;
}

export type ApplianceCommand =
  | { do: 'start' | 'pause' | 'stop' | 'power' }
  | { do: 'choose'; id: string; value: string }
  /** Asks the appliance for its options again. */
  | { do: 'refresh' };

export interface ApplianceModule extends Described {
  kind: 'appliance';
  read(hass: Hass, appliance: Appliance): ApplianceState;
  /** The call for a command, or nothing when this appliance can't. Then it gets no button either. */
  call(hass: Hass, appliance: Appliance, command: ApplianceCommand): Call | undefined;
  /** `program` is one just picked, before the appliance reports it. */
  choices(hass: Hass, appliance: Appliance, program?: string): ProgramChoice[];
  /** Whether the appliance takes this value now. Some offer it only after a refresh. */
  accepts(hass: Hass, appliance: Appliance, id: string, value: string): boolean;
  /** Short facts about the next job, such as temperature and spin. */
  facts(hass: Hass, appliance: Appliance): string[];
}
/** The code of a private module (docs/devices.md) exports this. */
export type PrivateApplianceModule = MakeModule<ApplianceModule>;
