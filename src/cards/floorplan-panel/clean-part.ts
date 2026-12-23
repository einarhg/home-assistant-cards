// Chores: a tap on the map picks a room for the vacuum instead of opening it. The side panel shows the vacuum (what
// it is doing, what to clean and how) and the appliances. Rooms the robot knows as one are picked as one. The picks live
// on this screen only: another screen doesn't know them. With several robots, the one on this floor is shown.

import { Pending } from '../../core/pending.ts';
import { esc } from '../../core/text.ts';
import { isWaiting, wordsOf } from '../../devices/appliance/index.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { batteryRing, robotSvg } from '../../devices/vacuum/drawing.ts';
import { canDo, isBusy, moduleOf, readVacuum, roomZones, vacuumColour, vacuumSummary } from '../../devices/vacuum/index.ts';
import type { Vacuum, VacuumCommand, VacuumState } from '../../devices/vacuum/index.ts';
import { createLaundryPanel } from '../../features/laundry/popup.ts';
import { devicesOf } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';

/** The dock may wash the mop for a while before the robot sets off. */
const START_WAIT = 3 * 60_000;

const icon = (name: string) => haIcon(`mdi:${name}`);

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
  private washers: ReturnType<typeof createLaundryPanel> | null = null;
  /** The robot shown, when it was picked by hand. */
  private chosen: string | undefined;
  private wasBusy = false;
  private sentAt = 0; // when a clean was started here
  private sentText = ''; // what the robot said then: "Starting…" shows only until it reacts
  private rendered = new WeakMap<Element, string>();

  constructor(card: HomeMap) {
    this.card = card;
  }

  get open() {
    return this.card.tabs.tab === 'chores';
  }

  private get vacuums() { return devicesOf(this.card.home, 'vacuum'); }

  /** The robot shown: the one picked, else this floor's. */
  get vacuum(): Vacuum | undefined {
    const { vacuums, card } = this;
    return vacuums.find(({ id }) => id === this.chosen) ?? card.model.placed('vacuum')[0] ?? vacuums[0];
  }

  private get state() { return this.vacuum && readVacuum(this.card.hass, this.vacuum); }
  /** Cleaning, paused or on its way home. */
  private get busy() { return !!this.state && isBusy(this.state); }
  private get preparing() { return !this.busy && Date.now() - this.sentAt < START_WAIT && !!this.state?.preparing; }

  /** The rooms the robot can clean on their own, each with its zone. */
  private get zoneOf() {
    const { vacuum, card } = this;
    return vacuum ? roomZones(card.hass, card.home, vacuum) : {};
  }

  private get zones() { return [...new Set(Object.values(this.zoneOf))]; }

  /** The names of every room behind the picked zones, as they are on the plan. */
  private get names() {
    const { zoneOf } = this;
    return this.card.home.floors.flatMap((floor) => floor.rooms).filter((room) => this.picked.has(zoneOf[room.id] ?? '')).map(nameOf);
  }

  /** Chores opened from the map: the room that was open there is the first pick. */
  start(room: MapRoom | undefined) {
    const id = room && this.zoneOf[room.id];
    if (id != null && !this.busy && !this.picked.size) this.picked.add(id);
  }

  toggle(index: number) {
    const { card } = this;
    const room = card.floor.rooms[index];
    const id = room && this.zoneOf[room.id];
    if (id == null) return card.toast(`The vacuum doesn’t clean the ${nameOf(room).toLowerCase()}`);
    if (this.busy || this.preparing) return card.toast('Already cleaning. Send it home to pick again');
    if (!this.picked.delete(id)) this.picked.add(id);
    card.refresh();
  }

  action(el: HTMLElement | SVGElement, value: string) {
    const { card, vacuum } = this;
    if (!vacuum) return;
    const { e: id, v: option } = el.dataset;
    switch (value) {
      case 'robot':
        this.chosen = id;
        this.picked.clear();
        return card.refresh();
      case 'clear':
        this.picked.clear();
        return card.refresh();
      case 'mode':
        if (!id || option == null) return;
        this.pending.set(id, option);
        void this.pending.track(card, id, card.vacuumControl.run(vacuum, { do: 'choose', id, value: option }));
        return card.refresh();
      case 'settings':
      case 'dock':
      case 'parts':
        return card.popup.open({ vacuum, only: value });
      case 'go': {
        const all = this.zones;
        if (!this.picked.size) this.picked = new Set(all);
        this.sentAt = Date.now();
        // One command takes several rooms.
        return this.run(this.picked.size < all.length ? { do: 'rooms', zones: [...this.picked] } : { do: 'start' });
      }
      case 'pause':
      case 'resume':
        return this.run({ do: value });
      case 'home':
        this.sentAt = 0;
        return this.run({ do: value });
      default:
    }
  }

  private run(command: VacuumCommand) {
    if (!this.vacuum) return;
    this.sentText = this.state?.text ?? '';
    void this.card.vacuumControl.run(this.vacuum, command);
  }

  /** What this part shows beyond the map's own entities. */
  signature() {
    const { card, vacuum } = this;
    this.pending.settle(card.hass);
    if (!this.open || !vacuum) return '';
    return JSON.stringify([
      vacuum.id, [...this.picked], this.pending.key(), this.preparing, card.vacuumControl.busy(vacuum),
      card.sigOf(card.hass, moduleOf(vacuum).watches(vacuum)),
    ]);
  }

  draw() {
    const { card, vacuum, state, busy } = this;
    if (this.wasBusy && !busy) this.picked.clear();
    if (busy) this.sentAt = 0;
    this.wasBusy = busy;
    const here = vacuum && state?.cleaning ? card.roomOf(vacuum) : undefined;
    this.markRooms(this.open && here ? this.zoneOf[here.id] : undefined);
    if (!this.open || !vacuum || !state) return;
    const rail = card.shadowRoot.getElementById('rail');
    if (!rail) return;
    const appliances = devicesOf(card.home, 'appliance');
    if (!card.shadowRoot.getElementById('chore-vac')) {
      rail.insertAdjacentHTML('beforeend', '<div class="card rc cl" id="chore-vac"></div><div class="cl" id="chore-more"></div>');
      if (appliances.length) {
        const machines = appliances.map(({ id }) => `<button class="abtn cl chore-machine" id="chore-${id}" data-wash="${esc(id)}"></button>`);
        rail.insertAdjacentHTML('beforeend', `${machines.join('')}<div class="cl" id="chore-wash"></div>`);
        this.washers = createLaundryPanel(appliances);
        card.shadowRoot.getElementById('chore-wash')?.append(this.washers);
      }
    }
    if (this.washers) this.washers.hass = card.hass;
    this.put('chore-vac', this.vacuumHtml(vacuum, state, busy, here));
    this.put('chore-more', this.moreHtml(vacuum));
    for (const appliance of appliances) this.drawMachine(appliance);
  }

  /** A button per appliance, on screens too small for the machine itself. */
  private drawMachine(appliance: Appliance) {
    const { card } = this;
    const waiting = isWaiting(card.hass, appliance);
    const words = wordsOf(appliance);
    card.shadowRoot.getElementById('chore-' + appliance.id)?.classList.toggle('warn', waiting);
    this.put('chore-' + appliance.id, [
      haIcon(words.icon + (waiting ? '-alert' : '')), `<span><b>${waiting ? words.waiting : esc(appliance.name)}</b>`,
      `<small>${esc(card.model.applianceText(appliance, false))}</small></span>${icon('chevron-right')}`,
    ].join(''));
  }

  private put(id: string, html: string) {
    const el = this.card.shadowRoot.getElementById(id);
    if (!el || this.rendered.get(el) === html) return;
    this.rendered.set(el, html);
    el.innerHTML = html;
  }

  /** On the plan: the picked rooms, the one being cleaned and the ones the robot can't clean. */
  private markRooms(now: string | undefined) {
    const { card, open, zoneOf } = this;
    const root = card.shadowRoot;
    root.getElementById('plan')?.classList.toggle('run', open && this.busy);
    card.floor.rooms.forEach((room, i) => {
      const id = zoneOf[room.id];
      const picked = open && id != null && this.picked.has(id);
      const chip = root.getElementById(`rc${i}`);
      for (const el of [root.getElementById(`fl-${i}`), chip]) {
        el?.classList.toggle('pick', picked);
        el?.classList.toggle('now', now != null && id === now);
        el?.classList.toggle('no', open && id == null && !card.model.isLaundry(room));
      }
      if (open && id != null) chip?.setAttribute('aria-pressed', String(picked));
      else chip?.removeAttribute('aria-pressed');
    });
  }

  /** The robot's card: which robot, what it does and where, what is picked, how to clean, and its buttons. */
  private vacuumHtml(vacuum: Vacuum, robot: VacuumState, busy: boolean, here: MapRoom | undefined) {
    const { card, names, preparing, vacuums } = this;
    const waiting = !busy && !preparing;
    const everywhere = this.picked.size === this.zones.length;
    const rooms = everywhere && names.length ? 'Everywhere' : sentence(names);
    const what = esc(rooms || (busy ? '' : this.zones.length ? 'Tap rooms on the map' : 'Everywhere'));
    const pressed = robot.text === this.sentText ? card.vacuumControl.busy(vacuum) : '';
    const colour = vacuumColour(robot);
    const where = preparing ? 'Getting ready to clean'
      : here ? `In the ${nameOf(here).toLowerCase()}`
        : robot.docked && !robot.cleaning ? 'On the dock' : vacuumSummary(robot, card.home.units);
    const robots = vacuums.map((v) => `<button class="${v === vacuum ? 'on' : ''}" data-cl="robot" data-e="${esc(v.id)}">${esc(v.name)}</button>`);
    const clear = waiting && names.length ? '<button class="pill" data-cl="clear">Clear</button>' : '';
    const start = !names.length || everywhere ? 'Clean everywhere' : this.picked.size === 1 ? `Clean ${rooms.toLowerCase()}` : `Clean ${names.length} rooms`;
    return [
      robots.length > 1 ? `<div class="seg" role="group" aria-label="Robot">${robots.join('')}</div>` : '',
      `<div class="cl-top">${robotSvg(robot.cleaning, colour)}<div class="rc-grow">`,
      `<div class="cl-st" style="color:${colour}">${esc(pressed || robot.text)}</div>`,
      `<div class="cl-sub">${waiting ? `<span class="cl-picks">${what}</span>` : ''}<span>${esc(where)}</span></div></div>`,
      `${batteryRing(robot.battery, robot.charging)}</div>`,
      what && `<div class="cl-what${waiting ? '' : ' busy'}"><span>${what}</span>${clear}</div>`,
      waiting ? this.modeHtml(vacuum) : '',
      `<div class="cl-go">${this.buttonsHtml(vacuum, robot, start)}</div>`,
    ].join('');
  }

  private buttonsHtml(vacuum: Vacuum, robot: VacuumState, start: string) {
    const button = (action: string, name: string, symbol: string, go = false) =>
      `<button class="pb${go ? ' go' : ''}" data-cl="${action}">${icon(symbol)}${esc(name)}</button>`;
    const home = button('home', 'Send home', 'home-import-outline');
    if (robot.cleaning) return (canDo(this.card.hass, vacuum, { do: 'pause' }) ? button('pause', 'Pause', 'pause') : '') + home;
    if (robot.paused) return button('resume', 'Resume', 'play', true) + home;
    if (robot.returning) return `<button class="pb" disabled>${icon('home-import-outline')}On its way home</button>`;
    if (this.preparing) return home;
    return button('go', start, 'play', true) + (robot.docked ? '' : home);
  }

  /** How to clean: vacuum, mop or both. */
  private modeHtml(vacuum: Vacuum) {
    const mode = moduleOf(vacuum).choices(this.card.hass, vacuum).find(({ how }) => how);
    if (!mode?.options.length) return '';
    const current = this.pending.get(mode.id) ?? mode.value;
    const options = mode.options.map(({ value, label }) => [
      `<button class="${value === current ? 'on' : ''}" aria-pressed="${value === current}" data-cl="mode"`,
      ` data-e="${esc(mode.id)}" data-v="${esc(value)}">${esc(label)}</button>`,
    ].join(''));
    return `<div class="seg cl-mode" role="group" aria-label="How to clean">${options.join('')}</div>`;
  }

  private moreHtml(vacuum: Vacuum) {
    const { hass } = this.card;
    const module = moduleOf(vacuum);
    const parts = module.parts(hass, vacuum);
    const worn = parts.some(({ percent }) => (percent ?? 100) <= 20);
    const settings = module.switches(hass, vacuum).length || module.choices(hass, vacuum).some(({ how }) => !how);
    const button = (kind: string, name: string, symbol: string, tone = '') =>
      `<button class="abtn${tone}" data-cl="${kind}">${icon(symbol)}${name}</button>`;
    return (settings ? button('settings', 'Settings', 'tune-variant') : '')
      + (module.dockJobs(hass, vacuum).length ? button('dock', 'Dock', 'home-roof') : '')
      + (parts.length ? button('parts', 'Upkeep', 'wrench', worn ? ' warn' : '') : '');
  }
}
