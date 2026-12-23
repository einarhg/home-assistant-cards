import { clamp, oneDecimal } from '../../core/num.ts';
import { celsius } from '../../core/units.ts';
import type { MapRoom } from '../../home/home.ts';
import { GREEN, tempColor } from '../../ui/colors.ts';
import type { PlanModel } from './model.ts';

const colourOf = ({ home }: PlanModel, t: number) => tempColor(celsius(t, home.units));

export const LAYERS = [
  { id: 'lighting', name: 'Lighting', icon: 'lightbulb-outline' },
  { id: 'temperature', name: 'Temperature', icon: 'thermometer' },
  { id: 'humidity', name: 'Humidity', icon: 'water-percent' },
  { id: 'occupancy', name: 'Occupancy', icon: 'account-outline' },
] as const;

export type MapLayer = typeof LAYERS[number]['id'];

// A name alone means no sensor. Keep a missing reading distinct from zero or a clear room.
const unmonitored = { text: '', color: '' };
const unknown = { text: 'Unknown', color: '' };

export function roomLabel(model: PlanModel, room: MapRoom, layer: MapLayer) {
  const label = ownLabel(model, room, layer);
  if (!room.coloursFrom || (layer !== 'temperature' && layer !== 'humidity')) return label;
  const source = model.floor.rooms.find(r => r.id === room.coloursFrom);
  return source ? { ...label, color: ownLabel(model, source, layer).color } : label;
}

function ownLabel(model: PlanModel, room: MapRoom, layer: MapLayer) {
  if (layer === 'occupancy') {
    switch (model.occupancy(room)) {
      case 'occupied': return { text: 'Occupied', color: GREEN };
      case 'clear': return { text: 'Clear', color: '#93abcd' };
      case 'unknown': return unknown;
      case null: return unmonitored;
    }
  }
  const { temp: t, humidity: hu } = model.readings(room);
  if (layer === 'temperature') {
    if (t == null) return room.temperature || room.climate ? unknown : unmonitored;
    return { text: `${oneDecimal(t)}${model.home.units.temperature}`, color: colourOf(model, t) };
  }
  if (layer === 'humidity') {
    if (hu == null) return room.humidity ? unknown : unmonitored;
    // A fixed mint-to-violet scale keeps indoor colours stable as outdoor humidity changes.
    const hue = 155 + 2 * (clamp(hu, 20, 80) - 20);
    return { text: `${Math.round(hu)}%`, color: `hsl(${hue}, 90%, 72%)` };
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
