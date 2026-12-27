// The room's curtains, blinds and other covers: a tile that moves all of them, and a page with a row for each.

import type { HassStates } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { coverCommands, coverLook, coverName, coverPosition, coversName } from '../../devices/cover.ts';
import { openBarHtml } from '../../features/covers/open-bar.ts';
import { devicesIn } from '../../home/home.ts';
import type { Home, Room } from '../../home/home.ts';
import { html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';

/** What there is to show of them, or null in a room without any. */
export function readCovers(hass: HassStates | undefined, home: Home, room: Room) {
  const covers = devicesIn(home, room.id, 'cover');
  const each = covers.map((cover) => {
    const { entity } = cover, open = coverPosition(hass, entity);
    return {
      name: coverName(hass, cover), icon: coverLook(hass, entity).icon, commands: coverCommands(hass, entity), offline: open === null, open,
    };
  });
  const [first] = each;
  return first ? { ...first, name: each.length > 1 ? coversName(hass, covers.map(({ entity }) => entity)) : first.name, each } : null;
}
type Covers = NonNullable<ReturnType<typeof readCovers>>;

/** Open, stop and close. `index`: of one of them, else of all. */
function commandsHtml({ commands, offline }: Pick<Covers, 'commands' | 'offline'>, index?: number) {
  const button = ({ service, icon, label }: Covers['commands'][number]) =>
    html`<button class="btn${offline ? ' dis' : ''}" ?disabled=${offline} data-act="cover" data-do=${service} data-k=${index ?? nothing} aria-label=${label}>${
      haIcon(icon)}</button>`;
  return html`<div class="cv-do">${commands.map(button)}</div>`;
}

export function coverTile({ name, icon, commands, each }: Covers) {
  const bars = each.map(({ open }) => open === null ? say('Offline') : openBarHtml(open));
  const head = html`${haIcon(icon)}<span class="cv-n"><b>${name}</b><span class="minis">${bars}</span></span>`;
  const link = () => html`<button class="cv-h" data-act="nav" data-path="covers" aria-label=${say('One at a time')}>
    ${head}<ha-icon class="go" icon="mdi:chevron-right"></ha-icon></button>`;
  const buttons = commandsHtml({ commands, offline: each.every((cover) => cover.offline) });
  return html`<div class="card cov">${each.length > 1 ? link() : html`<div class="cv-h">${head}</div>`}${buttons}</div>`;
}

/** So many rows are high enough for a finger. With more there are two columns. */
const MOST_ROWS = 5;

export const coverRows = ({ each }: Covers) => html`<div class="cv-each${each.length > MOST_ROWS ? ' two' : ''}">${each.map((cover, index) =>
  html`<div class="card cv${cover.offline ? ' na' : ''}">${haIcon(cover.icon)}<span class="cv-n"><b>${cover.name}</b>
    <small>${cover.open === null ? say('Offline') : say('{n}% open', { n: Math.round(cover.open) })}</small>
    ${cover.open === null ? nothing : openBarHtml(cover.open)}</span>
    ${commandsHtml(cover, index)}</div>`)}</div>`;
