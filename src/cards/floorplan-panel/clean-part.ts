// Chores: a tap on the map picks a room for the vacuum instead of opening it. The side panel shows the vacuum (what
// it is doing, what to clean and how) and the washer. Rooms the robot knows as one are picked as one. The picks live
// on this screen only: another screen doesn't know them.

import { attrOf, stateOf } from '../../core/ha.ts';
import { createLaundryPanel } from '../../features/laundry/popup.ts';
import { Pending } from '../../core/pending.ts';
import { ROBOT, batteryRing, cleanMode, readPart, readRobot, robotSvg } from '../../devices/vacuum/robot.ts';
import type { Robot, VacuumConfig } from '../../devices/vacuum/robot.ts';
import { esc } from '../../core/text.ts';
import { isReturning, vacuumBusy } from '../../devices/vacuum/vacuum.ts';
import type { HomeMap } from './card.ts';
import type { MapRoom } from './config.ts';
import { inPolygon } from '../../features/floorplan/geometry.ts';

/** The dock may wash the mop for a while before the robot sets off. */
const START_WAIT = 3 * 60_000;

const icon = (name: string) => `<ha-icon icon="mdi:${name}"></ha-icon>`;

const nameOf = (room: MapRoom | undefined) => room?.name ?? '';

/** "Kitchen, hallway and office". */
function sentence(names: string[]) {
  const words = names.map((name, i) => (i ? name.toLowerCase() : name));
  const last = words.pop() ?? '';
  return words.length ? `${words.join(', ')} and ${last}` : last;
}

export class CleanPart {
  card: HomeMap;
  /** The robot's own ids of the picked rooms. */
  picked = new Set<string>();
  private pending = new Pending();
  private washer: ReturnType<typeof createLaundryPanel> | null = null;
  private wasBusy = false;
  private sentAt = 0; // when a clean was started here
  private sentFrom = ''; // the robot's state then: "Starting…" shows only until it reacts
  private rendered = new WeakMap<Element, string>();

  constructor(card: HomeMap) {
    this.card = card;
  }

  get open() {
    return this.card.tabs.tab === 'chores';
  }

  private get robot(): VacuumConfig {
    const c = this.card.config;
    return {
      ...ROBOT,
      ...(c.vacuum && { vacuum: c.vacuum }),
      ...(c.vacuum_status && { status: c.vacuum_status }),
      ...(c.vacuum_battery && { battery: c.vacuum_battery }),
    };
  }

  /** Cleaning, paused or on its way home. */
  private get busy() {
    const { hass, config: c } = this.card;
    const vac = stateOf(hass, c.vacuum);
    const status = stateOf(hass, c.vacuum_status);
    return vac === 'paused' || isReturning(vac, status) || vacuumBusy(vac, status);
  }

  private get preparing() {
    const { hass, config: c } = this.card;
    return !this.busy && Date.now() - this.sentAt < START_WAIT && /station|wash/i.test(stateOf(hass, c.vacuum_status));
  }

  private zone(room: MapRoom | undefined) {
    const id = room && this.card.config.vac_rooms[room.id];
    return id == null ? null : String(id);
  }

  private get zones() {
    return [...new Set(this.card.config.rooms.map((room) => this.zone(room)).filter((id) => id != null))];
  }

  /** The names of every room on the map behind the picked ones. */
  private get names() {
    return this.card.config.rooms.filter((room) => this.picked.has(this.zone(room) ?? '')).map(nameOf);
  }

  /** Chores opened from the map: the room that was open there is the first pick. */
  start(room: MapRoom | undefined) {
    const id = this.zone(room);
    if (id != null && !this.busy && !this.picked.size) this.picked.add(id);
  }

  toggle(index: number) {
    const { card } = this;
    const room = card.config.rooms[index];
    const id = this.zone(room);
    if (id == null) return card.toast(`The vacuum doesn’t clean the ${nameOf(room).toLowerCase()}`);
    if (this.busy || this.preparing) return card.toast('Already cleaning. Send it home to pick again');
    if (!this.picked.delete(id)) this.picked.add(id);
    card.refresh();
  }

