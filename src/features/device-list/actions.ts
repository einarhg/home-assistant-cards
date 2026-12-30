// What a tap on the row of a device does: locks a door, presses a button of a device, or sets what a home lets its cards set.

import { canLock, openMoreInfo, stateOf } from '../../core/ha.ts';
import { Pending } from '../../core/pending.ts';
import { say } from '../../core/say.ts';
import { coverCall, coverPosition } from '../../devices/cover.ts';
import type { CoverCommand } from '../../devices/cover.ts';
import { lineOf } from '../../devices/facts.ts';
import { lockCall } from '../../devices/lock.ts';
import { buttonsOf, callOf, controlsOf, moduleOf, setCall } from '../../devices/other/index.ts';
import { playerCall } from '../../devices/player/player.ts';
import { devicesOf } from '../../home/home.ts';
import type { ConfirmTap } from '../../ui/confirm-tap.ts';
import type { CardHost } from '../../ui/host.ts';
import { pressDoes, pressKey, switchTo } from './rows.ts';
import type { Look } from './rows.ts';

/** Locks a door that is unlocked. No card unlocks one. */
export function lockDoor(card: Pick<CardHost, 'hass' | 'report' | 'call'>, entity: string) {
  if (canLock(stateOf(card.hass, entity))) void card.report(card.call(...lockCall(entity)), say('Locking…'));
}

/** The devices of no kind that a card lists: what can be pressed or set on them. */
export class DeviceControls {
  private readonly card: Pick<CardHost, 'home' | 'hass' | 'isConnected' | 'call' | 'report' | 'redraw'> & EventTarget;
  private readonly confirm: ConfirmTap;
  /** What was just set here, until Home Assistant says the same. Then quick taps on a number add up. */
  private pending = new Pending();

  constructor(card: DeviceControls['card'], confirm: ConfirmTap) {
    this.card = card;
    this.confirm = confirm;
  }

  /** One of its choices was picked. Everything else is a tap, which the card hands over. */
  bind(root: ShadowRoot) {
    root.addEventListener('change', ({ target }) => {
      if (target instanceof HTMLSelectElement && target.dataset.set) this.set(target.dataset.id, target.dataset.set, target.value);
    });
  }

  /** What the rows are drawn with. */
  get look(): Look {
    const { card: { hass, home }, pending, confirm } = this;
    pending.settle(hass);
    if (confirm.armed) {
      for (const one of devicesOf(home, 'other')) {
        for (const { id } of buttonsOf(hass, one)) confirm.settle(pressKey(one.id, id), pressDoes(hass, one, id));
        for (const each of controlsOf(hass, one)) {
          if (each.is === 'switch') confirm.settle(pressKey(one.id, each.id), each.offline ? '' : switchTo(each, each.on ? 'off' : 'on'));
        }
      }
    }
    return { when: home, armed: confirm.armed, state: (id) => pending.value(hass, id) };
  }

  /** A tap on what has a data-act in a row. False when that is something else. */
  tap({ act, e: entity = '', id, s: command = '', set, to, button }: DOMStringMap) {
    const { card } = this;
    switch (act) {
      case 'lock': lockDoor(card, entity); break;
      case 'press': this.press(id, button); break;
      case 'set': this.set(id, set, to); break;
      case 'spk': void card.call(...playerCall(entity, 'media_play_pause')); break;
      case 'more': if (entity) openMoreInfo(card, entity); break;
      case 'svc': {
        const [first, ...others] = entity.split(',').filter((one) => coverPosition(card.hass, one) !== null);
        if (first) void card.call(...coverCall(command.slice('cover.'.length) as CoverCommand, others.length ? [first, ...others] : first));
        break;
      }
      default: return false;
    }
    return true;
  }

  private device(id: string | undefined) { return devicesOf(this.card.home, 'other').find((other) => other.id === id); }

  press(id: string | undefined, pressed: string | undefined) {
    const { card, confirm } = this, device = this.device(id), module = device && moduleOf(device);
    const button = device && buttonsOf(card.hass, device).find((one) => one.id === pressed);
    const call = button && callOf(card.hass, device, button.id);
    // A module that fails during the tap leaves the basics, whose button of that name may do something else.
    if (!call || moduleOf(device) !== module) return card.redraw();
    const sure = confirm.go(pressKey(device.id, button.id), lineOf(call), !!button.confirm);
    card.redraw();
    if (sure) void card.report(card.call(...call), `${device.name} · ${button.name}`);
  }

  /** `to`: what it is to be, as a state. It may have changed since the row was drawn, so it is looked up anew. */
  set(id: string | undefined, name: string | undefined, to = '') {
    const { card, confirm, pending } = this, device = this.device(id);
    const control = device && controlsOf(card.hass, device, this.look.state).find((one) => one.id === name);
    const call = control && setCall(card.hass, device, control.id, to);
    if (!call) return card.redraw(); // the choice goes back to what it is
    if (control.is === 'switch' && !confirm.go(pressKey(device.id, control.id), switchTo(control, to), true)) return card.redraw();
    pending.set(control.entity, to);
    card.redraw();
    void pending.track(card, control.entity, card.call(...call));
    // A device may take it and do nothing. Then what it says shows again, without anything new from Home Assistant.
    setTimeout(() => { if (this.card.isConnected) this.card.redraw(); }, pending.ms + 100);
  }
}
