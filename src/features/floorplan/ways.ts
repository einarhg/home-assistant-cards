// The shortest ways over a floor from some places to all others, around walls and through doorways (Dijkstra on the light grid).

import { neighbours } from './light-grid.ts';
import type { LightGrid } from './light-grid.ts';

// Indexed reads below use bounded heap positions.
/** A small binary heap of cells, the one with the shortest way first. In plain numbers: a tablet has to do this for thousands of cells. */
class Heap {
  size = 0;
  private lengths: Float64Array;
  private cells: Int32Array;

  constructor(room: number) {
    this.lengths = new Float64Array(room);
    this.cells = new Int32Array(room);
  }

  push(length: number, cell: number) {
    if (this.size === this.cells.length) {
      const [lengths, cells] = [this.lengths, this.cells];
      (this.lengths = new Float64Array(2 * this.size)).set(lengths);
      (this.cells = new Int32Array(2 * this.size)).set(cells);
    }
    const { lengths, cells } = this;
    let i = this.size++;
    while (i) {
      const p = (i - 1) >> 1;
      if (lengths[p]! <= length) break;
      lengths[i] = lengths[p]!;
      cells[i] = cells[p]!;
      i = p;
    }
    lengths[i] = length;
    cells[i] = cell;
  }

  pop() {
    const { lengths, cells } = this, top = cells[0]!, size = --this.size, length = lengths[size]!, cell = cells[size]!;
    let i = 0;
    for (;;) {
      let m = 2 * i + 1;
      if (m >= size) break;
      if (m + 1 < size && lengths[m + 1]! < lengths[m]!) m++;
      if (lengths[m]! >= length) break;
      lengths[i] = lengths[m]!;
      cells[i] = cells[m]!;
      i = m;
    }
    lengths[i] = length;
    cells[i] = cell;
    return top;
  }
}

/**
 * To each cell nearer than `reach`: how far it is (Infinity to all others), and how much light gets through on the way.
 * `from`: the cells to start in, and how far each of them is already.
 */
export function shortestWays(g: LightGrid, from: ReadonlyMap<number, number>, reach: number) {
  const N = g.w * g.h, length = new Float64Array(N).fill(Infinity), through = new Float64Array(N), done = new Uint8Array(N);
  const heap = new Heap(N), slanted = g.cell * Math.SQRT2;
  for (const [cell, start] of from) {
    length[cell] = start;
    through[cell] = 1;
    heap.push(start, cell);
  }
  while (heap.size) {
    const k = heap.pop();
    if (done[k]) continue;
    done[k] = 1;
    const [so, light] = [length[k]!, through[k]!];
    neighbours(g, k, (k2, pass, diagonal) => {
      if (!pass || g.room[k2]! < 0 || done[k2]) return;
      const l2 = so + (diagonal ? slanted : g.cell);
      if (l2 >= reach || l2 >= length[k2]!) return;
      length[k2] = l2;
      through[k2] = light * pass;
      heap.push(l2, k2);
    });
  }
  return { length, through };
}