  action(el: HTMLElement | SVGElement, value: string) {
    const { card } = this;
    const { e: entity, v: option } = el.dataset;
    switch (value) {
      case 'clear':
        this.picked.clear();
        return card.refresh();
      case 'mode':
        if (!entity || option == null) return;
        this.pending.set(entity, option);
        void this.pending.track(card, entity, card.call('select', 'select_option', { entity_id: entity, option }));
        return card.refresh();
      case 'settings':
      case 'dock':
      case 'parts':
        return card.popup.open(value);
      case 'go': {
        const all = this.zones;
        if (!this.picked.size) this.picked = new Set(all);
        this.sentAt = Date.now();
        // One command takes several rooms: their ids in a list.
        return this.run('go', this.picked.size < all.length ? [...this.picked].join(',') : undefined);
      }
      case 'pause':
      case 'resume':
        return this.run(value);
      case 'home':
        this.sentAt = 0;
        return this.run(value);
      default:
    }
  }

  private run(action: 'go' | 'pause' | 'resume' | 'home', room?: string) {
    const { card } = this;
    this.sentFrom = stateOf(card.hass, card.config.vacuum);
    void card.vacuumControl.run(action, room == null ? {} : { room });
  }

  /** What this part shows beyond the map's own entities. */
  signature() {
    const { card } = this;
    this.pending.settle(card.hass);
    if (!this.open) return '';
    const robot = this.robot;
    return JSON.stringify([
      [...this.picked], this.pending.key(), this.preparing, card.vacuumControl.busy,
      card.sigOf(card.hass, [cleanMode(robot)?.entity, robot.area, robot.time, robot.charging, ...robot.parts.map((part) => part.entity)]),
    ]);
  }

  draw() {
    const { card } = this;
    const busy = this.busy;
    if (this.wasBusy && !busy) this.picked.clear();
    if (busy) this.sentAt = 0;
    this.wasBusy = busy;
    const robot = readRobot(card.hass, this.robot);
    const point = card.robot.point;
    const here = robot.cleaning && point ? card.config.rooms.find((room) => inPolygon(point, room.poly)) : undefined;
    this.markRooms(this.open ? this.zone(here) : null);
    if (!this.open) return;
    const rail = card.shadowRoot.getElementById('rail');
    if (!rail) return;
    if (!card.shadowRoot.getElementById('chore-vac')) {
      rail.insertAdjacentHTML('beforeend', '<div class="card rc cl" id="chore-vac"></div><div class="cl" id="chore-more"></div>');
      if (card.config.washer) {
        rail.insertAdjacentHTML('beforeend', '<button class="abtn cl" id="chore-laundry" data-wash="1"></button><div class="cl" id="chore-wash"></div>');
        this.washer = createLaundryPanel(card.config);
        card.shadowRoot.getElementById('chore-wash')?.append(this.washer);
      }
    }
    if (this.washer) this.washer.hass = card.hass;
    this.put('chore-vac', this.vacuumHtml(robot, busy, here));
    this.put('chore-more', this.moreHtml());
    const waiting = stateOf(card.hass, card.config.laundry) === 'on';
    card.shadowRoot.getElementById('chore-laundry')?.classList.toggle('warn', waiting);
    this.put('chore-laundry', `${icon(waiting ? 'washing-machine-alert' : 'washing-machine')}<span><b>${waiting ? 'Laundry waiting' : 'Washer'}</b><small>${esc(card.model.washerText())}</small></span>${icon('chevron-right')}`);
  }

  private put(id: string, html: string) {
    const el = this.card.shadowRoot.getElementById(id);
    if (!el || this.rendered.get(el) === html) return;
    this.rendered.set(el, html);
    el.innerHTML = html;
  }

