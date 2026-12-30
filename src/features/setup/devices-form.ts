// The form for the home's devices: everything that isn't a light, a thermostat or a sensor of a room. A new one is picked from what Home
// Assistant has, or made by its kind.

import { say } from '../../core/say.ts';
import { usualName } from '../../home/home.ts';
import type { Kind } from '../../home/home.ts';
import type { Settings } from '../../home/settings.ts';
import { html } from '../../ui/html.ts';
import { askingHtml, foundOf, requestAbout } from './ask-device.ts';
import { DeviceFinder, offersOf } from './device-finder.ts';
import { idFrom } from './draft.ts';
import { entitySays } from './entities.ts';
import type { FormField } from './form.ts';
import { DeviceSwap } from './device-swap.ts';
import { DEVICE_ICONS, KINDS } from './fields/device-labels.ts';
import { deviceName, roomName } from './fields/words.ts';
import { inventory } from './inventory.ts';
import type { FoundDevice, SetupHass } from './inventory.ts';
import { isNowhere } from './left-out.ts';
import { ListForm } from './list-form.ts';
import { settingsFor } from './report.ts';
import { topics } from './topics.ts';

type Device = NonNullable<Settings['devices']>[number];
const isKind = (kind: string | undefined): kind is Kind => !!kind && kind in KINDS;
export class DevicesForm extends ListForm<Device> {
  readonly title = say('Devices');
  protected readonly key = 'devices';
  protected readonly topics = topics.devices;
  private readonly finder = new DeviceFinder();
  /** Another machine takes the place of the open one. */
  private swap: DeviceSwap | undefined;
  /** The request for an LLM about one device, to read before it is copied. */
  private asking: { name: string; text: string } | undefined;
  private focus = '';

  /** `found`: the entity of a device that Home Assistant has, to add it at once. */
  constructor(source: Settings, hass: SetupHass, found?: string) {
    super(source, hass);
    if (found) this.take(this.offered(found));
  }

  get missingPath() {
    const n = this.list.findIndex(({ entity }) => !entity);
    return n < 0 ? '' : `devices/${n}/entity`;
  }
  get lacks() { return this.missingPath ? say('Each device needs an entity.') : ''; }

  override input(field: FormField) {
    if (this.swap?.input(field)) return;
    if (field.name === 'wanted') this.finder.look(field.value);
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
      this.finder.toggle();
      this.show(undefined);
      this.focus = '[data-do=add]';
    } else if (what === 'every') this.finder.showEvery();
    else if (what === 'whole') this.finder.showWhole();
    else if (what === 'ask') this.askAbout(data);
    else if (what === 'asked') {
      this.asking = undefined;
      this.focus = '[data-do=ask]';
    } else if (what === 'found') this.take(this.offered(entity, kind));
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

  /** What Home Assistant has and the settings don't, by the entity that would stand for it. */
  private offered(entity: string | undefined, kind?: string) {
    return offersOf(this.hass, this.draft).map(({ as }) => as).find((one) => one && one.entity === entity && (!kind || one.kind === kind));
  }
  /** Shows what an LLM would be told: about the device in place `n`, or about one that isn't in the settings. */
  private askAbout({ n, device: id }: DOMStringMap) {
    const { hass, list } = this, device = n ? list[Number(n)] : undefined;
    const found = device ? foundOf(hass, device) : inventory(hass).find((one) => one.id === id);
    if (device || found) this.asking = { name: device ? deviceName(device) : found!.name, text: requestAbout(hass, found, device) };
    this.focus = '[data-a=ask]';
  }

  private take(device: FoundDevice | undefined) {
    if (!device) return;
    const room = Object.entries(this.draft.rooms).find(([, { area }]) => area && area === device.area)?.[0];
    this.make({ name: device.name, ...settingsFor(device, room) });
  }

  private make(device: { kind?: Kind | undefined; name?: string; [key: string]: unknown }) {
    const { name = isKind(device.kind) ? device.kind : '' } = device;
    this.put({ id: idFrom(name, new Set(this.list.map(({ id }) => id))), ...device } as unknown as Device);
    this.finder.toggle(false);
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
    if (floors?.length && isNowhere(this.draft.home?.tabs, device)) {
      return html`<p class="note">${say('Only the list of all devices has it. Give it a room, a place on the plan or a tab to have it on the map too.')}</p>`;
    }
    const placed = device.at || device.kind === 'person' || 'line' in device && device.line || 'opening' in device && device.opening;
    return !floors?.length || placed ? '' : html`<p class="note">${say('It isn’t on the plan yet. Save it, and then put it there under “Floor plan”.')}</p>`;
  }

  protected override instead() { return this.swap?.html(); }
  /** While another machine is chosen, its list says what changes. */
  review() { return this.swap?.tellsAll(this.source) ? html`` : undefined; }
  /** A person is nobody else. */
  protected override more({ kind, entity }: Device, n: number) {
    return kind === 'person' || !entity ? '' : html`<button class="btn" data-do="swap" data-n=${n}>${say('Replaced by another one')}</button>
      <button class="btn" data-do="ask" data-n=${n}>${say('Ask an LLM')}</button>`;
  }

  protected override get searches() { return super.searches && !this.finder.open; }
  protected addHtml() { return this.finder.html(this.hass, this.draft); }

  /** What an LLM is told about a device takes the whole page until somebody goes back. */
  override html() { return this.asking ? askingHtml(this.asking.name, this.asking.text) : super.html(); }
}
