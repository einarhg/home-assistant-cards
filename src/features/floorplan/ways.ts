// The shortest ways over a floor from some places to all others, around walls and through doorways (Dijkstra on the light grid).

import { neighbours } from './light-grid.ts';
import type { LightGrid } from './light-grid.ts';

type HeapEntry = [length: number, cell: number];

// Indexed reads below use bounded heap positions.
// A small binary heap of [length, cell], shortest first.
function push(h: HeapEntry[], x: HeapEntry) {
  h.push(x);
  let i = h.length - 1;
  while (i) {
    const p = (i - 1) >> 1;
    if (h[p]![0] <= h[i]![0]) break;
    [h[p], h[i]] = [h[i]!, h[p]!];
    i = p;
  }
}
function pop(h: HeapEntry[]) {
  const top = h[0];
  if (!top) throw new Error('Empty light heap');
  const last = h.pop();
  if (h.length && last) {
    h[0] = last;
    let i = 0;
    for (;;) {
      const l = 2 * i + 1;
      const r = l + 1;
      let m = i;
      if (l < h.length && h[l]![0] < h[m]![0]) m = l;
      if (r < h.length && h[r]![0] < h[m]![0]) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i]!, h[m]!];
      i = m;
    }
  }
  return top;
}

/**
 * To each cell nearer than `reach`: how far it is, and how much light gets through on the way.
 * `from`: the cells to start in, and how far each of them is already.
 */
export function shortestWays(g: LightGrid, from: ReadonlyMap<number, number>, reach: number) {
  const way = new Map<number, [length: number, transmission: number]>();
  const heap: HeapEntry[] = [];
  for (const [cell, length] of from) {
    way.set(cell, [length, 1]);
    push(heap, [length, cell]);
  }
  const done = new Set<number>();
  while (heap.length) {
    const [, k] = pop(heap);
    if (done.has(k)) continue;
    done.add(k);
    const path = way.get(k);
    if (!path) continue;
    const [len, light] = path;
    neighbours(g, k, (k2, pass, diagonal) => {
      if (!pass || g.room[k2]! < 0 || done.has(k2)) return;
      const l2 = len + (diagonal ? g.cell * Math.SQRT2 : g.cell);
      if (l2 >= reach) return;
      const old = way.get(k2);
      if (!old || l2 < old[0]) {
        way.set(k2, [l2, light * pass]);
        push(heap, [l2, k2]);
      }
    });
  }
  return way;
}
