// SPDX-License-Identifier: GPL-3.0-or-later
// Onset of sideways leakage: wavelength where the index of the TE ridge mode equals that of the TM slab mode beside the
// ridge, and the leakage loss next to it. The TE mode is followed from 1750 nm down by field overlap on one mesh.
// The slab index comes from the exact layer equations with the library index at each wavelength (stack.ts).
import type { Mesh, Solution } from '@amp/spec/types';
import { prepareRun } from '../../../../../packages/physics/src/index.ts';
import { problemFromContext, solveModes } from '../../../../../packages/physics/src/modes/index.ts';
import { stackIndex } from '../shared-optics/stack.ts';

type Json = Record<string, any>;
interface Point { neff: number; loss: number; te: number; slab: number; est: number; mode: Json; same: number }
let model: Json, kept: Promise<Result> | null = null;
export function edit(m: Json): void { model = m; kept = null; }

const val = (n: string): number => { const q = model.params[n]; if (typeof q.value !== 'number') throw new Error(`parameter ${n} is not a number`); return q.value * (q.unit === 'nm' ? 1e-3 : 1); };   // um
const sq = (n: number): [number, number] => [n * n, 0];

async function modes(mesh: Mesh, study: 'te' | 'tm', nm: number, from: { neff: number; est: number } | null): Promise<{ list: Json[]; slab: number; est: number }> {
  const spec = structuredClone(model); spec.params.lambda0 = { value: nm / 1000, unit: 'um' };
  const first = await prepareRun({ spec, studyId: `${study}_modes`, physicsId: study, hFactor: 4 }), m = first.materials;
  const no = m.LN!['n.perp']!, ne = m.LN!['n.par']!, ox = m.SiO2!.n!, sin = m.SiN!.n!, l = nm / 1000;
  const layers = (n: number, nitride: number, pol: 'TE' | 'TM'): number => stackIndex({ eps: [sq(ox), sq(n), sq(sin), sq(ox)], d: [val('t_ln'), nitride], lambda: l, pol }, n, ox + 1e-6)[0];
  const slab = layers(no, val('t_rest'), 'TM'), full = val('t_rest') + val('t_etch');
  // the search starts at the effective-index estimate, corrected by its error at the wavelength solved before
  const [wing, column] = study === 'te' ? [layers(ne, val('t_rest'), 'TE'), layers(ne, full, 'TE')] : [slab, layers(no, full, 'TM')];
  const est = stackIndex({ eps: [sq(wing), sq(column), sq(wing)], d: [val('w_ridge')], lambda: l, pol: study === 'te' ? 'TM' : 'TE' }, column, wing + 1e-7)[0];
  spec.params.n_shift.value = est + (from ? from.neff - from.est : 0);
  const ctx = await prepareRun({ spec, studyId: `${study}_modes`, physicsId: study, hFactor: 4 });   // its coarse mesh is replaced
  const o = await solveModes(problemFromContext({ ...ctx, mesh } as never), {});
  return { list: (o.result.modes as Json[]).map((q) => ({ ...q, x: null, xIm: null })), slab, est };
}
/** Overlap of the transverse fields of two modes on the same mesh, |int a.b*|^2 / (int|a|^2 int|b|^2). */
function same(a: Json, b: Json, area: Float64Array): number {
  let re = 0, im = 0, na = 0, nb = 0;
  for (let t = 0; t < area.length; t++) for (const k of ['ex', 'ey']) {
    const p = a.fields[k][t], q = a.fields[`${k}Im`]?.[t] ?? 0, r = b.fields[k][t], s = b.fields[`${k}Im`]?.[t] ?? 0, w = area[t]!;
    re += w * (p * r + q * s); im += w * (q * r - p * s); na += w * (p * p + q * q); nb += w * (r * r + s * s);
  }
  return (re * re + im * im) / (na * nb);
}
interface Result { onset: number; crossings: number; leaky: number[]; guided: number; te: number; same: number; at: (nm: number) => Promise<Point> }
async function solveAll(mesh: Mesh): Promise<Result> {
  const k = mesh.cells.type === 'tri6' ? 6 : 3, area = new Float64Array(mesh.cells.conn.length / k);
  for (let c = 0; c < area.length; c++) { const [a, b, d] = [0, 1, 2].map((i) => mesh.cells.conn[k * c + i]!) as [number, number, number], X = mesh.nodes; area[c] = 0.5e12 * Math.abs((X[2 * b]! - X[2 * a]!) * (X[2 * d + 1]! - X[2 * a + 1]!) - (X[2 * d]! - X[2 * a]!) * (X[2 * b + 1]! - X[2 * a + 1]!)); }
  const point = async (nm: number, prev: Point | null): Promise<Point> => {
    const from = prev?.mode ?? null, { list, slab, est } = await modes(mesh, 'te', nm, prev), inside = list.filter((q) => (q.pmlFraction ?? 0) < 0.5), te = inside.filter((q) => q.teFraction > 0.5);
    // next to the onset the followed mode can be a mixture with a TE share below one half: overlap alone decides then
    const ok = te.length || !from ? te : inside;
    if (!ok.length) throw new Error(`${nm} nm: no mode outside the absorbing layer (indices ${list.map((q) => q.neff.toFixed(4)).join(', ')})`);
    const best = from ? ok.reduce((a, b) => (same(b, from, area) > same(a, from, area) ? b : a)) : ok.reduce((a, b) => (b.neff > a.neff ? b : a));
    return { neff: best.neff, loss: best.lossDbPerCm ?? 0, te: best.teFraction, slab, est, mode: best, same: from ? same(best, from, area) : 1 };
  };
  const all = new Map<number, Point>(); let last: Point | null = null, low = 1;
  for (let nm = 1750; nm >= 1300; nm -= 25) { const p = await point(nm, last); all.set(nm, p); last = p; low = Math.min(low, p.same); }
  const d = [...all].map(([nm, p]) => [nm, p.neff - p.slab] as const), hits: number[] = [];
  for (let i = 1; i < d.length; i++) if (d[i]![1] * d[i - 1]![1] <= 0) hits.push(d[i]![0] + (d[i - 1]![0] - d[i]![0]) * d[i]![1] / (d[i]![1] - d[i - 1]![1]));
  if (!hits.length) throw new Error(`no onset between 1300 and 1750 nm; TE minus slab index: ${d.map(([nm, x]) => `${nm}: ${x.toFixed(4)}`).join(', ')}`);
  const onset = hits[0]!;                               // from the long-wavelength side
  const near = (nm: number): Point => [...all].reduce((a, b) => (Math.abs(b[0] - nm) < Math.abs(a[0] - nm) ? b : a))[1], at = (nm: number): Promise<Point> => point(nm, near(nm));
  const leaky: number[] = []; let te = 1;
  for (let i = 0; i <= 5; i++) { const p = await at(onset - 5 * i); leaky.push(p.loss); te = Math.min(te, p.te); low = Math.min(low, p.same); }
  return { onset, crossings: hits.length, leaky, guided: (await at(onset + 100)).loss, te, same: low, at };
}
export async function extract(_: Solution, c: { id: string; mesh: Mesh }): Promise<number> {
  kept ??= solveAll(c.mesh);
  const r = await kept;
  if (c.id === 'onset') return r.onset;
  if (c.id === 'crossings') return r.crossings;
  const mean = r.leaky.slice(1).reduce((s, x, i) => s + (x + r.leaky[i]!) / 2, 0) / 5;    // trapezoids over the 25 nm below the onset
  if (c.id === 'extra_loss') return mean - r.guided;
  if (c.id === 'guided_loss') return r.guided;
  if (c.id === 'te_share') return r.te;
  if (c.id === 'follow') return r.same;
  const t = /^loss_(minus|plus)_(\d+)$/.exec(c.id);
  if (t) return (await r.at(r.onset + (t[1] === 'plus' ? 1 : -1) * Number(t[2]))).loss;
  const u = /^tm_loss_(minus|plus)_(\d+)$/.exec(c.id);
  if (u) { const { list } = await modes(c.mesh, 'tm', r.onset + (u[1] === 'plus' ? 1 : -1) * Number(u[2]), null), ok = list.filter((q) => q.teFraction < 0.5 && (q.pmlFraction ?? 0) < 0.5); return ok.reduce((a, b) => (b.neff > a.neff ? b : a)).lossDbPerCm ?? 0; }
  throw new Error(`unknown target ${c.id}`);
}
