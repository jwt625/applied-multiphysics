// SPDX-License-Identifier: GPL-3.0-or-later
// Loss of an S-bend with offset junctions: overlap of the straight mode with the bent mode, and of the two bent modes of
// opposite curvature, each at a lateral shift. Straight and bent mode are solved on the same mesh.
// Target ids: loss_<TE|TM>_<radius mm>_<offset nm>, radiation_.., junctions_.., centre_.., best_..; core_.. = share of the mode in the core.
import type { Mesh, Solution } from '@amp/spec/types';
import { prepareRun } from '../../../../../packages/physics/src/index.ts';
import { problemFromContext, solveModes } from '../../../../../packages/physics/src/modes/index.ts';
import { VECTOR_KERNELS as K } from '../../../../../packages/physics/src/modes/vector-mode.mjs';

type Json = Record<string, any>;
type Field = (x: number, y: number) => [number, number, number, number];   // Ex and Ey, real and imaginary; um
interface Mode { field: Field; alpha: number; core: number; neff: number }
let model: Json, kept: Promise<{ straight: Mode; bent: Mode }> | null = null;
export function edit(m: Json): void { model = m; kept = null; }

/** Field of a mode at any point, from the solver's own basis functions; zero outside the mesh. */
function sampler(m: any, mode: any): Field {
  const { x, y, tri, nTris } = m.mesh, { x0, x1, y0, y1 } = m.bbox, nx = 200, ny = 60, bins: number[][] = Array.from({ length: nx * ny }, () => []);
  const ix = (v: number): number => Math.min(nx - 1, Math.max(0, Math.floor((v - x0) / (x1 - x0) * nx))), iy = (v: number): number => Math.min(ny - 1, Math.max(0, Math.floor((v - y0) / (y1 - y0) * ny)));
  for (let t = 0; t < nTris; t++) {
    const v = [0, 1, 2].map((k) => tri[3 * t + k]), X = v.map((i) => x[i]), Y = v.map((i) => y[i]);
    for (let i = ix(Math.min(...X)); i <= ix(Math.max(...X)); i++) for (let j = iy(Math.min(...Y)); j <= iy(Math.max(...Y)); j++) bins[j * nx + i]!.push(t);
  }
  const cr = new Float64Array(m.dof.nloc), ci = new Float64Array(m.dof.nloc), B = K.newBasisBuffers(m.order), P = K.newPoint();
  return (px, py) => {
    if (px < x0 || px > x1 || py < y0 || py > y1) return [0, 0, 0, 0];
    for (const t of bins[iy(py) * nx + ix(px)]!) {
      const [a, b, c] = [tri[3 * t], tri[3 * t + 1], tri[3 * t + 2]], D = (x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a]);
      const l1 = ((px - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (py - y[a])) / D, l2 = ((x[b] - x[a]) * (py - y[a]) - (px - x[a]) * (y[b] - y[a])) / D, l0 = 1 - l1 - l2;
      if (l0 < -1e-9 || l1 < -1e-9 || l2 < -1e-9) continue;
      K.gatherLocal(m, mode.x, mode.xIm ?? null, t, cr, ci); K.evalBasis(m.order, m.geo, m.edges, t, [l0, l1, l2], B); K.pointFields(m, B, cr, ci, P);
      return [P.et[0], P.et[1], P.et[2], P.et[3]];
    }
    return [0, 0, 0, 0];
  };
}
async function solve(mesh: Mesh, study: string, straight: boolean): Promise<Mode> {
  const spec = structuredClone(model), ph = spec.studies.find((s: Json) => s.id === study).physics[0];
  if (straight) delete spec.physics.find((p: Json) => p.id === ph).settings.bend;
  const ctx = await prepareRun({ spec, studyId: study, physicsId: ph, hFactor: 4 });   // its coarse mesh is replaced
  const o = await solveModes(problemFromContext({ ...ctx, mesh } as never), {});
  // fundamental mode: largest share of the electric energy in the core
  const core = (q: any): number => q.confinement['dom:core']?.electricEnergy ?? 0, all = [...o.result.modes].sort((a: any, b: any) => core(b) - core(a)), best = all[0];
  return { field: sampler(o.model, best), alpha: best.lossDbPerCm ?? 0, core: core(best), neff: best.neff };
}
const STEP = 0.2, FINE = 0.1;   // um: along the height, along the width
interface Region { u: number; y: number }
/** |int a . conj(b)|^2 / (int |a|^2 int |b|^2) over |u| < region.u, 0 < y < region.y */
function overlap(a: Field, b: Field, g: Region): number {
  let re = 0, im = 0, na = 0, nb = 0;
  const nu = Math.round(2 * g.u / FINE), nv = Math.round(g.y / STEP);
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const u = -g.u + (i + 0.5) * 2 * g.u / nu, v = (j + 0.5) * g.y / nv, p = a(u, v), q = b(u, v);
    for (const k of [0, 2]) { const pr = p[k]!, pi = p[k + 1]!, qr = q[k]!, qi = q[k + 1]!; re += pr * qr + pi * qi; im += pi * qr - pr * qi; na += pr * pr + pi * pi; nb += qr * qr + qi * qi; }
  }
  return (re * re + im * im) / (na * nb);
}
const shift = (f: Field, d: number): Field => (u, y) => f(u - d, y);
/** the arc with the opposite curvature: seen in a mirror */
const mirror = (f: Field): Field => (u, y) => { const e = f(-u, y); return [-e[0], -e[1], e[2], e[3]]; };
const dB = (eta: number): number => -10 * Math.log10(eta);
/** Straight guide to arc and back, and arc to arc. Bent field in its own frame, outer side positive; the axis of an arc is moved by `off` toward its centre. */
export const junctions = (s: Field, b: Field, off: number, g: Region): number => 2 * dB(overlap(s, shift(b, -off), g)) + dB(overlap(shift(b, -off), shift(mirror(b), off), g));

