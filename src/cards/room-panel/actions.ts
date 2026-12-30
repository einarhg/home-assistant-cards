// What each button of the panel does. The closest control says which with `data-act`.

import { openMoreInfo } from '../../core/ha.ts';
import { say } from '../../core/say.ts';
import { emptiedKey, markEmptied } from '../../devices/appliance/index.ts';
import { modeCall } from '../../devices/climate/thermostat.ts';
import { coverButtonCall } from '../../devices/cover.ts';
import { switchLights } from '../../devices/light/lights.ts';
import { lightRow } from '../../devices/light/room-lights.ts';
import { sceneCall } from '../../devices/light/scenes.ts';
import { mapChange, readVacuum } from '../../devices/vacuum/index.ts';
import { runAction } from '../../features/actions/actions.ts';
import { toggleRoom } from '../../features/lights/controls.ts';
import { actionsOn, devicesIn, devicesOf } from '../../home/home.ts';
import type { RoomPanel } from './index.ts';
import { zoneOf } from './model.ts';

export function act(card: RoomPanel, d: DOMStringMap) {
  const { home, room } = card;
  switch (d.act) {
    case 'source':
      card.source = d.source === 'film' ? 'film' : 'music';
      card.redraw();
      break;
    case 'plus':
    case 'minus':
      if (room?.climate) card.targets.step(room.climate, d.act === 'plus' ? 1 : -1);
      break;
    case 'mode': if (room?.climate && d.mode) void card.call(...modeCall(room.climate, d.mode)); break;
    case 'light':
    case 'lamps':
      if (room) toggleRoom(card, lightRow(card.hass, home, room));
      break;
    case 'lamp': {
      const lamp = card.lamp(d.k);
      if (lamp?.na) card.toast(say('{name} is offline', { name: lamp.name }));
      else if (lamp) void card.call(...switchLights(lamp.on ? 'off' : 'on', lamp.ids));
      break;
    }
    case 'cover': {
      const covers = room ? devicesIn(home, room.id, 'cover')
        .filter((_, k) => (d.k == null || k === Number(d.k))).map(({ entity }) => entity) : [];
      const call = coverButtonCall(card.hass, d.do, covers, true);
      if (call) void card.call(...call);
      break;
    }
    case 'alarm':
      if (room?.alarm) card.alarm.toggle(room.alarm, Number(d.k));
      break;
    case 'alarm-move':
      if (room?.alarm) card.alarm.move(room.alarm, Number(d.k), Number(d.by));
      break;
    case 'alarm-does':
      if (room?.alarm) card.alarm.toggleDoes(room.alarm, d.k === 'covers' ? 'covers' : 'lights');
      break;
    case 'scene': if (d.ent) void card.call(...sceneCall(d.ent)); break;
    case 'action': {
      const action = actionsOn(home, 'room-panel', room).find(({ key }) => key === d.id);
      if (action) runAction(card, action, card.confirm);
      card.redraw();
      break;
    }
    case 'cleanup': {
      const vacuum = devicesOf(home, 'vacuum').find(({ id }) => id === d.id);
      const zone = vacuum && room && zoneOf(card.hass, home, room, vacuum);
      if (!vacuum) return;
      const change = mapChange(card.hass, vacuum);
      if (change && (change.another || room && change.gone.includes(room.id)) && !readVacuum(card.hass, vacuum).cleaning) return;
      void card.vacuumControl.toggle(vacuum, zone == null ? [] : [zone], card.confirm);
      break;
    }
    case 'nav':
      card.nav(d.path);
      break;
    case 'emptied': {
      const appliance = devicesOf(home, 'appliance').find(({ id }) => id === d.id);
      if (appliance && card.confirm.tap(emptiedKey(appliance))) void card.report(card.call(...markEmptied(appliance)), say('Marked as emptied'));
      card.redraw();
      break;
    }
    case 'more':
      if (d.ent) openMoreInfo(card, d.ent);
      break;
    default:
  }
}
