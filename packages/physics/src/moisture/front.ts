// SPDX-License-Identifier: GPL-3.0-or-later
// Is a moisture front resolved? A step of the surface value sends in a front sqrt(D t) deep. The error of the uptake (or
// loss) depends on x = sqrt(D t) / h, with h the height of the cells at the surface, and on the number of time steps
// since the step. The numbers below are measured with this solver on a plate against the exact solution
// (DevLog-073, section 6); test/moisture.test.ts repeats the measurement at some points.

import type { Mesh, RunContext } from '@amp/spec/types';
import { NPC, facetNodes, nNodes, nodeXYZ } from '../common/mesh.ts';
import { compileField, dependsOnTime, evalField, spaceOf, type FieldValue } from '../common/field.ts';
import { q as qty, type BcLike } from '../common/ctx.ts';
import { growingSteps } from '../heat/steps.ts';

/** A saturation or surface-transfer condition with its facets and the moisture cells at each of them. */
export interface Exposed { bc: BcLike; facets: number[]; cells: Map<number, number[]> }

/** [x, error of the uptake in %], larger of tri6 and tet10, 20 steps of bdf2: saturation; surface transfer, largest over h_transfer h / D from 1 to 100. */
const SATURATION: ReadonlyArray<[number, number]> = [[0.05, 112], [0.08, 50], [0.1, 31], [0.15, 11], [0.2, 3.7], [0.25, 1], [0.3, 0.5]];
const TRANSFER: ReadonlyArray<[number, number]> = [[0.05, 112], [0.1, 35], [0.2, 6.5], [0.3, 1.5], [0.4, 0.5]];
/** For surface transfer the error in % also stays below this number times h_transfer h / D. */
const PER_BIOT = 3.2;
/** Said from this error on (%), and for steps of w above this part of the range of w. */
const SAY = 1, STEP = 0.05;
/** w may leave its range by this part of it: resolved fronts on graded meshes do by up to 0.006, with 0.01 to 0.07 % error of the uptake. */
const OUTSIDE = 0.01;
/** Condition values evaluated at most (nodes times time steps). */
const MAX_EVALS = 2e5;

/** Straight lines between the measured points in log-log; the first value below the table, 0 above it. */
export function frontError(x: number, biot?: number): number {
  const T = biot === undefined ? SATURATION : TRANSFER, i = T.findIndex(([v]) => v >= x);
  let e = 0;
  if (i === 0) e = T[0]![1];
  else if (i > 0) { const [x0, e0] = T[i - 1]!, [x1, e1] = T[i]!; e = e0 * (e1 / e0) ** (Math.log(x / x0) / Math.log(x1 / x0)); }
  return biot === undefined ? e : Math.min(e, PER_BIOT * biot);
}
/** Uptake missing after n equal time steps (%), on a mesh that resolves the front. */
export function stepError(n: number, method: string): number {
  if (method === 'bdf2') return [11.3, 3, 1][n - 1] ?? 0;
  if (method === 'crank-nicolson') return n === 1 ? 37 : 26 / n;
  return n === 1 ? 11.3 : 12.7 / n;
}
/** The same (positive: missing, negative: too much) with steps that grow by the factor g from the step of w on: fitted to runs with g = 1.2, 1.5, 2. */
export function growthError(g: number, method: string): number {
  return method === 'bdf1' ? 3.9 * (g - 1) ** 0.7 : method === 'bdf2' ? -1.8 * (g - 1) ** 1.4 : 0;
}

/** Height of a cell over its facet: the largest distance of a node of the cell from the plane of the facet. */
export function cellHeight(m: Mesh, facet: number, cell: number): number {
  const kf = NPC[m.facets.type], k = NPC[m.cells.type], P = (n: number) => nodeXYZ(m, n), at = (a: number) => P(m.facets.conn[kf * facet + a]!);
  const [p, b] = [at(0), at(1)], u = b.map((v, i) => v - p[i]!);
  let n: number[];
  if (m.dim === 2) n = [-u[1]!, u[0]!, 0];
  else { const c = at(2), v = c.map((x, i) => x - p[i]!); n = [u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!]; }
  const l = Math.hypot(...n);
  let h = 0;
  for (let a = 0; a < k; a++) { const c = P(m.cells.conn[k * cell + a]!); h = Math.max(h, Math.abs(n.reduce((s, v, i) => s + v * ((c[i] ?? 0) - (p[i] ?? 0)), 0)) / l); }
  return h;
}