export async function extract(_: Solution, c: { id: string; mesh: Mesh }): Promise<number> {
  const p = (n: string, f: number): number => { const q = model.params[n]; if (typeof q.value !== 'number') throw new Error(`parameter ${n} is not a number`); return q.value * f; };
  if (c.id.startsWith('wall_')) {                       // known answer: metal-walled guide against itself, shifted by 1 um
    const f = (await solve(c.mesh, 'm', true)).field;
    return dB(overlap(f, shift(f, 1), { u: 8, y: 4 }));
  }
  const [kind, pol, R, off] = c.id.split('_') as [string, string, string, string];
  kept ??= (async () => { const st = `${pol.toLowerCase()}_bend`; return { straight: await solve(c.mesh, st, true), bent: await solve(c.mesh, st, false) }; })();
  const { straight: s, bent: b } = await kept, g: Region = { u: 20, y: p('h_core', 0.5) + Math.min(p('Hc', 1), 20) };
  if (kind === 'gauss') {                               // two equal straight modes, 1 um apart, against Gaussian beams of the same size
    let m = 0, w = 0;
    for (let u = -20; u <= 20; u += STEP) for (let y = STEP / 2; y < g.y; y += STEP) { const e = s.field(u, y), i = e.reduce((q, x) => q + x * x, 0); m += i; w += i * u * u; }
    return dB(overlap(s.field, shift(s.field, 1), g)) / (10 * Math.log10(Math.E) / (4 * w / m));   // w^2 = 4 <u^2>
  }
  if (Math.abs(p('R', 1) - Number(R)) > 1e-9) throw new Error(`${c.id}: the radius of the model is ${p('R', 1)} mm`);
  const Rum = p('R', 1000), arc = 2 * Rum * Math.acos(1 - p('H_s', 1) / (2 * Rum)), radiation = b.alpha * arc * 1e-4;
  if (kind === 'radiation') return radiation;
  if (kind === 'core') return b.core;
  if (kind === 'centre') { let m = 0, w = 0; for (let u = -20; u <= 20; u += STEP) for (let y = STEP / 2; y < g.y; y += STEP) { const e = b.field(u, y), i = e.reduce((q, x) => q + x * x, 0); m += i; w += i * u; } return w / m; }
  if (kind === 'best') { let lo = 0, hi = 4; for (let i = 0; i < 20; i++) { const a = lo + (hi - lo) / 3, d = hi - (hi - lo) / 3; if (junctions(s.field, b.field, a, g) < junctions(s.field, b.field, d, g)) hi = d; else lo = a; } return (lo + hi) / 2; }
  const j = junctions(s.field, b.field, Number(off) / 1000, g);
  return kind === 'junctions' ? j : radiation + j;
}
/** Gaussian mode (size from the Marcuse formula for a round core of equal area) moved outward by k^2 n^2 w^4/(4 R); no radiation. */
export function simple(id: string, p: Record<string, number>): number | null {
  const [kind, , , off] = id.split('_');
  if (kind !== 'loss') return null;
  const k = 2 * Math.PI / p.lambda0!, a = Math.sqrt(p.w_core! * p.h_core! / Math.PI), V = k * a * p.n_clad! * Math.sqrt((1 + p.delta!) ** 2 - 1), w = a * (0.65 + 1.619 / V ** 1.5 + 2.879 / V ** 6);
  const d = (k * p.n_clad! * w * w) ** 2 / (4 * p.R!) - Number(off) * 1e-9;
  return 10 * Math.log10(Math.E) * 6 * d * d / (w * w);
}
