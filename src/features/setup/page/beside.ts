// What belongs to the cards in Home Assistant beside their settings: the dashboards they are on, a ready-made one, and what an automation
// has to do for them. An administrator sees it on the page. Reading it changes nothing.

import type { HassStates } from '../../../core/ha.ts';
import { say, sayParts } from '../../../core/say.ts';
import { cardPlaces, isUntouched, makeDashboard, planDashboard, removeDashboard } from '../dashboards.ts';
import type { CardPlace, MadeDashboard } from '../dashboards.ts';
import { checkExtras, notSetUp } from '../extras.ts';
import type { Extra } from '../extras.ts';
import type { Home } from '../../../home/home.ts';
import type { Ask } from '../../../home/store.ts';
import { html, live } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import { EDGE, GOOD, SOFT, TRAY } from '../../../ui/styles.ts';
import { BLUEPRINTS, PROJECT, VERSION } from '../../../ui/trouble.ts';

/** The cards that show the home, and not only its settings. */
const SHOWS = [
  'floorplan-panel-card', 'room-panel-card', 'living-room-panel-card', 'lights-panel-card', 'heating-history-card', 'home-health-card', 'movie-night-card',
  'fancy-hero-card', 'fancy-washer-card', 'fancy-climate-card', 'fancy-rooms-card', 'fancy-vacuum-card', 'fancy-music-card', 'fancy-devices-card',
];

/** What to fill into a blueprint. Home Assistant's own editor takes it as it is, and so does an LLM. */
const setupHtml = ({ text, imported }: NonNullable<Extra['setup']>, n: number) => html`<details><summary>${say('Filled in from the settings')}</summary>
  <p>${say('Its blueprint takes this. Give it to an LLM, or paste it into Home Assistant’s editor under “Edit in YAML”.')} ${
    imported ? '' : sayParts('Import the blueprint first: {link}.',
      { link: html`<a href=${BLUEPRINTS} target="_blank" rel="noreferrer">${say('the blueprints')}</a>` })}</p>
  <pre class="fill">${text}</pre><nav class="btns"><button class="btn" data-a="copy-setup" data-n=${n}>${say('Copy')}</button></nav></details>`;

export class Beside {
  /** Where the cards are, once Home Assistant has said. */
  places: CardPlace[] | undefined;
  private extras: Extra[] = [];
  private read: Home | undefined;
  /** The ready-made dashboard: what it would be, and that it was made. */
  planning = false;
  private made: MadeDashboard | undefined;
  /** Only administrators are to see it. */
  private adminOnly = false;
  /** Taking it away again: it waits for a yes, or it stays because somebody has changed it or nobody can tell. */
  private leaving: 'asked' | 'changed' | undefined;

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

  /** Makes the ready-made dashboard, or takes it away again: that is asked first, and done after a yes. */
  async act(what: 'make' | 'unmake' | 'unmake-yes' | 'unmake-no', ask: Ask, home: Home) {
    if (what === 'make') await this.make(ask, home);
    else if (what === 'unmake') await this.askToRemove(ask);
    else if (what === 'unmake-yes') await this.remove(ask);
    else this.leaving = undefined;
  }

  private async make(ask: Ask, home: Home) {
    this.made = await makeDashboard(ask, planDashboard(home), this.adminOnly);
    this.leaving = undefined;
    this.planning = false;
    this.read = undefined;
  }

  /** The page of the ready-made dashboard is opened, or something on it was chosen. */
  plan() {
    this.planning = true;
    this.adminOnly = false;
  }
  input({ name, checked }: HTMLInputElement) { if (name === 'admin') this.adminOnly = checked; }

  /** Looks whether it can go, and asks. Nothing goes yet. */
  private async askToRemove(ask: Ask) {
    if (this.made) this.leaving = await isUntouched(ask, this.made) ? 'asked' : 'changed';
  }
  /** After a yes. Somebody may have changed it since the question, so it looks again. */
  private async remove(ask: Ask) {
    if (!this.made || this.leaving !== 'asked') return;
    if (!await removeDashboard(ask, this.made)) this.leaving = 'changed';
    else this.made = this.read = this.leaving = undefined;
  }

  /** What to fill in for one of what automations do. */
  setupText(n: number) { return this.extras[n]?.setup?.text ?? ''; }

  /** On which dashboards a card is. */
  placesHtml(card: string) {
    const on = (this.places ?? []).filter((place) => place.card === card);
    return on.map(({ title, path }, n) => html`${n ? ', ' : ''}<a class="btn" href=${path}>${title}</a>`);
  }

