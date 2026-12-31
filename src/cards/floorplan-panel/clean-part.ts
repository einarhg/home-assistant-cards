// Chores: a tap on the map picks a room for the vacuum instead of opening it. The side panel shows the vacuum (what
// it is doing, what to clean and how) and the appliances with all their controls. Rooms the robot knows as one are picked as
// one. The picks live on this screen only: another screen doesn't know them. With several robots, the one on this floor is
// shown.

import { openMoreInfo } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { say, sayCount, sayList } from '../../core/say.ts';
import type { Appliance } from '../../devices/appliance/index.ts';
import { batteryRing, robotSvg } from '../../devices/vacuum/drawing.ts';
import {
  canDo, everywhereKey, everywhereText, isBusy, mapNow, moduleOf, readVacuum, roomsBehind, roomZones, settleStart, vacuumColour, vacuumSummary,
} from '../../devices/vacuum/index.ts';
import type { Vacuum, VacuumState } from '../../devices/vacuum/index.ts';
import { createLaundryPanel } from '../../features/laundry/panel.ts';
import { devicesOf, floorOf } from '../../home/home.ts';
import type { MapRoom } from '../../home/home.ts';
import { reveal } from './page.ts';
import { armedAttributes } from '../../ui/confirm-tap.ts';
import { attributes, html, nothing } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import type { HomeMap } from './card.ts';

/** The dock may wash the mop for a while before the robot sets off. */
const START_WAIT = 3 * 60_000;

const icon = (name: string) => haIcon(`mdi:${name}`);

const nameOf = (room: MapRoom | undefined) => room?.name ?? '';

export class CleanPart {
  card: HomeMap;
  /** The robot's own ids of the picked rooms. */
  picked = new Set<string>();
  /** Whose ids they are. Another robot, or the same one after its settings changed, has them for other rooms. */
  private pickedFor: Vacuum | undefined;
  private mapId: string | undefined;
  private pending = new Pending();
  private washers: ReturnType<typeof createLaundryPanel> | null = null;
  /** The robot shown, when it was picked by hand. */
  private chosen: string | undefined;
  private wasBusy = false;
  private sentAt = 0; // when a clean was started here

  constructor(card: HomeMap) {
    this.card = card;
  }

  get open() {
    return this.card.tabs.tab === 'chores';
  }

  private get vacuums() { return devicesOf(this.card.home, 'vacuum'); }

  /** The robot shown: the one picked if it is on this floor, else this floor's. On a floor without any, the first, which says where it is. */
  get vacuum(): Vacuum | undefined {
    const { vacuums, card } = this;
    const here = vacuums.filter((vacuum) => floorOf(card.home, vacuum) === card.floor);
    return here.find(({ id }) => id === this.chosen) ?? here[0] ?? vacuums[0];
  }

