// What an administrator can change by hand without the whole of the settings on the screen: a form for each thing.

import { say } from '../../../core/say.ts';
import type { Word } from '../../../core/languages.ts';
import { BackgroundForm } from '../background-form.ts';
import { ButtonsForm } from '../buttons-form.ts';
import type { SetupForm } from '../form.ts';
import { IgnoredForm } from '../ignored-form.ts';
import type { SetupHass } from '../inventory.ts';
import { PlanForm } from '../plan-form.ts';
import { ReplaceForm } from '../replace-form.ts';
import { RoomEditor } from '../room-editor.ts';
import type { Home } from '../../../home/home.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';

/** The form that a button of the page opens, by its data-a. `room` and `entity`: what it is about, if the button says. */
export function formFor(task: string | undefined, settings: Settings, hass: SetupHass, { room = '', entity }: DOMStringMap): SetupForm | undefined {
  switch (task) {
    case 'room': return new RoomEditor(settings, room, hass);
    case 'buttons': return new ButtonsForm(settings, hass);
    case 'background': return new BackgroundForm(settings, hass);
    case 'replace': return new ReplaceForm(settings, hass, entity);
    case 'ignored': return new IgnoredForm(settings, hass);
    case 'plan': return new PlanForm(settings, hass);
    default: return undefined;
  }
}

/** The ways to change something by hand. `forms`: the settings can be read, so there is something to change with one. */
export function tasksHtml(home: Home | undefined, forms: boolean) {
  const button = (task: string, icon: string, name: Word) => html`<button data-a=${task}>${haIcon(`mdi:${icon}`)}${say(name)}</button>`;
  return html`<h3>${say('By hand')}</h3><div class="tasks">${forms && home ? [
    button('rooms', 'floor-plan', 'Rooms'), button('buttons', 'gesture-tap-button', 'Buttons'),
    home.floors.length ? button('plan', 'map-search-outline', 'Floor plan') : '', button('replace', 'swap-horizontal', 'Replace an entity'),
    button('dashboard', 'view-dashboard-outline', 'Make a dashboard'), button('background', 'palette-outline', 'Background style'),
    home.ignoredFindings.length ? button('ignored', 'eye-off-outline', 'What Home health ignores') : '', button('texts', 'translate', 'Texts'),
  ] : ''}${button('edit', 'code-json', 'All settings')}${button('copy', 'content-copy', 'Copy all settings')}</div>`;
}

export const tasksCss = `
  .tasks{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,190px),1fr));gap:8px}
  .tasks button{justify-content:flex-start;min-height:50px;padding:4px 14px;border-radius:14px;background:#070e2180;text-align:left}
  .tasks ha-icon{flex:none;--mdc-icon-size:20px;color:#9ccaff}
  @container(max-width:430px){.tasks{grid-template-columns:repeat(2,minmax(0,1fr))}.tasks button{padding:4px 10px;font-size:14px}}
`;
