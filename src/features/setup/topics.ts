// Section names, search terms and field order come from the same groups.
import type { Word } from '../../core/languages.ts';
import { say } from '../../core/say.ts';
import { html } from '../../ui/html.ts';
import type { Html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { EDGE, TINT, SKY, SOFT, TYPE, px } from '../../ui/styles.ts';
import { HOME, ACTION, COLLECTION, FILMS } from './fields/home-labels.ts';
import { DEVICE } from './fields/device-labels.ts';
import { ROOM } from './fields/room-labels.ts';
import type { Label } from './fields/label.ts';
import type { Settings } from '../../home/settings.ts';

const namesOf = (field: Label): Word[] => [field.name, ...Object.values(field.inside ?? {}).flatMap(namesOf)];

function groups<T extends Record<string, Label>>(labels: T) {
  return (id: string, title: Word, icon: string, ...keys: (keyof T & string)[]) =>
    ({ id, title, icon, keys, names: keys.flatMap(key => namesOf(labels[key]!)) });
}
const room = groups(ROOM), general = groups(HOME), button = groups(ACTION), movie = groups(FILMS), collection = groups(COLLECTION);
export const identity = ['name', 'icon', 'room'];
export const topics = {
  devices: [
    { id: 'identity', title: 'Name & room', icon: 'devices', keys: identity, names: identity.map(key => (DEVICE.lock as Record<string, Label>)[key]!.name) },
    { id: 'connection', title: 'Connection', icon: 'link', keys: [], names: Object.values(DEVICE).flatMap(labels =>
      Object.entries(labels).flatMap(([key, field]) => identity.includes(key) || field.elsewhere ? [] : namesOf(field))) },
  ] as { id: string; title: Word; icon: string; keys: string[]; names: Word[] }[],
  rooms: [
    room('details', 'Room details', 'door', 'area', 'name', 'icon', 'outdoor', 'roofed', 'railing_height'),
    room('lights', 'Lights & scenes', 'lightbulb-outline', 'light', 'more_lights', 'lights_apart', 'favourite_scenes', 'scenes'),
    room('climate', 'Climate', 'thermometer', 'climate', 'temperature', 'humidity', 'valve', 'shower'),
    room('presence', 'Presence', 'motion-sensor', 'presence'),
    room('alarm', 'Wake-up alarm', 'alarm', 'alarm'),
  ],
  home: [
    general('time', 'Language & time', 'clock-outline', 'language', 'clock', 'time_zone'),
    general('map', 'Home Map', 'home-outline', 'main_room', 'tabs', 'guest_mode'),
    general('weather', 'Weather', 'weather-partly-cloudy', 'outside', 'weather', 'weather_warnings'),
    general('lights', 'Lights & climate', 'lightbulb-outline', 'separate_lights', 'climate_modes', 'thermostat_low_battery'),
    general('energy', 'Energy', 'home-lightning-bolt-outline', 'flows_complete'),
    general('photos', 'Photos when nobody uses the screen', 'image-multiple-outline', 'photos'),
    general('panels', 'Where the room panels lead', 'tablet', 'pages'),
    general('lock', 'Settings lock', 'lock-outline', 'settings_lock'),
    general('modules', 'Module settings', 'puzzle-outline', 'adapters'),
  ],
  buttons: [
    button('look', 'Appearance', 'palette-outline', 'name', 'short', 'icon', 'colour'),
    button('run', 'What it runs', 'play', 'run', 'message'),
    button('confirm', 'Confirmation', 'gesture-tap', 'confirm'),
    button('show', 'Where it shows', 'eye-outline', 'show', 'rooms'),
  ],
  collections: [
    collection('look', 'Appearance', 'palette-outline', 'name', 'icon'),
    collection('show', 'Where it shows', 'eye-outline', 'map'),
    collection('sections', 'What is in it', 'format-list-bulleted', 'sections'),
  ],
  films: [
    movie('play', 'Playback', 'play', 'name', 'room', 'tv', 'player', 'start_script', 'module'),
    movie('lights', 'Lighting', 'lightbulb-outline', 'script', 'saved', 'lamps', 'start_lights'),
    movie('more', 'More', 'dots-horizontal', 'levels', 'mode', 'artwork'),
  ],
};
export type Topic = typeof topics[keyof typeof topics][number];
/** The parts of General. What a private module takes is only asked of a home that has one. */
export const homeTopics = ({ home, modules = {} }: Settings) =>
  topics.home.filter(({ id }) => id !== 'modules' || home?.adapters || Object.keys(modules).length);

export class Sections {
  selected = '';

  html(items: Topic[], content: (item: Topic) => Html, summaries: Record<string, string> = {}) {
    return html`<div class="topics" style=${`--rows:${items.length}`}>${items.map(item => {
      const { id, title, icon } = item, open = (this.selected || items[0]?.id) === id;
      return html`<section class="topic"><button class="row" data-do="topic" data-topic=${id} aria-expanded=${open}
        aria-controls=${'part-' + id}>${haIcon('mdi:' + icon)}<span>${say(title)}
        <small>${summaries[id] ?? item.names.filter(name => name !== title).slice(0, 2).map(name => say(name)).join(' · ')}</small></span>
        ${haIcon(open ? 'mdi:chevron-up' : 'mdi:chevron-down')}</button>
        <div class="room part" id=${'part-' + id} ?hidden=${!open}>${content(item)}</div></section>`;
    })}</div>`;
  }
}
// On a wide card the form spans the rows of the list and one more, which takes what a tall form needs beyond them.
export const topicCss = `
  .topics,.split{display:grid;grid-template-columns:minmax(0,1fr);align-items:start}
  .row:is([data-do=topic],[data-do=open],[data-a=room])>*{position:relative}
  .room.part[hidden]{display:none}
  .entry{display:flex;align-items:center;gap:4px;border-top:1px solid ${EDGE}}
  .listed .entry>.row[data-do=open]:not(.btn){flex:1;min-width:0;border-top:0}
  .topic>.row,.listed .row:is([data-a],[data-do=open]){display:flex;align-items:center;width:100%;text-align:left;gap:${px(10)};
    min-height:max(44px,${px(60)});padding:${px(10)};font-size:${TYPE.words};font-weight:550;border-top:1px solid ${EDGE}}
  .row:is([data-do=topic],[data-do=open],[data-a=room])>span{flex:1;min-width:0;overflow-wrap:anywhere}
  .row:is([data-do=topic],[data-do=open],[data-a=room]) small{display:block;font-size:${TYPE.small};font-weight:400;color:${SOFT};margin-top:2px}
  .row:is([data-do=topic],[data-do=open],[data-a=room]) ha-icon{flex:none;color:${SKY};--mdc-icon-size:${px(20)}}
  .row:is([data-do=topic],[data-do=open],[data-a=room])[aria-expanded=true]{color:${SKY};position:relative}
  .row:is([data-do=topic],[data-do=open],[data-a=room])[aria-expanded=true]::before{content:"";position:absolute;inset:0;pointer-events:none;
    border:1px solid;border-radius:${px(16)};${TINT};opacity:.45}
  .topic .part{margin:12px 0 20px}
  @container(min-width:640px){
    .topics,.picker-list:has(.part){grid-template-columns:clamp(200px,33%,264px) minmax(0,1fr);column-gap:${px(24)}}
    .topics,.picker-list:has(.part){grid-template-rows:repeat(var(--rows),min-content) 1fr}
    .topic,.picker-list>section{display:contents}
    .topic>.row,.picker-list>section>.entry{grid-column:1}
    .topic>.row>ha-icon:last-child{display:none}
    .topics .part,.picker-list .part{grid-column:2;grid-row:1 / span calc(var(--rows) + 1);margin:0;min-width:0}
  }`;

export function focusEditor(root: ShadowRoot, next?: string, topic?: string, lamp?: string) {
  const group = topic && root.querySelector<HTMLElement>(`.topics [data-topic="${CSS.escape(topic)}"]`);
  const section = topic && root.querySelector<HTMLElement>(`[data-group-id="${CSS.escape(topic)}"]`);
  if (section) {
    section.querySelector<HTMLElement>('input,select,button,textarea')?.focus();
    section.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (next === '' && !group) {
    root.querySelector('.picker-list .part')?.scrollIntoView({ block: 'nearest' });
    return;
  }
  if (group && next !== '') {
    const more = root.getElementById('part-' + topic)?.querySelector('details');
    if (more) more.open = true;
  }
  const first = ':is(.room,.listed,.plan,.entities,.modes) :is(select,input,button,[role=button]):not([data-topic]),textarea,.find input';
  const lampControl = lamp && root.querySelector<HTMLElement>(`.goes input[value="${CSS.escape(lamp)}"]`);
  const control = lampControl || group || root.querySelector<HTMLElement>(next || first);
  control?.focus({ preventScroll: !next && !group });
  if (group || next) control?.scrollIntoView({ block: 'nearest' });
}
