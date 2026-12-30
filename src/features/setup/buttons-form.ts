// The form for the home's buttons: what each says and runs, where it shows, and their order.

import { say } from '../../core/say.ts';
import type { ActionSettings } from '../../home/settings.ts';
import { haIcon } from '../../ui/icon.ts';
import { html } from '../../ui/html.ts';
import { describeEntity } from './entities.ts';
import { roomName } from './fields/words.ts';
import { ListForm } from './list-form.ts';
import { topics } from './topics.ts';

const ALL_OFF = 'lights-off';

export class ButtonsForm extends ListForm<ActionSettings> {
  readonly title = say('Buttons');
  protected readonly key = 'actions';
  protected readonly topics = topics.buttons;

  get missingPath() {
    const n = this.list.findIndex(({ name, run }) => !name?.trim() || !run);
    return n < 0 ? '' : `actions/${n}/${this.list[n]?.name?.trim() ? 'run' : 'name'}`;
  }
  get lacks() { return this.missingPath ? say('A button needs a name, and something to run.') : ''; }

  override act(data: DOMStringMap) {
    if (data.do === 'add') this.put({} as ActionSettings);
    else super.act(data);
  }

  /** Where a button is not on every screen that it could be on, in words. */
  private where({ show, rooms }: ActionSettings) {
    if (show && !show.includes('map') && !show.includes('room-panel')) return say('Hidden everywhere');
    if (!rooms || show && !show.includes('room-panel')) return '';
    return say('Only the panels of {rooms}', { rooms: rooms.map((id) => roomName(this.draft, this.hass.areas, id)).join(', ') });
  }

  protected row(button: ActionSettings) {
    const { icon, name, run } = button;
    const runs = run === ALL_OFF ? say('Every light off') : run && describeEntity(this.hass, run);
    return { icon: icon ?? 'mdi:gesture-tap-button', name: name || say('New button'), about: [runs, this.where(button)].filter(Boolean).join(' · ') };
  }

  protected override notes(button: ActionSettings) {
    const { name, icon } = this.row(button), where = this.where(button);
    return html`<div class="simulation"><small>${say('Preview')}</small>
      <div class="try"><span class="btn">${haIcon(icon)}${name}</span>${where ? html`<small>${where}</small>` : ''}</div></div>`;
  }

  protected addHtml() { return html`<button class="btn" data-do="add">${say('Add a button')}</button>`; }
}
