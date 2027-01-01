// The same plan as on the Home Map. Here a room opens its settings. The list reaches every room, drawn or not.
import { say } from '../../../core/say.ts';
import type { Home } from '../../../home/home.ts';
import { html, nothing } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import type { SetupHass } from '../inventory.ts';
import { pictureHtml } from '../preview.ts';
import { totals } from './status.ts';
import { roomRows } from './rooms-page.ts';

export class Overview {
  floor = 0;
  list = false;
  open: (id: string) => void = () => {};

  html(home: Home, hass: SetupHass) {
    const { floors, rooms } = home;
    const floor = floors[this.floor] ?? floors[0];
    const counts = totals(home);
    const mode = (list: boolean, icon: string, text: string) => html`<button data-a="view" data-list=${String(list)} aria-pressed=${this.list === list}>
      ${haIcon(icon)}${text}</button>`;
    const byFloor = floors.length > 1 ? html`<div class="pick floors">${floors.map((one, n) =>
      html`<button data-a="level" data-level=${n} aria-pressed=${floor === one}>${one.name || one.short || one.id}</button>`)}</div>`
      : html`<small>${haIcon('mdi:layers-outline')} ${floor?.name || floor?.short || floor?.id}</small>`;
    return html`<section class="overview">
      <div class="intro"><div><h2>${say('Your home')}</h2><small>${counts.join(' · ')}</small></div>
        ${floor && rooms.length ? html`<div class="pick">${mode(false, 'mdi:floor-plan', say('Map'))}
          ${mode(true, 'mdi:format-list-bulleted', say('List'))}</div>` : ''}</div>
      ${floor && !this.list ? html`<div class="atlas">
        ${pictureHtml({ home, floor, hass, open: this.open })}</div>` : html`<div class="listed">${roomRows(home)}</div>`}
      <div class="map-tools">${floor && !this.list ? byFloor : ''}
        <button class="btn quiet" data-a="draw" data-level=${floor ? floors.indexOf(floor) : nothing}>
          ${haIcon('mdi:pencil-outline')}${say(floor ? 'Edit floor plan' : 'Draw your first floor')}</button></div>
      </section>`;
  }
}
