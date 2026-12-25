// Chores: a tap on the map picks a room for the vacuum instead of opening it. The side panel shows the vacuum (what
// it is doing, what to clean and how) and the appliances with all their controls. Rooms the robot knows as one are picked as
// one. The picks live on this screen only: another screen doesn't know them. With several robots, the one on this floor is
// shown.

import { openMoreInfo } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { say, sayCount } from '../../core/say.ts';
import { esc } from '../../core/text.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { batteryRing, robotSvg } from '../../devices/vacuum/drawing.ts';
import { canDo, isBusy, moduleOf, readVacuum, roomZones, vacuumColour, vacuumSummary } from '../../devices/vacuum/index.ts';
import type { Vacuum, VacuumCommand, VacuumState } from '../../devices/vacuum/index.ts';
import { createLaundryPanel } from '../../features/laundry/panel.ts';
import { devicesOf } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import { Drawn } from '../../ui/drawn.ts';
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
  return words.length ? say('{list} and {last}', { list: words.join(', '), last }) : last;
}

export class CleanPart {
  card: HomeMap;
  /** The robot's own ids of the picked rooms. */
  picked = new Set<string>();
  /** Whose ids they are. Another robot, or the same one after its settings changed, has them for other rooms. */
  private pickedFor: Vacuum | undefined;
  private pending = new Pending();
  private washers: ReturnType<typeof createLaundryPanel> | null = null;
  /** The robot shown, when it was picked by hand. */
  private chosen: string | undefined;
  private wasBusy = false;
  private sentAt = 0; // when a clean was started here
  private sentText = ''; // what the robot said then: "Starting…" shows only until it reacts
  private drawn = new Drawn();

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
    if (!this.vacuum) return;
    if (id == null) return card.toast(say('The vacuum doesn’t clean the {room:lower}', { room: nameOf(room) }));
    if (this.busy || this.preparing) return card.toast(say('Already cleaning. Send it home to pick again'));
    if (!this.picked.delete(id)) this.picked.add(id);
    card.redraw();
  }

  action(el: HTMLElement | SVGElement, value: string) {
    const { card, vacuum } = this;
    if (!vacuum) return;
    const { e: id, v: option } = el.dataset;
    switch (value) {
      case 'robot':
        this.chosen = id;
        this.picked.clear();
        return card.redraw();
      case 'clear':
        this.picked.clear();
        return card.redraw();
      case 'mode':
        if (!id || option == null) return;
        this.pending.set(id, option);
        void this.pending.track(card, id, card.vacuumControl.run(vacuum, { do: 'choose', id, value: option }));
        return card.redraw();
      case 'settings':
      case 'dock':
      case 'parts':
        return card.popup.open(vacuum, value);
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

  /** Forgets the picks that are no rooms of this robot: nothing on the screen would say that it cleans them. */
  private checkPicks() {
    const { picked, vacuum } = this;
    if (this.pickedFor !== vacuum) picked.clear();
    this.pickedFor = vacuum;
    if (!picked.size) return;
    const { zones } = this;
    // None at all: the robot is away for a moment.
    if (zones.length) for (const id of picked) if (!zones.includes(id)) picked.delete(id);
  }

  draw() {
    const { card, vacuum, state, busy } = this;
    if (this.wasBusy && !busy) this.picked.clear();
    this.checkPicks();
    if (busy) this.sentAt = 0;
    this.wasBusy = busy;
    const here = vacuum && state?.cleaning ? card.roomOf(vacuum) : undefined;
    this.markRooms(this.open && here ? this.zoneOf[here.id] : undefined);
    const rail = card.shadowRoot.getElementById('rail');
    if (!this.open || !rail) return;
    if (!card.shadowRoot.getElementById('chore-wash')) {
      rail.insertAdjacentHTML('beforeend', [
        vacuum ? '<div class="card rc cl" id="chore-vac"></div>' : '', '<div class="cl" id="chore-wash"></div>',
      ].join(''));
      const appliances = devicesOf(card.home, 'appliance');
      this.washers = appliances.length ? createLaundryPanel(appliances) : null;
      if (this.washers) card.shadowRoot.getElementById('chore-wash')?.append(this.washers);
    }
    if (this.washers) this.washers.hass = card.hass;
    if (!vacuum || !state) return;
    this.put('chore-vac', this.vacuumHtml(vacuum, state, busy, here));
  }

  /** An appliance was tapped anywhere: Chores opens with it in view, or in a home without Chores its details. */
  showAppliance({ id, entity }: Appliance): void {
    const { card } = this;
    if (!card.tabs.has('chores')) return void openMoreInfo(card, entity);
    if (card.room) card.showRoom(undefined);
    if (!this.open) card.tabs.open('chores');
    requestAnimationFrame(() => this.washers?.find(id)); // once it has its place
  }

  private put(id: string, html: string) {
    this.drawn.put(this.card.shadowRoot.getElementById(id), html);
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
        el?.classList.toggle('no', open && !!this.vacuum && id == null && !card.model.isLaundry(room));
      }
      if (open && id != null) chip?.setAttribute('aria-pressed', String(picked));
      else chip?.removeAttribute('aria-pressed');
    });
  }

  /** The robot's card: which robot, what it does and where, what is picked, how to clean, its buttons, and what opens in a popup. */
  private vacuumHtml(vacuum: Vacuum, robot: VacuumState, busy: boolean, here: MapRoom | undefined) {
    const { card, names, preparing, vacuums } = this;
    const waiting = !busy && !preparing;
    const everywhere = this.picked.size === this.zones.length;
    const rooms = everywhere && names.length ? say('Everywhere') : sentence(names);
    const what = esc(rooms || (busy ? '' : say(this.zones.length ? 'Tap rooms on the map' : 'Everywhere')));
    const pressed = robot.text === this.sentText ? card.vacuumControl.busy(vacuum) : '';
    const colour = vacuumColour(robot);
    const where = preparing ? say('Getting ready to clean')
      : here ? say('In the {room:lower}', { room: nameOf(here) })
        : robot.docked && !robot.cleaning ? say('On the dock') : vacuumSummary(robot, card.home.units);
    const robots = vacuums.map((v) => `<button class="${v === vacuum ? 'on' : ''}" data-cl="robot" data-e="${esc(v.id)}">${esc(v.name)}</button>`);
    const clear = waiting && names.length ? `<button class="pill" data-cl="clear">${say('Clear [button]')}</button>` : '';
    const start = !names.length || everywhere ? say('Clean everywhere') : this.picked.size === 1 ? say('Clean {rooms:lower}', { rooms })
      : sayCount(names.length, 'Clean {n} room|Clean {n} rooms');
    return [
      robots.length > 1 ? `<div class="seg" role="group" aria-label="${say('Robot')}">${robots.join('')}</div>` : '',
      `<div class="cl-top">${robotSvg(robot.cleaning, colour)}<div class="rc-grow">`,
      `<div class="cl-st" style="color:${colour}">${esc(pressed || robot.text)}</div>`,
      `<div class="cl-sub">${waiting ? `<span class="cl-picks">${what}</span>` : ''}<span>${esc(where)}</span></div></div>`,
      `${batteryRing(robot.battery, robot.charging)}</div>`,
      what && `<div class="cl-what${waiting ? '' : ' busy'}"><span>${what}</span>${clear}</div>`,
      waiting ? this.modeHtml(vacuum) : '',
      `<div class="cl-go">${this.buttonsHtml(vacuum, robot, start)}</div>`,
      this.moreHtml(vacuum),
    ].join('');
  }

  private buttonsHtml(vacuum: Vacuum, robot: VacuumState, start: string) {
    const button = (action: string, name: string, symbol: string, go = false) =>
      `<button class="pb${go ? ' go' : ''}" data-cl="${action}">${icon(symbol)}${esc(name)}</button>`;
    const home = button('home', say('Send home'), 'home-import-outline');
    if (robot.cleaning) return (canDo(this.card.hass, vacuum, { do: 'pause' }) ? button('pause', say('Pause'), 'pause') : '') + home;
    if (robot.paused) return button('resume', say('Resume'), 'play', true) + home;
    if (robot.returning) return `<button class="pb" disabled>${icon('home-import-outline')}${say('On its way home')}</button>`;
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
    return `<div class="seg cl-mode" role="group" aria-label="${say('How to clean')}">${options.join('')}</div>`;
  }

  /** Its settings, dock and upkeep, as far as it has them. */
  private moreHtml(vacuum: Vacuum) {
    const { hass } = this.card;
    const module = moduleOf(vacuum);
    const parts = module.parts(hass, vacuum);
    const worn = parts.some(({ percent }) => (percent ?? 100) <= 20);
    const settings = module.switches(hass, vacuum).length || module.choices(hass, vacuum).some(({ how }) => !how);
    const button = (kind: string, name: string, symbol: string, tone = '') =>
      `<button class="abtn${tone}" data-cl="${kind}">${icon(symbol)}${name}</button>`;
    const more = (settings ? button('settings', say('Settings'), 'tune-variant') : '')
      // It has the button to find a robot too, which any brand may have.
      + (module.dockJobs(hass, vacuum).length || canDo(hass, vacuum, { do: 'locate' }) ? button('dock', say('Dock'), 'home-roof') : '')
      + (parts.length ? button('parts', say('Upkeep'), 'wrench', worn ? ' warn' : '') : '');
    return more && `<div class="cl-more">${more}</div>`;
  }
}
