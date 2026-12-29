// The form for the home's devices: everything that isn't a light, a thermostat or a sensor of a room. A new one is picked from what Home
// Assistant has, or made by its kind.

import { say } from '../../core/say.ts';
import { usualName } from '../../home/home.ts';
import type { Kind } from '../../home/home.ts';
import type { Settings } from '../../home/settings.ts';
import { usedEntities } from '../../home/used.ts';
import { html } from '../../ui/html.ts';
import { haIcon } from '../../ui/icon.ts';
import { idFrom } from './draft.ts';
import { entitySays } from './entities.ts';
import type { FormField } from './form.ts';
import { DeviceSwap } from './device-swap.ts';
import { DEVICE_ICONS, KINDS } from './fields/device-labels.ts';
import { deviceName, roomName } from './fields/words.ts';
import { inventory } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';
import { ListForm } from './list-form.ts';
import { settingsFor } from './report.ts';

type Device = NonNullable<Settings['devices']>[number];
const isKind = (kind: string | undefined): kind is Kind => !!kind && kind in KINDS;
/** So many that were found are listed at once. */
const LISTED = 12;

export class DevicesForm extends ListForm<Device> {
  readonly title = say('Devices');
  protected readonly key = 'devices';
  /** Somebody looks for a new one. */
  private adding = false;
  private wanted = '';
  /** Another machine takes the place of the open one. */
  private swap: DeviceSwap | undefined;
  private focus = '';

  /** `found`: the entity of a device that Home Assistant has, to add it at once. */
  constructor(source: Settings, hass: SetupHass, found?: string) {
    super(source, hass);
    if (found) this.take(this.found.find(({ entity }) => entity === found));
  }

  get missingPath() {
    const n = this.list.findIndex(({ entity }) => !entity);
    return n < 0 ? '' : `devices/${n}/entity`;
  }
  get lacks() { return this.missingPath ? say('Each device needs an entity.') : ''; }

  override input(field: FormField) {
    if (this.swap?.input(field)) return;
    if (field.name === 'wanted') this.wanted = field.value;
    else super.input(field);
  }

  override act(data: DOMStringMap) {
    const { do: what, kind, entity } = data;
    if (what === 'swap') {
      this.show(Number(data.n));
      this.swap = new DeviceSwap(this, Number(data.n));
      this.focus = '[name=swap],[data-do=unswap]';
    } else if (what === 'unswap' || what === 'swapped') {
      if (what === 'unswap') this.swap?.leave();
      this.show(this.open);
      this.focus = '[data-do=swap]';
    } else if (what === 'add') {
      this.adding = !this.adding;
      this.wanted = '';
      this.show(undefined);
    } else if (what === 'found') this.take(this.found.find((one) => one.entity === entity && one.kind === kind));
    else if (what === 'kind' && isKind(kind)) this.make({ kind, ...(kind === 'appliance' && { type: 'washer' }) });
    else super.act(data);
  }

  protected override show(n: number | undefined) {
    this.swap = undefined;
    super.show(n);
  }
  protected override restarted() {
    this.swap = undefined;
    super.restarted();
  }
  override takeFocus() {
    const { focus } = this;
    this.focus = '';
    return focus || super.takeFocus();
  }

  /** What Home Assistant has and the settings don't. */
  private get found() {
    const used = usedEntities(this.draft);
    return inventory(this.hass).filter(({ kind, entity }) => kind && entity && !used.has(entity));
  }

  private take(device: FoundDevice | undefined) {
    if (!device) return;
    const room = Object.entries(this.draft.rooms).find(([, { area }]) => area && area === device.area)?.[0];
    this.make({ name: device.name, ...settingsFor(device, room) });
  }

  private make(device: { kind?: Kind | undefined; name?: string; [key: string]: unknown }) {
    const { name = isKind(device.kind) ? device.kind : '' } = device;
    this.put({ id: idFrom(name, new Set(this.list.map(({ id }) => id))), ...device } as unknown as Device);
    this.adding = false;
  }

