// SPDX-License-Identifier: GPL-3.0-or-later
// Leaning walls in a layer stack: the levels between layers are shifted after the stack is meshed. A level map gives
// pairs [drawn, moved] for x and for y and a rise along z, linear between the pairs; within a layer the shift runs
// linearly from its lower to its upper level. A straight wall drawn along x or y so becomes a flat tilted plate, and
// names, cells and neighbours stay as they are.

import type { LevelMap, Stack } from '@amp/geom';
import { splitPrism } from './layered.mjs';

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

const volume = (p: number[][]): number => {
  const [u, v, w] = [1, 2, 3].map((i) => p[i]!.map((x, d) => x - p[0]![d]!)) as [number[], number[], number[]];
  return u[0]! * (v[1]! * w[2]! - v[2]! * w[1]!) - u[1]! * (v[0]! * w[2]! - v[2]! * w[0]!) + u[2]! * (v[0]! * w[1]! - v[1]! * w[0]!);
};
const mm = (v: number) => `${Number((v * 1e3).toPrecision(6))} mm`;

/** Planes above z0 with every step of `up` cut into f equal ones. */
export function cut(z0: number, up: readonly number[], f: number): number[] {
  return f === 1 ? [...up] : up.flatMap((z, i) => { const a = i ? up[i - 1]! : z0; return Array.from({ length: f }, (_, j) => (j === f - 1 ? z : a + ((j + 1) * (z - a)) / f)); });
}
/** Cuts of a cell's height that are tried where the map would turn it inside out. */
const CUTS = [1, 2, 3, 4, 6, 8, 12, 16, 24, 32];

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
  /**
   * Cuts along the height of layer k that leave every cell some volume. A prism is made of three tetrahedra; where its upper triangle
   * is much wider than its lower one in one direction only, the middle one turns inside out, although the walls do not cross.
   * With thinner cells the two triangles are alike. 1 where nothing is needed; a layer that folds over itself is refused with the place.
   */
  cutsNeeded(k: number, up: readonly number[], N: number, X2: ArrayLike<number>, tri: ArrayLike<number>, inLayer: (t: number) => boolean): number {
    if (!this.maps.has(k) && !this.maps.has(k + 1)) return 1;
    const z0 = this.st.layers[k]!.z[0], G = new Int32Array(6);
    let first: number[] | null = null, need = 0;
    for (let t = 0; t < tri.length / 3; t++) {
      if (!inLayer(t)) continue;
      const good = (f: number): boolean => {
        const zs = [z0, ...cut(z0, up, f)];
        let ok = true;
        for (let p = 0; p + 1 < zs.length && ok; p++) {
          for (let i = 0; i < 3; i++) { G[i] = tri[3 * t + i]!; G[i + 3] = G[i]! + N; }
          const drawn = (g: number) => [X2[2 * (g % N)]!, X2[2 * (g % N) + 1]!, zs[p + (g >= N ? 1 : 0)]!] as [number, number, number], moved = (g: number) => this.at(...drawn(g), k);
          const V: number[] = [];
          splitPrism(G, (...c) => { const v = volume(c.map(moved)) * Math.sign(volume(c.map(drawn))); V.push(v); if (!(v > 0)) first ??= c.map(moved).reduce((s, x) => s.map((y, d) => y + x[d]! / 4), [0, 0, 0]); });
          ok = f === 1 ? V.every((v) => v > 0) : Math.min(...V) > 0.02 * Math.max(...V);
        }
        return ok;
      };
      if (good(CUTS[need]!)) continue;
      while (need < CUTS.length && !good(CUTS[need]!)) need++;
      if (need === CUTS.length) this.fail(k, first!);
    }
    return CUTS[need]!;
  }
  /** Names of the mapped levels of layer k. */
  names(k: number): string { return [k, k + 1].map((p) => this.maps.get(p)?.label).filter(Boolean).map((l) => `'${l}'`).join(' and '); }
  /** Where a moved cell has no volume left: the layer, the place and what to change. */
  fail(k: number, x: number[]): never {
    throw new Error(`mesh: stack ${this.st.id}: layer '${this.st.layers[k]!.id}' is turned inside out near (${x.map(mm).join(', ')}) by the level map of ${this.names(k)}, also with ${CUTS.at(-1)} times as many cells along its height; use smaller shifts there or a thicker layer`);
  }
}
