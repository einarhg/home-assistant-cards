// Home Connect through Home Assistant's own integration: Bosch, Siemens, Neff, Gaggenau and others. It says what it is doing in the
// same words as Home Connect Direct, and has other names for its programs and buttons. The names were read from the
// integration's source, not from a machine. It has no button that starts a program, only one that goes on after a pause.

import type { Word } from '../../core/languages.ts';
import { usesPlatform } from '../facts.ts';
import type { Role } from '../facts.ts';
import { homeConnect } from './home-connect.ts';
import type { ApplianceModule } from './types.ts';

const role = (domain: string, ends: RegExp, about: Word): Role => ({ domain, ends, about });

export const homeConnectCloud: ApplianceModule = {
  ...homeConnect,
  id: 'home-connect-cloud',
  name: 'Home Connect through Home Assistant’s own integration',
  roles: {
    power: role('switch', /_power$/, 'Turns it on and off'),
    active_program: role('select', /_active_program$/, 'The program that runs'),
    program: role('select', /_selected_program$/, 'The program for the next job'),
    progress: role('sensor', /_program_progress$/, 'How far it is'),
    time_left: role('sensor', /_program_finish_time$/, 'When it finishes'),
    pause: role('button', /_pause_program$/, 'Pauses it'),
    resume: role('button', /_resume_program$/, 'Goes on after a pause'),
    stop: role('button', /_stop_program$/, 'Stops it'),
  },
  fits: (device) => (usesPlatform(device, 'home_connect') ? 2 : 0),

  call(hass, appliance, command) {
    if (command.do !== 'start') return homeConnect.call(hass, appliance, command);
    const { resume } = appliance.entities ?? {};
    return resume && homeConnect.read(hass, appliance).paused ? ['button', 'press', { entity_id: resume }] : undefined;
  },
  // Temperature and spin are no choices of their own here.
  facts: () => [],
};
