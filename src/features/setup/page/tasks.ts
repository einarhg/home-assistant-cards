// What an administrator can change by hand without the whole of the settings on the screen: a form for each thing.

import { homeTopics, topics } from '../topics.ts';
import type { Topic } from '../topics.ts';
import { EDGE, FAINT, px, SKY, SOFT, TEXT, TYPE, WELL } from '../../../ui/styles.ts';
import { plain } from '../texts.ts';
import { say, sayCount } from '../../../core/say.ts';
import type { Word } from '../../../core/languages.ts';
import { BackgroundForm, NAMES } from '../background-form.ts';
import { ButtonsForm } from '../buttons-form.ts';
import { CollectionsForm } from '../collections-form.ts';
import { DevicesForm } from '../devices-form.ts';
import type { SetupForm } from '../form.ts';
import { FilmsForm, HomeForm } from '../home-form.ts';
import { IgnoredForm } from '../ignored-form.ts';
import type { SetupHass } from '../inventory.ts';
import type { PlanPictures } from '../plan/mode.ts';
import { PlanForm } from '../plan/plan-form.ts';
import { ReplaceForm } from '../replace-form.ts';
import { RoomsForm } from './rooms-page.ts';
import { RoomEditor } from '../room-editor.ts';
import type { Home } from '../../../home/home.ts';
import type { Settings } from '../../../home/settings.ts';
import { html, nothing } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';

/** The form that a button of the page opens, by its data-a. `room` and `entity`: what it is about, if the button says. */
export function formFor(task: string | undefined, settings: Settings, hass: SetupHass, { room = '', entity, topic }: DOMStringMap,
  pictures?: PlanPictures): SetupForm | undefined {
  switch (task) {
    case 'room': { const form = new RoomEditor(settings, room, hass); form.sections.selected = topic ?? ''; return form; }
    case 'rooms': return new RoomsForm(settings, hass);
    case 'devices': return new DevicesForm(settings, hass, entity);
    case 'buttons': return new ButtonsForm(settings, hass);
    case 'collections': return new CollectionsForm(settings, hass);
    case 'home': { const form = new HomeForm(settings, hass); form.sections.selected = topic ?? ''; return form; }
    case 'films': return new FilmsForm(settings, hass);
    case 'background': return new BackgroundForm(settings, hass);
    case 'replace': return new ReplaceForm(settings, hass, entity);
    case 'ignored': return new IgnoredForm(settings, hass);
    case 'plan': return new PlanForm(settings, hass, pictures);
    default: return undefined;
  }
}