  /** The page of the ready-made dashboard: what it will have, before anything is made. */
  planHtml(home: Home) {
    const { title, cards, missing = [] } = planDashboard(home);
    return html`<p>${say('This makes a new dashboard, “{title}”, in the sidebar. No dashboard that you have is changed.', { title })}</p>
      <ul>${cards.map((card) => html`<li>${say(card)}</li>`)}</ul>
      ${missing.length ? html`<p>${say('It won’t show {rooms}: the small cards need a light or a thermostat. A floor plan shows sensors too.',
        { rooms: missing.join(', ') })}</p>` : ''}
      <p>${say(home.floors.length ? 'The map fills the whole of it.' : 'You can move the cards and add others there, like on any dashboard.')}</p>
      <p>${say('Everybody with an account in this Home Assistant sees it, unless you tick this.')}</p>
      <div class="room"><label class="tick"><input type="checkbox" name="admin" .checked=${live(this.adminOnly)}><span>${
        say('Only administrators see it, to try it first')}</span></label></div>
      <nav class="btns"><button class="btn" data-a="cancel">${say('Cancel')}</button><button class="btn go" data-a="make">${
        say('Make the dashboard')}</button></nav>`;
  }

  /** The dashboard that was made: the way to it, and back. */
  private madeHtml({ path, about: { title, url_path: address } }: MadeDashboard) {
    const at = { title, path: `/${address}` };
    if (this.leaving === 'asked') return html`<section class="saved" role="alert"><p><b>${say('Delete the dashboard “{title}” at {path}?', at)}</b>
      ${say('It is as it was made, so “Make a dashboard” makes the same one again.')}</p>
      <nav class="btns"><button class="btn" data-a="unmake-no">${say('Keep it')}</button><button class="btn" data-a="unmake-yes">${
        say('Delete it')}</button></nav></section>`;
    const open = html`<a class="btn" href=${path}>${say('Open it')}</a>`;
    if (!this.leaving) return html`<section class="saved"><p><b>${say('The dashboard is made.')}</b></p>
      <nav class="btns">${open}<button class="btn" data-a="unmake">${say('Take it away again')}</button></nav></section>`;
    return html`<section class="saved" role="alert"><p>${
      say('“{title}” at {path} stays: it was changed since, or that can’t be checked. Home Assistant’s list can delete it.', at)}</p>
      <nav class="btns">${open}<a class="btn" href="/config/lovelace/dashboards">${say('All dashboards')}</a></nav></section>`;
  }

  /** That no dashboard shows the home, or the one that was made. */
  html() {
    const { made, places } = this;
    return html`${made ? this.madeHtml(made) : ''}
      ${places && !places.length && !made ? html`<section class="nowhere"><p>${say('No dashboard shows your home yet.')}</p>
        <nav class="btns"><button class="btn" data-a="dashboard">${say('Make a dashboard')}</button></nav></section>` : ''}`;
  }

  extrasHtml(home: Home) {
    const { extras } = this, other = notSetUp(home);
    const icon = { works: 'check-circle-outline', broken: 'alert-circle-outline', unknown: 'help-circle-outline' };
    return html`${extras.length ? html`<h3>${say('What automations do for the cards')}</h3><ul class="extras">${extras.map(({ name, state, about, setup }, n) =>
        html`<li class=${state}>${haIcon(`mdi:${icon[state]}`)}<span><b>${name}</b><small>${about}</small>${
          setup ? setupHtml(setup, n) : ''}</span></li>`)}</ul>` : ''}
      ${extras.length && other.length
        ? html`<p>${say('Your home could also have {list}. An LLM can set it up with you.', { list: other.join(', ') })}</p>` : ''}`;
  }
}

/** Which version this is, and whether two editors keep out of each other's way. `lock`: the script that sees to that. */
export function versionHtml(lock: string | undefined) {
  const link = (to: string, text: string) => html`<a href=${to} target="_blank" rel="noreferrer">${text}</a>`;
  const guide = `${BLUEPRINTS}#coordinating-settings-saves`;
  return html`<footer class="version">${sayParts('Version {version} of the cards.', { version: link(`${PROJECT}/releases`, VERSION) })} ${
    lock ? say('A lock keeps two editors apart: {entity}.', { entity: lock })
      : sayParts('Save from one device at a time, or {guide}.', { guide: link(guide, say('set up a lock')) })}</footer>`;
}

export const besideCss = `
  .scroll:has([data-a=make])>ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,195px),1fr));
    gap:8px 24px;margin-block:16px;padding:14px 14px 14px 32px;background:${TRAY};border-radius:12px}
  .scroll:has([data-a=make])>ul li::marker{color:${SOFT}}
  .extras{list-style:none;padding:0;margin:0 0 12px}
  .extras li{display:flex;align-items:flex-start;gap:12px;padding:10px 0;border-top:1px solid ${EDGE};line-height:1.35}
  .extras ha-icon{flex:none;--mdc-icon-size:22px;color:${SOFT}}
  .extras .works ha-icon{color:${GOOD}}
  .extras .broken ha-icon{color:#f8cf9c}
  .extras b{display:block;font-weight:500}
  .extras span{min-width:0}
  .extras small{display:block;margin-top:4px;line-height:1.45;overflow-wrap:anywhere}
  .fill{margin:8px 0;padding:10px;border-radius:10px;background:${TRAY};font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere}
  .nowhere{margin:14px 0;padding:12px 0 0;border-top:1px solid ${EDGE}}
  .version{display:block;margin-top:18px;line-height:1.5}
`;
