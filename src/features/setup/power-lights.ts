// The part of the form for a room that says which lights go with its power button: all of them, with a tick that takes one out.

import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { lampState } from '../../devices/light/lamps.ts';
import { lightMembers } from '../../devices/light/lights.ts';
import { lampsIn, lightRow } from '../../devices/light/room-lights.ts';
import type { LightRow } from '../../devices/light/room-lights.ts';
import { readHome } from '../../home/home.ts';
import type { Surroundings } from '../../home/home.ts';
import { html, live } from '../../ui/html.ts';
import { SKY, SOFT } from '../../ui/styles.ts';

/** The lamps of a room as these settings have them. Nothing while there is a mistake in them. */
export function lampsOfRoom(hass: HassStates & Pick<Surroundings, 'areas'>, settings: unknown, id: string): LightRow | undefined {
  const { home } = readHome(settings, { areas: hass.areas });
  const room = home?.rooms.find((one) => one.id === id);
  return home && room && lightRow(hass, home, room);
}

/** The lights that the button leaves alone, after a lamp was taken out or put back (`goes`). */
export function apartWith(hass: HassStates, apart: readonly string[], lights: readonly string[], goes: boolean) {
  const bulbs = new Set(lightMembers(hass, lights));
  const others = apart.flatMap((id) => {
    const members = lightMembers(hass, [id]);
    return members.some((member) => bulbs.has(member)) ? members.filter((member) => !bulbs.has(member)) : [id];
  });
  return [...new Set(goes ? others : [...others, ...lights])];
}

/** A tick for each lamp. A room with one lamp has nothing to choose, unless it is taken out and may come back. */
export function powerLightsHtml(hass: HassStates, { lamps, apart }: LightRow) {
  const all = lampsIn({ lamps, apart });
  if (all.length < 2 && !apart.length) return '';
  return html`<fieldset class="goes"><legend>${say('Lights that go with its power button')}</legend>
    ${all.map((lamp) => {
      const { on, na } = lampState(hass, lamp);
      return html`<label><input type="checkbox" name="goes" value=${lamp.lights.join()} .checked=${live(!apart.includes(lamp))}>
        <span>${lamp.name}</span><small>${say(na ? 'Offline' : on ? 'On' : 'Off')}</small></label>`;
    })}
    ${lamps.length ? '' : html`<p class="note">${say('No light goes with it now, so the room has no power button. Each light has its own.')}</p>`}
    <p>${say('Lights you turn off here keep a button of their own.')}</p></fieldset>`;
}

export const powerLightsCss = `
  .goes{margin:0;padding:8px 14px 12px;min-width:0;border:1px solid #ffffff33;border-radius:12px}
  .goes legend{padding:0 6px}
  .room .goes label{display:flex;align-items:center;gap:12px;min-height:44px;cursor:pointer}
  .room .goes input{flex:none;margin:0;width:22px;height:22px;accent-color:${SKY}}
  .goes span{flex:1;line-height:1.4;min-width:0;overflow-wrap:anywhere}
  .goes small{color:${SOFT};font-size:14px;max-width:45%;overflow-wrap:anywhere;text-align:right}
  .goes p{margin:4px 0 0;font-size:14px;color:${SOFT}}
`;