/** The ways to change something by hand. `settings`: as far as they can be read, so there is something to change with a form. */
export function tasksHtml(home: Home | undefined, settings: Settings | undefined, query = '', advanced = false, extra = 0, active = '') {
  const words = plain(query.trim()).split(/\s+/).filter(Boolean);
  let total = extra;
  const button = (task: string, icon: string, name: Word, about: Word) => ({ task, icon, name: say(name), about: say(about) });
  const group = (name: Word, ...buttons: (ReturnType<typeof button> | undefined)[]) => {
    const label = say(name);
    const rows = buttons.map((item) => {
      if (!item) return '';
      const base = label + ' ' + item.name;
      const matches = (about: string) => {
        const text = plain(base + ' ' + about);
        return words.every(word => text.includes(word));
      };
      const sections: Topic[] = item.task === 'home' && settings ? homeTopics(settings) : topics[item.task as keyof typeof topics] ?? [];
      const found = matches('') ? [] : sections.filter(section => matches([section.title, ...section.names].map(name => say(name)).join(' ')));
      if (!found.length && !matches(item.about)) return '';
      const count = home && ({ rooms: home.rooms.length, devices: home.devices.length, buttons: home.actions.length,
        collections: home.collections?.length,
        plan: home.floors.length || undefined, films: home.films?.lamps.length || undefined, ignored: home.ignoredFindings.length } as
          Record<string, number | undefined>)[item.task];
      let hint = item.about;
      if (home && item.task === 'background') hint = say(NAMES[home.backgroundStyle]);
      if (home && item.task === 'films') hint = say(!home.films ? 'Set it up' : home.films.lamps.length ? 'Groups of lamps' : 'What plays the film');
      if (home && item.task === 'plan' && !home.floors.length) hint = say('Draw your first floor');
      const entry = (section?: Topic) => html`<button class="row" aria-current=${active === item.task ? 'page' : nothing}
        data-a=${active ? 'visit' : item.task} data-task=${active ? item.task : nothing} data-topic=${section?.id ?? nothing}>${haIcon(item.icon)}
        <span>${item.name}<small>
          ${section ? say(section.title) : hint}</small></span>
        ${count === undefined ? '' : html`<b>${count}</b>`}${item.task === 'copy' ? '' : haIcon('mdi:chevron-right')}</button>`;
      total += found.length || 1;
      return found.length ? found.map(entry) : entry();
    }).filter(Boolean);
    if (!rows.length) return '';
    const list = html`<div class="tasks">${rows}</div>`;
    if (name !== 'Advanced' || words.length || !settings || !home) return html`<section><h3>${label}</h3>${list}</section>`;
    return html`<details class="advanced" ?open=${advanced}><summary><span>${label}<small>${
      buttons.map((item) => item?.name).join(' · ')}</small></span></summary>${list}</details>`;
  };
  const all = [button('edit', 'mdi:code-json', 'JSON editor', 'As text, for whoever knows JSON'), button('copy', 'mdi:content-copy', 'Copy all settings',
    'To keep, or for an LLM')];
  if (!settings || !home) return group('Advanced', ...all);
  const groups = html`${group('Home [tab]', button('rooms', 'mdi:sofa', 'Rooms', 'Lights, heating, sensors, an alarm'),
      button('devices', 'mdi:devices', 'Devices', 'Add, change and take out'), button('plan', 'mdi:floor-plan', 'Floor plan', 'Drag things where they are'),
      button('buttons', 'mdi:gesture-tap-button', 'Buttons', 'Scripts and scenes for a tap'),
      button('collections', 'mdi:view-grid', 'Collections', 'Tabs and lists of your own'))}
    ${group('Appearance & behaviour', button('home', 'mdi:home-outline', 'General', 'Language, clock, weather, tabs'),
      button('background', 'mdi:palette-outline', 'Background style', 'The sky behind the cards'), button('films', 'mdi:movie-open-outline', 'Movie night',
        'Lights for films'),
      button('texts', 'mdi:translate', 'Texts', 'Every word on the screen'))}
    ${group('Maintenance', button('replace', 'mdi:swap-horizontal', 'Replace an entity', 'A new sensor or lamp for an old one'),
      home.ignoredFindings.length ? button('ignored', 'mdi:eye-off-outline', 'Ignored problems', 'Show a problem again') : undefined,
      button('dashboard', 'mdi:view-dashboard-outline', 'Make a dashboard', 'With the map or the small cards'))}
    ${group('Advanced', ...all)}`;
  const status = total ? sayCount(total, '{n} result|{n} results') : say('Nothing found');
  return html`<small role="status">${words.length ? status : ''}</small><div class="directory">
    ${!words.length ? html`<button class="row overview-link" data-a="overview"
    aria-current=${active ? nothing : 'page'}>${haIcon('mdi:home-variant-outline')}${say('Overview')}</button>` : ''}${groups}</div>`;
}

export const tasksCss = `
  .directory{display:grid;grid-template-columns:minmax(0,1fr);column-gap:${px(24)};padding-bottom:${px(12)}}
  .directory h3{margin:${px(20)} 0 ${px(8)}}
  .tasks .row{display:flex;align-items:center;gap:${px(12)};min-height:max(44px,${px(60)});text-align:left;line-height:1.4;
    font-weight:550;font-size:${TYPE.words};width:100%}
  .tasks .row+.row{border-top:1px solid ${EDGE}}
  .tasks .row>span{flex:1;min-width:0;overflow-wrap:anywhere}
  .tasks ha-icon,.lookup ha-icon{flex:none;--mdc-icon-size:${px(20)};color:${SKY}}
  .tasks ha-icon:last-child{color:${FAINT}}
  .tasks small,.advanced small{display:block;margin-top:${px(2)};font-weight:400}
  .tasks .row:is(:hover,:active){color:${SKY}}
  .lookup{display:flex;align-items:center;gap:${px(10)};margin:${px(16)} 0 0;padding:0 ${px(12)};
    background:${WELL};border:1px solid ${EDGE};border-radius:${px(14)}}
  .lookup input{flex:1;min-width:0;background:none;color:${TEXT};border:0;font:inherit;font-size:max(16px,${TYPE.words});min-height:${px(48)}}
  .lookup input::placeholder{color:${SOFT}}
  .lookup input::-webkit-search-cancel-button{display:none}
  .lookup:focus-within{border-color:${SKY}}
  .lookup .btn{min-width:44px;padding:0}
  .lookup input:placeholder-shown+.btn{display:none}
  .directory>.advanced{margin-top:${px(10)};border:none}
  .advanced[open] summary small{display:none}

`;