  /** The films may be on a TV that goes. */
  protected override remove(n: number) {
    const id = this.list[n]?.id, { films } = this.draft;
    super.remove(n);
    if (films?.tv !== id || !films) return;
    const { tv: _, ...others } = films;
    this.draft = { ...this.draft, films: others };
  }

  protected row(device: Device) {
    const { hass, draft } = this, { entity, room, kind, icon } = device;
    const is = kind === 'appliance' ? usualName(device) : say(KINDS[kind]);
    const about = [is, room && roomName(draft, hass.areas, room), entity && entitySays(hass, entity)];
    return { icon: icon ?? DEVICE_ICONS[kind], name: deviceName(device), about: about.filter(Boolean).join(' · ') };
  }

  protected override notes(device: Device) {
    const { floors } = this.draft.plan ?? {};
    const placed = device.at || device.kind === 'person' || 'line' in device && device.line || 'opening' in device && device.opening;
    return !floors?.length || placed ? '' : html`<p class="note">${say('It isn’t on the plan yet. Save it, and then put it there under “Floor plan”.')}</p>`;
  }

  protected override instead() { return this.swap?.html(); }
  /** While another machine is chosen, its list says what changes. */
  review() { return this.swap?.tellsAll(this.source) ? html`` : undefined; }
  /** A person is nobody else. */
  protected override more({ kind, entity }: Device, n: number) {
    return kind === 'person' || !entity ? '' : html`<button class="btn" data-do="swap" data-n=${n}>${say('Replaced by another one')}</button>`;
  }

  protected addHtml() {
    const { adding, wanted, hass, draft } = this;
    const start = html`<button class="btn" data-do="add" aria-expanded=${adding}>${haIcon('mdi:plus')}${say('Add a device')}</button>`;
    if (!adding) return start;
    const words = wanted.toLowerCase().split(/\s+/), all = this.found;
    const nameOf = ({ kind }: FoundDevice) => say(KINDS[kind!]);
    const areaOf = ({ area }: FoundDevice) => hass.areas?.[area ?? '']?.name ?? '';
    const fits = all.filter((one) => words.every((word) => `${one.name} ${nameOf(one)} ${areaOf(one)} ${one.entity}`.toLowerCase().includes(word)));
    const row = (one: FoundDevice) => html`<button class="btn wide" data-do="found" data-kind=${one.kind!} data-entity=${one.entity!}>${
      haIcon(DEVICE_ICONS[one.kind!])}<span>${
      one.name}<small>${[nameOf(one), areaOf(one), entitySays(hass, one.entity!)].filter(Boolean).join(' · ')}</small></span>${haIcon('mdi:plus')}</button>`;
    return html`${start}<div class="room adding">
      ${all.length ? html`<h3>${say('Found in Home Assistant')}</h3>`
        : html`<p>${say('Everything that the cards know in Home Assistant is here already.')}</p>`}
      ${all.length > LISTED ? html`<label>${say('Search')}<input type="search" name="wanted" .value=${wanted} autocomplete="off"
        placeholder=${say('Name, kind or room')}></label>` : ''}
      <div class="listed">${fits.slice(0, LISTED).map(row)}</div>
      ${fits.length > LISTED ? html`<p>${say('And {n} more.', { n: fits.length - LISTED })}</p>` : all.length && !fits.length
        ? html`<p>${say('Nothing found')}</p>` : ''}
      <h3>${say('Or choose what it is')}</h3><div class="tasks">${(Object.keys(KINDS) as Kind[])
        .filter((kind) => kind !== 'person' || Object.keys(draft.rooms).length).map((kind) =>
          html`<button class="btn" data-do="kind" data-kind=${kind}>${haIcon(DEVICE_ICONS[kind])}${say(KINDS[kind])}</button>`)}</div></div>`;
  }
}
