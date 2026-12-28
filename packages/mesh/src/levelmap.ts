// SPDX-License-Identifier: GPL-3.0-or-later
// Leaning walls in a layer stack: the levels between layers are shifted after the stack is meshed. A level map gives
// pairs [drawn, moved] for x and for y and a rise along z, linear between the pairs; within a layer the shift runs
// linearly from its lower to its upper level. A straight wall drawn along x or y so becomes a flat tilted plate, and
// names, cells and neighbours stay as they are.

import type { LevelMap, Stack } from '@amp/geom';

type Pair = readonly [number, number];

/** Shift at v: linear between the pairs, the shift of the nearest end outside them. */
function shift(pairs: readonly Pair[] | undefined, v: number, rise: boolean): number {
  if (!pairs?.length) return 0;
  const s = (p: Pair) => (rise ? p[1] : p[1] - p[0]);
  if (v <= pairs[0]![0]) return s(pairs[0]!);
  for (let i = 1; i < pairs.length; i++) {
    const a = pairs[i - 1]!, b = pairs[i]!;
    if (v <= b[0]) return s(a) + ((s(b) - s(a)) * (v - a[0])) / (b[0] - a[0]);
  }
  return s(pairs.at(-1)!);
}

const mm = (v: number) => `${Number((v * 1e3).toPrecision(6))} mm`;

/** Position of a point drawn at (x, y, z) in layer k; checks that the pairs' corners lie on lines of the sketches. */
export class Warp {
  readonly at: (x: number, y: number, z: number, k: number) => [number, number, number];
  readonly st: Stack;
  private maps: Map<number, LevelMap>;
  constructor(st: Stack, maps: readonly LevelMap[]) {
    this.st = st;
    this.maps = new Map(maps.map((m) => [m.plane, m]));
    this.at = (x, y, z, k) => {
      const [z0, z1] = st.layers[k]!.z, t = (z - z0) / (z1 - z0), lo = this.maps.get(k), hi = this.maps.get(k + 1);
      const mix = (f: (m: LevelMap | undefined) => number) => (1 - t) * f(lo) + t * f(hi);
      return [x + mix((m) => shift(m?.x, x, false)), y + mix((m) => shift(m?.y, y, false)), z + mix((m) => shift(m?.z, x, true))];
    };
  }
  /** Every corner between two different slopes must be a line of the 2D mesh: a cell across it would be bent. */
  checkKinks(X2: ArrayLike<number>, tri: ArrayLike<number>, inLayer: (t: number, k: number) => boolean): void {
    const span = Math.max(this.st.overlay.bbox[2] - this.st.overlay.bbox[0], this.st.overlay.bbox[3] - this.st.overlay.bbox[1]), tol = 1e-9 * span;
    for (const m of this.maps.values()) for (const [pairs, axis] of [[m.x, 0], [m.y, 1], [m.z, 0]] as const) for (const [i, [c]] of (pairs ?? []).entries()) {
      // the end pairs hold their shift outside; no bend where the shift goes on with the same slope
      const s = (j: number) => { const a = pairs![j], b = pairs![j + 1]; return a && b ? (b[1] - a[1]) / (b[0] - a[0]) - (pairs === m.z ? 0 : 1) : 0; };
      if (Math.abs(s(i) - s(i - 1)) < 1e-9) continue;
      for (let t = 0; t < tri.length / 3; t++) {
        if (!(m.plane > 0 && inLayer(t, m.plane - 1)) && !(m.plane < this.st.layers.length && inLayer(t, m.plane))) continue;
        const v = [0, 1, 2].map((i) => X2[2 * tri[3 * t + i]! + axis]! - c);
        if (Math.max(...v) > tol && Math.min(...v) < -tol) throw new Error(`mesh: stack ${this.st.id}: level '${m.label}' bends at ${'xy'[axis]} = ${mm(c)}, but no line of the sketches runs there (cells near ${mm(X2[2 * tri[3 * t]!]!)}, ${mm(X2[2 * tri[3 * t]! + 1]!)}); draw one, or move the pair to a line`);
      }
    }
  }
  /** Where a moved cell has no volume left: the layer, the place and what to change. */
  fail(k: number, x: number[]): never {
    const near = [k, k + 1].map((p) => this.maps.get(p)?.label).filter(Boolean).map((l) => `'${l}'`).join(' and ');
    throw new Error(`mesh: stack ${this.st.id}: layer '${this.st.layers[k]!.id}' is turned inside out near (${x.map(mm).join(', ')}) by the level map of ${near}; use smaller shifts there or a thicker layer`);
  }
}
