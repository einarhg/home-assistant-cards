// What every module offers for a device that is of no kind of its own: a mower, a charger, a camera, a cat feeder. It stays
// this small on purpose. A device that needs a screen or a drawing of its own is a new kind (docs/devices.md).

import type { HassStates } from '../../core/ha.ts';
import type { When } from '../../core/time.ts';
import type { Device } from '../../home/home.ts';
import type { Call, Described } from '../facts.ts';
import type { MakeModule } from '../registry.ts';
import type { Flow } from './flows.ts';

export type Other = Device<'other'>;
export type Hass = HassStates | undefined;

/** `active`: it is at work. `attention`: it waits for somebody. `problem`: something is wrong. `danger`: like smoke. The last three are warnings too. */
export type Tone = '' | 'active' | 'good' | 'attention' | 'problem' | 'danger';

export interface OtherState {
  offline: boolean;
  /** What it is doing, in a word or two. */
  says: string;
  tone: Tone;
  /** Used unless the settings name one. */
  icon: string;
  /** Short facts beside that, such as "Battery 62%". */
  facts: string[];
}

export interface OtherButton {
  id: string;
  name: string;
  /** Needs a second tap. */
  confirm?: boolean | undefined;
}

export interface OtherModule extends Described {
  kind: 'other';
  /** `when`: how the home writes a time. Without it there is no place for one. */
  read(hass: Hass, device: Other, when?: When): OtherState;
  /** The power that it measures now. The general module goes by `flows` in the settings, and another one may know better. */
  flows(hass: Hass, device: Other): Flow[];
  /** What can be pressed now, the most useful first. */
  buttons(hass: Hass, device: Other): OtherButton[];
  /** The call for one of its buttons, or nothing when this device can't. Then the button doesn't show. */
  call(hass: Hass, device: Other, button: string): Call | undefined;
}
/** The code of a private module (docs/devices.md) exports this. */
export type PrivateOtherModule = MakeModule<OtherModule>;
