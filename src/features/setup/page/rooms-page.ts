// The rooms to pick one from, with their order and a new one.

import { say } from '../../../core/say.ts';
import type { Home } from '../../../home/home.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';

export function roomsHtml(home: Home | undefined) {
  const drawn = new Set(home?.floors.flatMap(({ rooms }) => rooms.map(({ id }) => id)));
  const aboutOf = ({ id, light, climate }: Home['rooms'][number]) => [
    light && say('light'), climate && say('thermostat'), home?.floors.length && !drawn.has(id) && say('not on the plan'),
  ].filter(Boolean).join(' · ');
  return html`<div class="listed">${home?.rooms.map((room) => html`<button class="btn wide" data-a="room" data-room=${room.id}>${
    haIcon(room.icon ?? 'mdi:floor-plan')}
      <span>${room.name}<small>${aboutOf(room)}</small></span>${haIcon('mdi:chevron-right')}</button>`)}
    <button class="btn" data-a="room">${haIcon('mdi:plus')}${say('Add room')}</button>
    ${(home?.rooms.length ?? 0) > 1 ? html`<button class="btn" data-a="order">${haIcon('mdi:swap-vertical')}${say('Order of the rooms')}</button>` : ''}</div>
    <nav class="btns"><button class="btn" data-a="cancel">${say('Cancel')}</button></nav>`;
}
