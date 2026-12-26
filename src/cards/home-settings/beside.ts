// What belongs to the cards in Home Assistant beside their settings: the dashboards they are on, a ready-made one, and what an automation
// has to do for them. An administrator sees it on the page. Reading it changes nothing.

import type { HassStates } from '../../core/ha.ts';
import { say, sayParts } from '../../core/say.ts';
import { cardPlaces, makeDashboard, planDashboard, removeDashboard } from '../../features/setup/dashboards.ts';
import type { CardPlace, MadeDashboard } from '../../features/setup/dashboards.ts';
import { checkExtras, notSetUp } from '../../features/setup/extras.ts';
import type { Extra } from '../../features/setup/extras.ts';
import type { Home } from '../../home/home.ts';
import type { Ask } from '../../home/store.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { TRAY } from '../../ui/panel.ts';
import { GUIDE, PROJECT, VERSION } from '../../ui/trouble.ts';

/** The cards that show the home, and not only its settings. */
const SHOWS = [
  'floorplan-panel-card', 'room-panel-card', 'living-room-panel-card', 'lights-panel-card', 'heating-history-card', 'home-health-card', 'movie-night-card',
  'fancy-hero-card', 'fancy-washer-card', 'fancy-climate-card', 'fancy-rooms-card', 'fancy-vacuum-card', 'fancy-music-card',
];

export class Beside {
  /** Where the cards are, once Home Assistant has said. */
  places: CardPlace[] | undefined;
  private extras: Extra[] = [];
  private read: Home | undefined;
  /** The ready-made dashboard: what it would be, and that it was made. */
  planning = false;
  private made: MadeDashboard | undefined;

  /** Reads it once for each home. `then` draws the page again. */
  load(ask: Ask, hass: HassStates, home: Home, then: () => void) {
    if (this.read === home) return;
    this.read = home;
    void Promise.all([cardPlaces(ask, SHOWS).catch(() => undefined), checkExtras(ask, hass, home).catch(() => [])]).then(([places, extras]) => {
      if (this.read !== home) return;
      this.places = places;
      this.extras = extras;
      then();
    });
  }

  async make(ask: Ask, home: Home) {
    this.made = await makeDashboard(ask, planDashboard(home));
    this.planning = false;
    this.read = undefined;
  }

  async remove(ask: Ask) {
    if (this.made) await removeDashboard(ask, this.made);
    this.made = this.read = undefined;
  }

  /** On which dashboards a card is. */
  placesHtml(card: string) {
    const on = (this.places ?? []).filter((place) => place.card === card);
    return on.map(({ title, path }, n) => html`${n ? ', ' : ''}<a href=${path}>${title}</a>`);
  }

  /** The page of the ready-made dashboard: what it will have, before anything is made. */
  planHtml(home: Home) {
    const { title, cards } = planDashboard(home);
    return html`<p>${say('This makes a new dashboard, “{title}”, in the sidebar. No dashboard that you have is changed.', { title })}</p>
      <ul>${cards.map((card) => html`<li>${say(card)}</li>`)}</ul>
      <p>${say(home.floors.length ? 'The map fills the whole of it.' : 'You can move the cards and add others there, like on any dashboard.')}</p>
      <nav><button data-a="cancel">${say('Cancel')}</button><button class="primary" data-a="make">${say('Make the dashboard')}</button></nav>`;
  }

  html(home: Home) {
    const { extras, made, places } = this;
    const other = notSetUp(home);
    const icon = { works: 'check-circle-outline', broken: 'alert-circle-outline', unknown: 'help-circle-outline' };
    return html`${made ? html`<section class="saved"><p><b>${say('The dashboard is made.')}</b></p>
        <nav><a href=${made.path}>${say('Open it')}</a><button data-a="unmake">${say('Take it away again')}</button></nav></section>` : ''}
      ${places && !places.length && !made ? html`<section class="nowhere"><p>${say('No dashboard shows your home yet.')}</p>
        <nav><button data-a="dashboard">${say('Make a dashboard')}</button></nav></section>` : ''}
      ${extras.length ? html`<h3>${say('What automations do for the cards')}</h3><ul class="extras">${extras.map(({ name, state, about }) =>
        html`<li class=${state}>${haIcon(`mdi:${icon[state]}`)}<span><b>${name}</b><small>${about}</small></span></li>`)}</ul>` : ''}
      ${extras.length && other.length
        ? html`<p>${say('Your home could also have {list}. An LLM can set it up with you.', { list: other.join(', ') })}</p>` : ''}`;
  }
}

/** Which version this is, and whether two editors keep out of each other's way. `lock`: the script that sees to that. */
export function versionHtml(lock: string | undefined) {
  const link = (to: string, text: string) => html`<a href=${to} target="_blank" rel="noreferrer">${text}</a>`;
  const guide = `${GUIDE.replace('docs/setup.md', 'home-assistant/README.md')}#coordinating-settings-saves`;
  return html`<footer class="version">${sayParts('Version {version} of the cards.', { version: link(`${PROJECT}/releases`, VERSION) })} ${
    lock ? say('A lock keeps two editors apart: {entity}.', { entity: lock })
      : sayParts('Save from one device at a time, or {guide}.', { guide: link(guide, say('set up a lock')) })}</footer>`;
}

export const besideCss = `
  .extras{list-style:none;padding:0;margin:0 0 12px}
  .extras li{display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-top:1px solid #ffffff1c;line-height:1.35}
  .extras ha-icon{flex:none;--mdc-icon-size:22px;color:#b4c1da}
  .extras .works ha-icon{color:#9fe6b0}
  .extras .broken ha-icon{color:#f8cf9c}
  .extras b{display:block;font-weight:500}
  .extras small{overflow-wrap:anywhere}
  .nowhere{margin:14px 0;padding:4px 14px 14px;border-radius:16px;background:${TRAY}}
  .saved nav a{flex:1;display:grid;place-items:center;min-height:48px;border-radius:13px;text-decoration:none;font-weight:500}
  .version{display:block;margin-top:18px;line-height:1.5}
`;
