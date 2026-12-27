// What an administrator can change by hand without the whole of the settings on the screen: a form for each thing.

import { say } from '../../../core/say.ts';
import type { Word } from '../../../core/languages.ts';
import { BackgroundForm } from '../background-form.ts';
import { ButtonsForm } from '../buttons-form.ts';
import { DevicesForm } from '../devices-form.ts';
import type { SetupForm } from '../form.ts';
import { FilmsForm, HomeForm, OrderForm } from '../home-form.ts';
import { IgnoredForm } from '../ignored-form.ts';
import type { SetupHass } from '../inventory.ts';
import type { PlanPictures } from '../plan/mode.ts';
import { PlanForm } from '../plan/plan-form.ts';
import { ReplaceForm } from '../replace-form.ts';
import { RoomEditor } from '../room-editor.ts';
import type { Home } from '../../../home/home.ts';
import type { Settings } from '../../../home/settings.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';

/** The form that a button of the page opens, by its data-a. `room` and `entity`: what it is about, if the button says. */
export function formFor(task: string | undefined, settings: Settings, hass: SetupHass, { room = '', entity }: DOMStringMap,
  pictures?: PlanPictures): SetupForm | undefined {
  switch (task) {
    case 'room': return new RoomEditor(settings, room, hass);
    case 'order': return new OrderForm(settings, hass);
    case 'devices': return new DevicesForm(settings, hass, entity);
    case 'buttons': return new ButtonsForm(settings, hass);
    case 'home': return new HomeForm(settings, hass);
    case 'films': return new FilmsForm(settings, hass);
    case 'background': return new BackgroundForm(settings, hass);
    case 'replace': return new ReplaceForm(settings, hass, entity);
    case 'ignored': return new IgnoredForm(settings, hass);
    case 'plan': return new PlanForm(settings, hass, pictures);
    default: return undefined;
  }
}

/** The ways to change something by hand. `forms`: the settings can be read, so there is something to change with one. */
export function tasksHtml(home: Home | undefined, forms: boolean) {
  const button = (task: string, icon: string, name: Word, about: Word) =>
    html`<button class="btn wide" data-a=${task}>${haIcon(icon)}<span>${say(name)}<small>${say(about)}</small></span></button>`;
  const group = (name: Word, ...buttons: unknown[]) => html`<h3>${say(name)}</h3><div class="tasks">${buttons}</div>`;
  const all = [button('edit', 'mdi:code-json', 'JSON editor', 'As text, for whoever knows JSON'), button('copy', 'mdi:content-copy', 'Copy all settings',
    'To keep, or for an LLM')];
  if (!forms || !home) return group('Advanced', ...all);
  return html`${group('Home [tab]', button('rooms', 'mdi:sofa', 'Rooms', 'Lights, heating, sensors, an alarm'),
      button('devices', 'mdi:devices', 'Devices', 'Add, change and take out'), button('plan', 'mdi:floor-plan', 'Floor plan', 'Drag things where they are'),
      button('buttons', 'mdi:gesture-tap-button', 'Buttons', 'Scripts and scenes for a tap'))}
    ${group('Appearance & behaviour', button('home', 'mdi:home-outline', 'General', 'Language, clock, weather, tabs'),
      button('background', 'mdi:palette-outline', 'Background style', 'The sky behind the cards'), button('films', 'mdi:movie-open-outline', 'Movie night',
        'Lights for films'),
      button('texts', 'mdi:translate', 'Texts', 'Every word on the screen'))}
    ${group('Maintenance', button('replace', 'mdi:swap-horizontal', 'Replace an entity', 'A new sensor or lamp for an old one'),
      home.ignoredFindings.length ? button('ignored', 'mdi:eye-off-outline', 'Ignored problems', 'Show a problem again') : '',
      button('dashboard', 'mdi:view-dashboard-outline', 'Make a dashboard', 'With the map or the small cards'))}
    <details class="advanced"><summary>${say('Advanced')}</summary><div class="tasks">${all}</div></details>`;
}

export const tasksCss = `
  .advanced{margin-top:20px}
  .tasks{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,195px),1fr));gap:8px}
  @container(max-width:560px){.tasks{grid-template-columns:repeat(2,minmax(0,1fr))}.tasks .btn{padding-inline:12px;gap:8px}}
  @container(max-width:340px){.tasks{grid-template-columns:minmax(0,1fr)}}
`;
