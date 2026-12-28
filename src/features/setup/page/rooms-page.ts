// The rooms to pick one from, with their order and a new one.

import { say } from '../../../core/say.ts';
import type { Home } from '../../../home/home.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';

export function roomRows(home: Home | undefined) {
  const aboutOf = (room: Home['rooms'][number]) => roomAbout(home, room);
  return home?.rooms.map((room) => html`<button class="row" data-a="room" data-room=${room.id}>${haIcon(room.icon ?? 'mdi:floor-plan')}
      <span>${room.name}<small>${aboutOf(room)}</small></span>${haIcon('mdi:chevron-right')}</button>`);
}

function roomAbout(home: Home | undefined, room: Home['rooms'][number]) {
  const { id, light, climate } = room;
  const drawn = home?.floors.some(f => f.rooms.some(one => one.id === id));
  return [light && say('light'), climate && say('thermostat'), home?.floors.length && !drawn && say('not on the plan')].filter(Boolean).join(' · ');
}

export function roomsHtml(home: Home | undefined) {
  return html`<div class="listed"><button class="btn" data-a="room">${haIcon('mdi:plus')}${say('Add room')}</button>
    ${(home?.rooms.length ?? 0) > 1 ? html`<button class="btn" data-a="order">${haIcon('mdi:swap-vertical')}${say('Order of the rooms')}</button>` : ''}
    ${roomRows(home)}
    </div>
    <nav class="btns"><button class="btn" data-a="cancel">${say('Cancel')}</button></nav>`;
}
