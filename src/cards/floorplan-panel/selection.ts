// The open sheet belongs to one floor. Lights and Climate also remember the last room picked.
import { floorForRoom } from '../../home/home.ts';
import type { Floor, MapRoom } from '../../home/home.ts';

export class MapSelection {
  private floors: readonly Floor[] = [];
  private current: Floor | undefined;
  private sheet: MapRoom | undefined;
  private last: string | undefined;

  get floor() { return this.current; }
  get room() { return this.sheet; }
  get picked() { return this.last; }

  reset(floors: readonly Floor[], initial?: string) {
    this.floors = floors;
    this.last = undefined;
    this.selectFloor(initial);
  }

  selectFloor(id?: string) {
    this.current = this.floors.find(floor => floor.id === id) ?? this.floors[0];
    this.closeSheet();
  }

  floorWith(room: string | undefined) {
    return floorForRoom(this.floors, room);
  }

  isHere(room: string | undefined) {
    return (this.floorWith(room) ?? this.current) === this.current;
  }

  pick(id: string) { this.last = id; }

  showRoom(id: string | undefined) {
    this.sheet = this.current?.rooms.find(room => room.id === id);
    this.last = id;
  }

  closeSheet() { this.sheet = undefined; }
}
