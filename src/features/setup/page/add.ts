// What can be added, behind the button in the top bar: each opens the form for it, with a new one begun.

import { say } from '../../../core/say.ts';
import type { Word } from '../../../core/languages.ts';
import type { Home } from '../../../home/home.ts';
import { html } from '../../../ui/html.ts';
import type { Html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';

interface Added {
  name: Word;
  icon: string;
  /** The page of the settings that it is on, and what is pressed there first. */
  page: string;
  first?: readonly DOMStringMap[];
}
const on = (mode: string, ...then: DOMStringMap[]) => [{ do: 'mode', mode }, ...then];

export const ADDS: Readonly<Record<string, Added>> = {
  room: { name: 'Add room', icon: 'sofa-outline', page: 'room' },
  'new-device': { name: 'Add a device', icon: 'devices', page: 'devices', first: [{ do: 'add' }] },
  'new-lamp': { name: 'Put a lamp on the plan', icon: 'ceiling-light-outline', page: 'plan', first: on('things') },
  'new-furniture': { name: 'Add furniture', icon: 'table-furniture', page: 'plan', first: on('furniture', { do: 'new-piece' }) },
  'new-opening': { name: 'Add a door, a window or a wall', icon: 'door', page: 'plan', first: on('walls') },
  'new-floor': { name: 'Add a floor', icon: 'layers-plus', page: 'plan', first: on('floor', { do: 'add-floor' }) },
  'first-floor': { name: 'Draw your first floor', icon: 'floor-plan', page: 'plan' },
  'new-button': { name: 'Add a button', icon: 'gesture-tap-button', page: 'buttons', first: [{ do: 'add' }] },
  'new-collection': { name: 'Add a collection', icon: 'view-grid-plus-outline', page: 'collections', first: [{ do: 'add' }] },
  'new-films': { name: 'Set up Movie night', icon: 'movie-open-outline', page: 'films', first: [{ do: 'start' }] },
  'new-dashboard': { name: 'Make a dashboard', icon: 'view-dashboard-outline', page: 'dashboard' },
};

/** What this home can have more of. Furniture needs a plan, and there is one menu for films. */
export function addsHtml({ floors, films }: Home): Html {
  const group = (name: Word, ...ids: (string | false)[]) => html`<section><h3>${say(name)}</h3>${ids.map((id) => {
    const one = id && ADDS[id];
    return one ? html`<button class="row" data-a="visit" data-task=${id}>${haIcon(`mdi:${one.icon}`)}<span>${say(one.name)}</span></button>` : '';
  })}</section>`;
  return html`${group('Home [tab]', 'room', 'new-device')}
    ${floors.length ? group('Floor plan', 'new-lamp', 'new-furniture', 'new-opening', 'new-floor') : group('Floor plan', 'first-floor')}
    ${group('Screens', 'new-button', 'new-collection', !films && 'new-films', 'new-dashboard')}`;
}
