// The settings, dock and upkeep of a robot vacuum, a card each, for the popups in Chores on the Home Map.
//
//   view.ts     each card as HTML
//   styles.ts   their CSS
//   panel.ts    this file: the element, and what each button does
//
// What a robot can do and says comes from its device module: src/devices/vacuum/.

import { openMoreInfo } from '../../core/ha.ts';
import type { HassServices, HassStates } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { say } from '../../core/say.ts';
import { VacuumControl, canDo, moduleOf, readVacuum } from '../../devices/vacuum/index.ts';
import type { Vacuum, VacuumCommand } from '../../devices/vacuum/index.ts';
import { devicesOf } from '../../home/home.ts';
import { BaseCard } from '../../ui/base-card.ts';
import { ConfirmTap } from '../../ui/confirm-tap.ts';
import { styles } from './styles.ts';
import * as view from './view.ts';

const TAG = 'dashboard-robot-panel';
export type RobotPart = 'settings' | 'dock' | 'parts';
/** `vacuum`: which robot, by its ID. */
interface Options { vacuum: string; part: RobotPart }

class RobotPanel extends BaseCard<Options, HassStates & HassServices> {
  private pending = new Pending(); // options and switches just picked, until HA confirms them
  private confirm = new ConfirmTap(() => this.redraw()); // Reset on a part needs two taps
  private control = new VacuumControl(this);
  private vacuum: Vacuum | undefined;
  private body = '';

  protected override get defaults(): Options { return { vacuum: '', part: 'settings' }; }
  static override styles = styles;

  override reset() {
    this.vacuum = devicesOf(this.home, 'vacuum').find(({ id }) => id === this.config.vacuum);
    this.pending = new Pending();
    this.confirm.clear();
  }

  override signature(hass: HassStates | undefined) {
    this.pending.settle(hass);
    this.body = this.vacuum ? this.partHtml(hass, this.vacuum) : '';
    return this.body;
  }

  override render() {
    return this.body;
  }

  private partHtml(hass: HassStates | undefined, vacuum: Vacuum) {
    const { pending, confirm } = this;
    const module = moduleOf(vacuum);
    switch (this.config.part) {
      case 'settings': return view.settingsCard(
        // Chores has the way to clean beside the map
        module.choices(hass, vacuum).filter(({ how }) => !how).map((choice) => ({ ...choice, value: pending.get(choice.id) ?? choice.value })),
        module.switches(hass, vacuum).map((item) => ({ ...item, on: (pending.get(item.id) ?? (item.on ? 'on' : 'off')) === 'on' })),
      );
      case 'dock': return view.dockCard(module.dockJobs(hass, vacuum), readVacuum(hass, vacuum), canDo(hass, vacuum, { do: 'locate' }));
      case 'parts': return view.partsCard(module.parts(hass, vacuum), (id) => confirm.isArmed(id));
    }
  }

  override onAction(d: DOMStringMap) {
    const { vacuum, control, pending } = this;
    if (!vacuum) return;
    const run = (command: VacuumCommand) => control.run(vacuum, command);
    switch (d.a) {
      case 'locate': void this.report(run({ do: 'locate' }), say('Robot is saying hello')); break;
      case 'press': // dock jobs
        if (d.e) void this.report(run({ do: 'dock', id: d.e }), (d.n || say('Done')) + ' ✓');
        break;
      case 'opt':
        if (!d.e || d.v == null) break;
        pending.set(d.e, d.v);
        void pending.track(this, d.e, run({ do: 'choose', id: d.e, value: d.v }));
        this.redraw();
        break;
      case 'tog': {
        if (!d.e) break;
        const on = d.on !== 'true';
        pending.set(d.e, on ? 'on' : 'off');
        void pending.track(this, d.e, run({ do: 'switch', id: d.e, on }));
        this.redraw();
        break;
      }
      case 'reset':
        if (!d.e) break;
        if (this.confirm.tap(d.e)) void this.report(run({ do: 'reset', id: d.e }), say('{name} reset requested', { name: d.n || say('Part') }));
        this.redraw();
        break;
      case 'info': openMoreInfo(this, vacuum.entity); break;
      default:
    }
  }
}

declare global {
  interface HTMLElementTagNameMap {
    'dashboard-robot-panel': RobotPanel;
  }
}

if (!customElements.get(TAG)) customElements.define(TAG, RobotPanel);

/** One card of a robot. */
export function createRobotPanel(vacuum: Vacuum, part: RobotPart) {
  const panel = document.createElement(TAG);
  panel.setConfig({ vacuum: vacuum.id, part });
  panel.setAttribute('embedded', '');
  return panel;
}