const r3 = (v: number): number => Number(v.toPrecision(3)), pct = (e: number): string => `${Number(e.toPrecision(2))} %`;

/**
 * Notes on fronts that the mesh does not resolve at the first stored time after a step, on too few time steps at the first
 * output time the study lists after it (without a list: at the last time, since the first stored time is then always one
 * step away), and on w outside the range of its start and boundary values.
 * Not seen: jumps inside w0, a step that reaches a slow layer through a fast one, a ramp in steps below STEP.
 */
export function frontNotes(ctx: RunContext, o: { exposed: Exposed[]; D: Float64Array; inside: Uint8Array; w0: unknown; times: ArrayLike<number> | null; w: readonly Float64Array[] }): string[] {
  const { spec, mesh: m, physicsId } = ctx, sp = spaceOf(m), notes: string[] = [], who = `moisture '${physicsId}'`;
  const st = (ctx.study.settings ?? {}) as { start?: unknown; stop?: unknown; dt?: unknown; step?: unknown; method?: string; output?: unknown[]; growth?: number; dtMax?: unknown };
  const t0 = o.times ? qty(spec, st.start, 'study.start') : 0, dt = o.times ? qty(spec, st.dt ?? st.step, 'study.dt') : 0;
  // times of all steps, as the heat kernel takes them
  const stop = o.times ? qty(spec, st.stop, 'study.stop') : 0, listed = (st.output ?? []).map((v, i) => qty(spec, v, `study.output[${i}]`));
  const grid = !o.times ? [0, 0] : st.growth !== undefined ? growingSteps(t0, stop, dt, st.growth, st.dtMax !== undefined ? qty(spec, st.dtMax, 'study.dtMax') : Infinity, listed)
    : Array.from({ length: Math.round((stop - t0) / dt) + 1 }, (_, i) => t0 + i * dt);
  const steps = grid.length - 1, judged = listed.length ? listed : [stop];
  let lo = Infinity, hi = -Infinity, complete = true;   // complete: every value that bounds w was looked at
  const seen = (v: number): number => { lo = Math.min(lo, v); hi = Math.max(hi, v); return v; };
  const start: FieldValue | null = o.times ? compileField(spec, o.w0, sp, 'settings.w0', 'space') : null;
  if (start !== null) for (let v = 0; v < nNodes(m); v++) if (o.inside[v]) seen(evalField(start, nodeXYZ(m, v)));

  // steps of the surface value: { condition, facet, the time step in which it happens, from, to }
  const jumps: Array<{ x: Exposed; f: number; j: number; from: number; to: number }> = [];
  for (const x of o.exposed) {
    const val = compileField(spec, x.bc.type === 'saturation' ? x.bc.settings!.w : x.bc.settings!.w_ext, sp, `${x.bc.id}.w`);
    const moving = !!o.times && dependsOnTime(val), J = moving ? steps : 1;
    let facets = x.facets.filter((f) => x.cells.get(f)!.length);
    const kf = NPC[m.facets.type], every = Math.ceil((facets.length * kf * J) / MAX_EVALS);
    if (every > 1) { facets = facets.filter((_, i) => i % every === 0); if (typeof val === 'function') complete = false; }
    for (const f of facets) {
      const pts = Array.from(facetNodes(m, [f]), (n) => nodeXYZ(m, n));
      let prev = start === null ? null : pts.map((p) => evalField(start, p));
      for (let j = 1; j <= J; j++) {
        const now = pts.map((p) => seen(evalField(val, p, grid[j]!)));
        if (prev) { let a = 0; for (let i = 1; i < now.length; i++) if (Math.abs(now[i]! - prev[i]!) > Math.abs(now[a]! - prev[a]!)) a = i; if (now[a] !== prev[a]) jumps.push({ x, f, j, from: prev[a]!, to: now[a]! }); }
        prev = now;
      }
    }
  }

  if (o.times) {
    const heights = new Map<number, { h: number; D: number }>(), limit = STEP * (hi - lo);
    let mesh: { e: number; text: string } | null = null, time: { e: number; text: string } | null = null;
    for (const { x, f, j, from, to } of jumps) if (Math.abs(to - from) > limit) {
      const t1 = grid[j - 1]!, after = (ts: ArrayLike<number>): number => Array.from(ts).reduce((b, t) => (t > (t1 + grid[j]!) / 2 && t < b ? t : b), Infinity), first = after(o.times), read = after(judged);
      if (first === Infinity) continue;
      let c = heights.get(f);
      if (!c) { for (const e of x.cells.get(f)!) { const h = cellHeight(m, f, e); if (!c || h / Math.sqrt(o.D[e]!) > c.h / Math.sqrt(c.D)) c = { h, D: o.D[e]! }; } heights.set(f, c!); }
      const { h, D } = c!, depth = Math.sqrt(D * (first - t1)), biot = x.bc.type === 'saturation' ? undefined : (qty(spec, x.bc.settings!.h, `${x.bc.id}.h`) * h) / D;
      const at = (t: number, what: string): string => `at t = ${r3(t)} s, the ${what} after w steps from ${r3(from)} to ${r3(to)} at '${m.entities.boundaries[m.facets.boundary[f]!]!.id}' (condition '${x.bc.id}')`;
      const e = frontError(depth / h, biot);
      if (e >= SAY && (!mesh || e > mesh.e)) {
        let need = 0.05; while (frontError(need, biot) >= SAY) need += 0.01;
        const known = m.cells.type === 'tri6' || m.cells.type === 'tet10';
        mesh = { e, text: `${who}: ${at(first, 'first stored time')}, the front is ${r3(depth * 1e6)} um deep (sqrt(D t)) in cells ${r3(h * 1e6)} um high. ${known ? `The uptake or loss since the step is then typically ${depth / h < 0.05 ? 'more than' : 'about'} ${pct(e)} too large (measured on a plate at this ratio${biot === undefined ? '' : ' and transfer coefficient'}; it depends on the mesh)` : 'The uptake or loss since the step is then too large, by an amount not measured for these elements'}, and w can leave its range. Only times before ${r3(t1 + (need * h) ** 2 / D)} s are affected: later the error is below about 1 % on this mesh. For earlier times refine the mesh at this surface` };
      }
      if (read === Infinity) continue;
      // equal steps of the largest size up to that time; steps that grow from the step of w on are closer
      const method = st.method ?? 'bdf2', span = read - t1;
      let n = 0, widest = 0;
      for (let i = j; i <= steps && grid[i]! <= read + 0.5 * (grid[i]! - grid[i - 1]!); i++) { n++; widest = Math.max(widest, grid[i]! - grid[i - 1]!); }
      const equal = stepError(Math.max(1, Math.round(span / widest)), method), growing = st.growth !== undefined && grid[j]! - t1 < 0.1 * span ? growthError(st.growth, method) : Infinity;
      const grows = Math.abs(growing) < equal, s = grows ? growing : equal;
      if (Math.abs(s) >= SAY && (!time || Math.abs(s) > time.e)) {
        let need = 1; while (stepError(need, method) >= SAY) need++;
        time = { e: Math.abs(s), text: `${who}: ${at(read, listed.length ? 'first output time' : 'last time')}, ${grows ? `the time steps have grown by up to ${st.growth} each` : `only ${n} time step${n > 1 ? 's have' : ' has'} passed`}. The uptake or loss since the step is then typically about ${pct(Math.abs(s))} too ${s > 0 ? 'small' : 'large'} on a mesh that resolves the front (measured on a plate, ${method}). ${grows ? 'Take a smaller growth' : `It is below 1 % after ${need} equal steps: take a smaller dt, or read later times`}` };
      }
    }
    for (const n of [mesh, time]) if (n) notes.push(n.text);
  }

  // diffusion without sources keeps w between its start and boundary values
  if (complete && hi >= lo) {
    const tol = Math.max(OUTSIDE * (hi - lo), 1e-9 * Math.max(1, Math.abs(hi)));
    let worst = tol, text = '';
    o.w.forEach((w, i) => { for (let v = 0; v < w.length; v++) if (o.inside[v]) { const d = Math.max(lo - w[v]!, w[v]! - hi); if (d > worst) { worst = d; text = `${who}: w reaches ${r3(w[v]!)}${o.times ? ` at t = ${r3(o.times[i]!)} s` : ''}, outside the range ${r3(lo)} to ${r3(hi)} of its start and boundary values. The mesh is too coarse for the front or for a corner with a steep change: refine it there, or read later times`; } } });
    if (text) notes.push(text);
  }
  return notes;
}
