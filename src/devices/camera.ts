import { isMissing, stateOf } from '../core/ha.ts';
import type { HassStates } from '../core/ha.ts';
import { say } from '../core/say.ts';
import type { Device } from '../home/home.ts';

/** Recording and streaming are normal. Only the configured detectors light a camera. */
export function readCamera(hass: HassStates | undefined, camera: Device<'camera'>) {
  const state = stateOf(hass, camera.entity);
  const available = !isMissing(state) && state !== 'off';
  const person = camera.person ? stateOf(hass, camera.person) : 'off';
  const motion = camera.motion ? stateOf(hass, camera.motion) : 'off';
  const active = person === 'on' || motion === 'on';
  const quiet = available && person === 'off' && motion === 'off';
  const detection = person === 'on' ? say('Person detected') : motion === 'on' ? say('Motion') : '';
  const status = !available ? say(state === 'off' ? 'Off' : 'Offline') : active ? '' : quiet ? say('Ready')
    : say('{name} sensor offline', { name: say(person !== 'off' ? 'Person detection' : 'Motion') });
  return { icon: camera.icon ?? 'mdi:cctv', available, active, quiet, says: [detection, status].filter(Boolean).join(' · ') };
}
