// What a room's name on the plan says, and its colour: how warm and humid it is on Home, one of the two in Climate, how
// bright it is in Lights.

import { oneDecimal } from '../../core/num.ts';
import { say } from '../../core/say.ts';
import { celsius } from '../../core/units.ts';
import { unavailableLights, lightRow } from '../../devices/light/room-lights.ts';
import type { MapRoom } from '../../home/home.ts';
import { lampsShown, together } from '../../features/lights/model.ts';
import { humidityColor, tempColor } from '../../ui/colors.ts';
import type { PlanModel } from './model.ts';

/** Home and Chores show the light. Climate colours the rooms by a reading, and Lights shows only light. */
export type PlanView = 'light' | 'temperature' | 'humidity' | 'brightness';

const colourOf = ({ home }: PlanModel, t: number) => tempColor(celsius(t, home.units));

// A name alone means no sensor. Keep a missing reading distinct from zero.
const unmonitored = { text: '', color: '' };
const unknown = () => ({ text: say('Unknown'), color: '' });

/** How bright a room's lit lamps are together. Nothing for a room without lamps. */
export function brightness(model: PlanModel, room: MapRoom) {
  const { lamps } = lightRow(model.hass, model.home, room);
  if (!lamps.length) return undefined;
  return together(model.hass, lampsShown(model.hass, lamps)).level;
}

export function roomLabel(model: PlanModel, room: MapRoom, view: PlanView) {
  if (view === 'brightness') {
    const level = brightness(model, room);
    if (!level && unavailableLights(model.hass, lightRow(model.hass, model.home, room).lamps)) return unknown();
    return level == null ? unmonitored : level ? { text: `${level}%`, color: '#ffd9a0' } : { text: say('Off'), color: '#93a4c4' };
  }
  const label = ownLabel(model, room, view);
  const source = view === 'light' ? undefined : colourSource(model, room);
  return source ? { ...label, color: ownLabel(model, source, view).color } : label;
}

/** The room whose readings colour this one. */
export const colourSource = ({ floor }: PlanModel, { coloursFrom }: MapRoom) => (coloursFrom ? floor.rooms.find((r) => r.id === coloursFrom) : undefined);

function ownLabel(model: PlanModel, room: MapRoom, view: PlanView) {
  const { temp: t, humidity: hu } = model.readings(room);
  if (view === 'temperature') {
    if (t == null) return room.temperature || room.climate ? unknown() : unmonitored;
    return { text: `${oneDecimal(t)}${model.home.units.temperature}`, color: colourOf(model, t) };
  }
  if (view === 'humidity') {
    if (hu == null) return room.humidity ? unknown() : unmonitored;
    return { text: `${Math.round(hu)}%`, color: humidityColor(hu) };
  }
  if (!room.temperature && !room.climate) {
    const [appliance] = model.appliances(room);
    return appliance ? { text: model.applianceText(appliance), color: '' } : unmonitored;
  }
  return {
    text: `${oneDecimal(t)}°${hu != null ? ` · ${Math.round(hu)}%` : ''}`,
    color: t != null ? colourOf(model, t) : '',
  };
}
