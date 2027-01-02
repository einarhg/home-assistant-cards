// The rooms to pick one from, with their order and a new one.

import { draftHome } from '../draft-home.ts';
import { DraftForm } from '../form.ts';
import { sorted, sortHandle } from '../sorting.ts';
import { say } from '../../../core/say.ts';
import type { Home } from '../../../home/home.ts';
import { html } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';

export function roomRows(home: Home | undefined) {
  return home?.rooms.map(room => roomRow(home, room));
}

function roomRow(home: Home, room: Home['rooms'][number]) {
  const { id, light, climate } = room;
  const drawn = home.floors.some(f => f.rooms.some(one => one.id === id));
  const about = [light && say('light'), climate && say('thermostat'), home.floors.length && !drawn && say('not on the plan')];
  return html`<button class="row" data-a="room" data-room=${id}>${haIcon(room.icon ?? 'mdi:floor-plan')}
      <span>${room.name}<small>${about.filter(Boolean).join(' · ')}</small></span>${haIcon('mdi:chevron-right')}</button>`;
}

const ROOMS = 'rooms';

export class RoomsForm extends DraftForm {
  readonly title = say('Rooms');

  override act({ do: what, at, n, to }: DOMStringMap) {
    if (what !== 'sort' || at !== ROOMS) return;
    const rooms = sorted(Object.entries(this.draft.rooms), Number(n), Number(to));
    this.draft = { ...this.draft, rooms: Object.fromEntries(rooms) };
  }

  html() {
    const home = draftHome(this.draft, { areas: this.hass.areas });
    const count = home?.rooms.length ?? 0;
    return html`<div class="listed"><button class="btn" data-a="room">${haIcon('mdi:plus')}${say('Add room')}</button>
      ${count > 1 ? html`<p>${say('Drag the handles to change the order in which rooms appear in lists.')}</p>` : ''}
      ${home?.rooms.map((room, n) => html`<div class="entry" data-sorts=${ROOMS}>
        ${roomRow(home, room)}${sortHandle(ROOMS, n, count, room.name)}</div>`)}
    </div>`;
  }
}