  openRobot(id: string) {
    this.chosen = id;
    this.card.tabs.open('chores');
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

  /** The names of every room behind the picked zones. */
  private get names() {
    const { card: { hass, home }, picked, vacuum } = this;
    return vacuum ? roomsBehind(hass, home, vacuum, picked).map(({ name }) => name) : [];
  }

  /** The home's settings may have other appliances now. */
  reset() {
    this.washers = null;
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
    const [appliance] = room ? card.model.appliances(room) : [];
    if (id == null && appliance) return this.showAppliance(appliance);
    if (!this.vacuum) return;
    if (id == null) return card.toast(say('The vacuum doesn’t clean the {room:lower}', { room: nameOf(room) }));
    if (this.busy || this.preparing) return card.toast(say('Already cleaning. Send it home to pick again'));
    card.confirm.clear();
    if (!this.picked.delete(id)) this.picked.add(id);
    card.redraw();
    if (card.matches('.isport,.stacked')) reveal(card.shadowRoot, '[data-cl=go]');
  }

  action(el: HTMLElement | SVGElement, value: string) {
    const { card, vacuum } = this;
    if (!vacuum) return;
    const { e: id, v: option } = el.dataset;
    switch (value) {
      case 'robot':
        this.chosen = id;
        this.picked.clear();
        // Its rooms are on its own floor.
        card.showFloor(floorOf(card.home, this.vacuums.find((v) => v.id === id) ?? vacuum)!.id);
        return card.redraw();
      case 'clear':
        this.picked.clear();
        return card.redraw();
      case 'mode':
        if (!id || option == null) return;
        this.pending.set(id, option);
        void this.pending.track(card, id, card.vacuumControl.run(vacuum, { do: 'choose', id, value: option }));
        return card.redraw();
      case 'details': return openMoreInfo(card, vacuum.entity);
      case 'settings':
      case 'dock':
      case 'parts':
        return card.popup.open(vacuum, value);
      case 'go': {
        const zones = [...this.picked];
        this.checkPicks();
        if (zones.length !== this.picked.size || zones.some((id) => !this.zones.includes(id))) return card.redraw();
        // One command takes several rooms.
        if (zones.length) return this.sent(card.vacuumControl.run(vacuum, { do: 'rooms', zones }));
        return this.sent(card.vacuumControl.everywhere(vacuum, card.confirm));
      }
      case 'pause':
      case 'resume':
      case 'home':
        this.sentAt = 0;
        return void card.vacuumControl.run(vacuum, { do: value });
      default:
    }
  }

  /** A clean was started here, once Home Assistant has taken the command. */
  private sent(request: Promise<boolean>) {
    void request.then((accepted) => {
      if (!accepted) return;
      this.sentAt = Date.now();
      this.card.redraw();
    });
  }

  /** What this part shows beyond the map's own entities. */
  signature() {
    const { card, vacuum } = this;
    this.pending.settle(card.hass);
    if (!this.open || !vacuum) return '';
    return JSON.stringify([
      vacuum.id, [...this.picked], this.pending.key(), this.preparing, card.vacuumControl.busy(vacuum), card.confirm.armed,
      card.sigOf(card.hass, moduleOf(vacuum).watches(vacuum)),
    ]);
  }

  /** Forgets the picks that are no rooms of this robot: nothing on the screen would say that it cleans them. */
  private checkPicks() {
    const { picked, vacuum } = this;
    const id = vacuum && mapNow(this.card.hass, vacuum)?.id;
    if (this.pickedFor !== vacuum) {
      picked.clear();
      this.mapId = undefined;
    }
    if (id && this.mapId && id !== this.mapId) {
      picked.clear();
      this.card.confirm.clear();
    }
    if (id) this.mapId = id;
    this.pickedFor = vacuum;
    if (!picked.size) return;
    const { zones } = this;
    // None at all: the robot is away for a moment.
    if (zones.length || this.vacuum && mapNow(this.card.hass, this.vacuum)) for (const id of picked) if (!zones.includes(id)) picked.delete(id);
  }

  draw() {
    const { card, vacuum, state, busy } = this;
    if (this.wasBusy && !busy) this.picked.clear();
    this.checkPicks();
    if (busy) this.sentAt = 0;
    this.wasBusy = busy;
    const here = vacuum && state?.cleaning ? card.roomOf(vacuum) : undefined;
    this.markRooms(this.open && here ? this.zoneOf[here.id] : undefined);
    if (!this.open) return;
    const appliances = devicesOf(card.home, 'appliance');
    if (appliances.length) this.washers ??= createLaundryPanel(appliances);
    if (this.washers) this.washers.hass = card.hass;
    card.fill('chore-wash', html`${this.washers}`);
    card.fill('chore-vac', vacuum && state ? this.vacuumHtml(vacuum, state, busy, here) : nothing);
  }

  /** An appliance was tapped anywhere: Chores opens with it in view, or in a home without Chores its details. */
  showAppliance({ id, entity }: Appliance): void {
    const { card } = this;
    if (!card.tabs.has('chores')) return void openMoreInfo(card, entity);
    if (card.room) card.showRoom(undefined);
    if (!this.open) card.tabs.open('chores');
    requestAnimationFrame(() => this.washers?.find(id)); // once it has its place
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
        el?.classList.toggle('chosen', picked);
        el?.classList.toggle('now', now != null && id === now);
        el?.classList.toggle('no', open && !!this.vacuum && id == null && !card.model.appliances(room).length);
      }
      if (open && id != null) chip?.setAttribute('aria-pressed', String(picked));
      else chip?.removeAttribute('aria-pressed');
    });
  }

  /** The robot's card: which robot, what it does and where, what is picked, how to clean, its buttons, and what opens in a popup. */
  private vacuumHtml(vacuum: Vacuum, robot: VacuumState, busy: boolean, here: MapRoom | undefined) {
    const { card, names, preparing, vacuums } = this;
    const waiting = !busy && !preparing;
    const rooms = sayList(names);
    const whereTo = this.card.home.floors.length > 1 ? card.floor.name : '';
    const what = rooms ? [whereTo, rooms].filter(Boolean).join(' · ') : (busy ? '' : say(this.zones.length ? 'Tap rooms on the map' : 'Everywhere'));
    const late = card.vacuumControl.isLate(vacuum);
    const pressed = late ? '' : card.vacuumControl.busy(vacuum);
    const colour = vacuumColour(robot);
    const where = preparing ? say('Getting ready to clean')
      : here ? say('In the {room:lower}', { room: nameOf(here) })
        : robot.docked && !robot.cleaning ? say('On the dock') : vacuumSummary(robot, card.home.units);
    const robots = vacuums.map((v) =>
      html`<button aria-pressed=${v === vacuum} data-cl="robot" data-e=${v.id}>${v.name}</button>`);
    const clear = waiting && names.length ? html`<button class="btn quiet" data-cl="clear">${say('Clear [button]')}</button>` : '';
    const start = !names.length ? everywhereText(card.home, vacuum) : this.picked.size === 1 ? say('Clean {rooms:lower}', { rooms })
      : sayCount(names.length, 'Clean {n} room|Clean {n} rooms');
    return html`${robots.length > 1 ? html`<div class="pick" role="group" aria-label=${say('Robot')}>${robots}</div>` : ''}
      <div class="cl-top">${robotSvg(vacuum.name, robot.cleaning, colour)}<div class="rc-grow">
        <div class="cl-st" style="color:${colour}">${pressed || robot.text}</div>
        <div class="cl-sub">${waiting ? html`<span class="cl-picks">${what}</span>` : ''}<span>${where}</span></div></div>
        ${batteryRing(robot.battery, robot.charging)}</div>
      ${late ? html`<div class="cl-what busy" role="status"><span>${say('No reaction yet')}</span>
        <button class="btn quiet" data-cl="details">${say('Details')}</button></div>` : ''}
      <div class="cl-job">${what ? html`<div class="cl-what${waiting ? '' : ' busy'}"><span>${what}</span>${clear}</div>` : ''}
        <div class="cl-go">${this.buttonsHtml(vacuum, robot, start)}</div></div>
      ${waiting ? this.modeHtml(vacuum) : ''}
      ${this.moreHtml(vacuum)}`;
  }

  private buttonsHtml(vacuum: Vacuum, robot: VacuumState, start: string) {
    const button = (action: string, name: string, symbol: string, go = false) =>
      html`<button class="btn large${go ? ' go' : ''}" data-cl=${action}>${icon(symbol)}${name}</button>`;
    const home = button('home', say('Send home'), 'home-import-outline');
    settleStart(this.card.hass, vacuum, this.card.confirm);
    if (robot.cleaning) return [canDo(this.card.hass, vacuum, { do: 'pause' }) ? button('pause', say('Pause'), 'pause') : '', home];
    if (robot.paused) return [button('resume', say('Resume'), 'play', true), home];
    if (robot.returning) return html`<button class="btn large" disabled>${icon('home-import-outline')}${say('On its way home')}</button>`;
    if (this.preparing) return home;
    const waits = !this.picked.size && this.card.confirm.isArmed(everywhereKey(vacuum));
    const dead = robot.offline || !canDo(this.card.hass, vacuum, { do: 'start' });
    return [
      html`<button class="btn large go" data-cl="go" ${attributes(armedAttributes(waits, start))} ?disabled=${dead}>${icon('play')}${
        waits ? say('Tap again: {name}', { name: start }) : start}</button>`,
      robot.docked || robot.offline ? '' : home,
    ];
  }

  /** How to clean: vacuum, mop or both. The robot has it at once, unlike the rooms above, which wait for the button that starts. */
  private modeHtml(vacuum: Vacuum) {
    const mode = moduleOf(vacuum).choices(this.card.hass, vacuum).find(({ how }) => how);
    if (!mode?.options.length) return '';
    const current = this.pending.get(mode.id) ?? mode.value;
    const options = mode.options.map(({ value, label }) => {
      const on = value === current;
      return html`<button aria-pressed=${on} data-cl="mode" data-e=${mode.id} data-v=${value}>${label}</button>`;
    });
    return html`<div class="cl-how"><div><b>${say('How to clean')}</b><small>${say('Mode changes immediately')}</small></div>
      <div class="pick" role="group" aria-label=${say('How to clean')}>${options}</div></div>`;
  }

  /** Its settings, dock and upkeep, as far as it has them. */
  private moreHtml(vacuum: Vacuum) {
    const { hass } = this.card;
    const module = moduleOf(vacuum);
    const parts = module.parts(hass, vacuum);
    const worn = parts.some(({ percent }) => (percent ?? 100) <= 20);
    const settings = module.switches(hass, vacuum).length || module.choices(hass, vacuum).some(({ how }) => !how);
    const button = (kind: string, name: string, symbol: string, tone = '') =>
      html`<button class="btn${tone}" data-cl=${kind}>${icon(symbol)}${name}</button>`;
    const more = [
      settings && button('settings', say('Settings'), 'tune-variant'),
      // It has the button to find a robot too, which any brand may have.
      (module.dockJobs(hass, vacuum).length || canDo(hass, vacuum, { do: 'locate' })) && button('dock', say('Dock'), 'home-roof'),
      parts.length && button('parts', say('Upkeep'), 'wrench', worn ? ' warn' : ''),
    ].filter(Boolean);
    return more.length ? html`<div class="cl-more">${more}</div>` : '';
  }
}
