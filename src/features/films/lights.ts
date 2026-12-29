// The lights for a film: the preset for the film itself, the one for a break, and the way back to how they were. A script of
// the home sets them. Whether something is saved to go back to, and which preset is on, are states in Home Assistant.

import { stateObj, stateOf } from '../../core/ha.ts';
import type { HassStates } from '../../core/ha.ts';
import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import type { Call } from '../../devices/facts.ts';
import type { Films } from '../../home/home.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import type { Attributes } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';

export const PRESETS = {
  film: ['Film', 'play'], intermission: ['Intermission', 'pause'], restore: ['Restore', 'restore'],
} as const satisfies Record<string, readonly [Word, string]>;
export type Preset = keyof typeof PRESETS;
export const isPreset = (name: string | undefined): name is Preset => !!name && Object.keys(PRESETS).includes(name);

/** How the lights are, for the menu and for the film's own controls. */
export function filmLights(hass: HassStates | undefined, films: Films) {
  const saved = !!stateObj(hass, films.saved);
  // The helper says "Film" or "Intermission", and something after a dot while the lights follow the player.
  const [on = '', follows] = saved ? stateOf(hass, films.mode).split(' · ') : [];
  return {
    /** The home has lights for films at all. */
    any: !!films.script && films.lamps.length > 0,
    saved, on: on.toLowerCase(), following: !!follows,
    /** The script is setting them. */
    busy: stateOf(hass, films.script) !== 'off',
    ready: films.lamps.every(({ lights }) => lights.every((id) => ['on', 'off'].includes(stateOf(hass, id)))),
  };
}

/** Whether a preset can be used now. */
export const canSet = ({ any, saved, busy, ready }: ReturnType<typeof filmLights>, preset: Preset) => any && !busy && ready && (preset !== 'restore' || saved);

export const presetCall = ({ script = '' }: Films, preset: Preset | 'follow' | 'manual'): Call => ['script', script.slice('script.'.length), { preset }];

/** The buttons, or none in a home without lights for films. `attrs`: how the card knows a tap on one. `waiting`: one was just used. */
export function presetsHtml(lights: ReturnType<typeof filmLights>, attrs: (preset: Preset) => Attributes, waiting = false) {
  if (!lights.any) return '';
  return html`${(Object.keys(PRESETS) as Preset[]).map((preset) => {
    const [name, icon] = PRESETS[preset];
    return html`<button class="btn" ${attributes(attrs(preset))} aria-pressed=${preset === 'restore' ? nothing : preset === lights.on}
      ?disabled=${waiting || !canSet(lights, preset)}>${haIcon(`mdi:${icon}`)}${
        say(preset === 'film' ? 'Film lights' : preset === 'intermission' ? 'Break lights' : name)}</button>`;
  })}`;
}
