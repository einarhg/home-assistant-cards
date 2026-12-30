// Names in the current home supplement the translated directory and section headings.
import { say } from '../../../core/say.ts';
import { lightRows, lampsIn } from '../../../devices/light/room-lights.ts';
import type { Home } from '../../../home/home.ts';
import type { Settings } from '../../../home/settings.ts';
import { html, attributes } from '../../../ui/html.ts';
import { haIcon } from '../../../ui/icon.ts';
import type { SetupHass } from '../inventory.ts';
import { plain } from '../texts.ts';
import { topics } from '../topics.ts';
import { deviceName } from '../fields/words.ts';
import { HOME } from '../fields/home-labels.ts';
import type { HomeForm } from '../home-form.ts';

export function searchHome(home: Home, settings: Settings, hass: SetupHass, query: string, quick: HomeForm) {
  const words = plain(query.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return { entries: [], field: '' };
  const match = (...terms: string[]) => {
    const text = plain(terms.join(' '));
    return words.every(w => text.includes(w));
  };
  const entries: ReturnType<typeof html>[] = [];
  const add = (data: Record<string, string>, icon: string, title: string, sub: string, extra?: ReturnType<typeof html>) => {
    entries.push(html`<div class="hit"><button class="row" ${attributes(data)}>${haIcon(icon)}<span>${title}<small>${sub}</small></span>
      ${haIcon('mdi:chevron-right')}</button>${extra ?? ''}</div>`);
  };
  for (const room of home.rooms) {
    const names = [room.name, room.id, say('Rooms')];
    const topic = match(...names) ? undefined : topics.rooms.find(t => match(...names, ...[t.title, ...t.names].map(n => say(n))) &&
      words.some(w => plain(room.name + ' ' + room.id).includes(w)));
    if (topic || match(...names)) add({ 'data-a': 'room', 'data-room': room.id, 'data-topic': topic?.id ?? 'details' },
      room.icon ?? 'mdi:sofa-outline', room.name, say(topic?.title ?? 'Rooms'));
  }
  for (const row of lightRows(hass, home)) for (const lamp of lampsIn(row)) {
    if (!match(lamp.name, ...lamp.lights, row.name)) continue;
    const linked = row.lamps.includes(lamp);
    add({ 'data-a': 'room', 'data-room': row.id, 'data-topic': 'lights', 'data-lamp': lamp.lights.join() },
      lamp.icon ?? 'mdi:lightbulb-outline', lamp.name, row.name,
      html`<button class="btn" data-a="link" data-linked=${linked} data-id=${row.id} data-lights=${lamp.lights.join()} aria-pressed=${linked}>
        ${haIcon(linked ? 'mdi:check' : 'mdi:plus')}${say('Switches with room')}</button>`);
  }
  settings.devices?.forEach((item, i) => {
    if (match(deviceName(item), item.id, item.entity, item.room ?? '', item.kind, 'module' in item ? item.module ?? '' : '')) {
      add({ 'data-a': 'devices', 'data-n': String(i) }, 'mdi:devices', deviceName(item), say('Devices'));
    }
  });
  settings.actions?.forEach((item, i) => {
    if (match(item.name, item.run, item.short ?? '')) add({ 'data-a': 'buttons', 'data-n': String(i) },
      item.icon ?? 'mdi:gesture-tap-button', item.name, say('Buttons'));
  });
  settings.home?.collections?.forEach((item, i) => {
    if (match(item.name, item.id, ...item.sections.map(({ name }) => name))) add({ 'data-a': 'collections', 'data-n': String(i) },
      item.icon ?? 'mdi:view-grid', item.name, say('Collections'));
  });
  const key = (['clock', 'language', 'main_room', 'outside'] as const).find(k => match(say(HOME[k].name)));
  const field = key ? html`<div class="room instant">${quick.fields.html('home', { only: [key] })}</div>` : '';
  return { entries, field };
}
