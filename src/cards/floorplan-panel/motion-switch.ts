// The switch for less motion on this screen, in the window behind the heart (status-part.ts). Everybody has it, not only administrators.

import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { deviceAsks, lessMotion } from '../../ui/still.ts';

export function motionSwitch() {
  const already = deviceAsks(), on = already || lessMotion.here;
  return html`<button class="li to-motion" data-status="motion" role="switch" aria-checked=${on} ?disabled=${already}>${
    haIcon('mdi:motion-pause-outline')}<span>${say('Less motion')}<small>${
    say(already ? 'This device asks for it already' : 'Nothing moves by itself on this screen')}</small></span>${
    haIcon(`mdi:toggle-switch${on ? '' : '-off-outline'}`)}</button>`;
}