  /** On the plan: the picked rooms, the one being cleaned and the ones the robot can't clean. */
  private markRooms(now: string | null) {
    const { card, open } = this;
    const root = card.shadowRoot;
    root.getElementById('plan')?.classList.toggle('run', open && this.busy);
    card.config.rooms.forEach((room, i) => {
      const id = this.zone(room);
      const picked = open && id != null && this.picked.has(id);
      const chip = root.getElementById(`rc${i}`);
      for (const el of [root.getElementById(`fl-${i}`), chip]) {
        el?.classList.toggle('pick', picked);
        el?.classList.toggle('now', now != null && id === now);
        el?.classList.toggle('no', open && id == null && !room.laundry);
      }
      if (open && id != null) chip?.setAttribute('aria-pressed', String(picked));
      else chip?.removeAttribute('aria-pressed');
    });
  }

  private vacuumHtml(robot: Robot, busy: boolean, here: MapRoom | undefined) {
    const { card, names, preparing } = this;
    const everywhere = this.picked.size === this.zones.length;
    const rooms = everywhere && names.length ? 'Everywhere' : sentence(names);
    const what = rooms || (busy ? '' : this.zones.length ? 'Tap rooms on the map' : 'Everywhere');
    const pressed = robot.vac === this.sentFrom ? card.vacuumControl.busy : '';
    const where = preparing ? 'Getting ready to clean'
      : here ? `In the ${nameOf(here).toLowerCase()}`
        : robot.docked && !robot.cleaning ? 'On the dock' : robot.summary;
    const button = (action: string, name: string, symbol: string, go = false) =>
      `<button class="pb${go ? ' go' : ''}" data-cl="${action}">${icon(symbol)}${esc(name)}</button>`;
    const home = button('home', 'Send home', 'home-import-outline');
    const start = !names.length || everywhere ? 'Clean everywhere' : this.picked.size === 1 ? `Clean ${rooms.toLowerCase()}` : `Clean ${names.length} rooms`;
    const buttons = robot.cleaning ? button('pause', 'Pause', 'pause') + home
      : robot.paused ? button('resume', 'Resume', 'play', true) + home
        : robot.returning ? `<button class="pb" disabled>${icon('home-import-outline')}On its way home</button>`
          : preparing ? home
            : button('go', start, 'play', true) + (robot.docked ? '' : home);
    const waiting = !busy && !preparing;
    return `<div class="cl-top">${robotSvg(robot)}<div class="rc-grow"><div class="cl-st" style="color:${robot.color}">${esc(pressed || robot.statusText)}</div><div class="cl-sub">${waiting ? `<span class="cl-picks">${esc(what)}</span>` : ''}<span>${esc(where)}</span></div></div>${batteryRing(robot.battery, robot.charging)}</div>`
      + (what ? `<div class="cl-what${waiting ? '' : ' busy'}"><span>${esc(what)}</span>${waiting && names.length ? '<button class="pill" data-cl="clear">Clear</button>' : ''}</div>` : '')
      + (waiting ? this.modeHtml() : '')
      + `<div class="cl-go">${buttons}</div>`;
  }

  /** How to clean: vacuum, mop or both. */
  private modeHtml() {
    const { hass } = this.card;
    const mode = cleanMode(this.robot);
    const options = attrOf(hass, mode?.entity, 'options');
    if (!mode || !Array.isArray(options)) return '';
    const current = this.pending.value(hass, mode.entity);
    return `<div class="seg cl-mode" role="group" aria-label="How to clean">${options.map((option) =>
      `<button class="${option === current ? 'on' : ''}" aria-pressed="${option === current}" data-cl="mode" data-e="${esc(mode.entity)}" data-v="${esc(option)}">${esc(mode.labels?.[String(option)] ?? option)}</button>`).join('')}</div>`;
  }

  private moreHtml() {
    const robot = this.robot;
    const worn = robot.parts.some((part) => (readPart(this.card.hass, part).pct ?? 100) <= 20);
    const button = (kind: string, name: string, symbol: string, tone = '') =>
      `<button class="abtn${tone}" data-cl="${kind}">${icon(symbol)}${name}</button>`;
    return (robot.settings.length || robot.toggles.length ? button('settings', 'Settings', 'tune-variant') : '')
      + (robot.dock.length ? button('dock', 'Dock', 'home-roof') : '')
      + (robot.parts.length ? button('parts', 'Upkeep', 'wrench', worn ? ' warn' : '') : '');
  }
}
