import { GREEN } from '../../shared/colors.ts';
import { tempColor } from '../../shared/dial.ts';
import { clamp, oneDecimal } from '../../shared/num.ts';
import type { MapRoom } from './config.ts';
import type { PlanModel } from './model.ts';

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
  if (!room.climateColorFrom || (layer !== 'temperature' && layer !== 'humidity')) return label;
  const source = model.config.rooms.find(r => r.id === room.climateColorFrom);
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
  const { t, hu } = model.roomTemp(room);
  if (layer === 'temperature') {
    if (t == null) return room.temp || room.climate ? unknown : unmonitored;
    return { text: `${oneDecimal(t)}°C`, color: tempColor(t) };
  }
  if (layer === 'humidity') {
    if (hu == null) return room.humidity ? unknown : unmonitored;
    // A fixed mint-to-violet scale keeps indoor colours stable as outdoor humidity changes.
    const hue = 155 + 2 * (clamp(hu, 20, 80) - 20);
    return { text: `${Math.round(hu)}%`, color: `hsl(${hue}, 90%, 72%)` };
  }
  if (room.laundry) return { text: model.washerText(), color: '' };
  if (!room.temp && !room.climate) return unmonitored;
  return {
    text: `${oneDecimal(t)}°${hu != null ? ` · ${Math.round(hu)}%` : ''}`,
    color: t != null ? tempColor(t) : '',
  };
}
