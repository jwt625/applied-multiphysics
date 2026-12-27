// SPDX-License-Identifier: GPL-3.0-or-later
// Power on the two output guides of a multimode coupler: the first mode of the access guide is expanded in all guided modes
// of the coupler, each mode travels the length L with its own index, and the sum is projected on the same access mode at both
// output places. Modes of coupler and access guide from the mode solver, fields read with its own basis functions. Lengths in um.
// Ids: p<L>_...: total output over input; r<L>_...: same side over opposite side, dB; best<L>_l, best<L>_w: largest total
// output for wavelengths 1.44 to 1.56 um and widths 17.5 to 18.5 um; known_...: tests. The rest of an id is only a name.
import type { Mesh, Solution } from '@amp/spec/types';
import { prepareRun } from '../../../../../packages/physics/src/index.ts';
import { problemFromContext, solveModes } from '../../../../../packages/physics/src/modes/index.ts';
import { VECTOR_KERNELS as K } from '../../../../../packages/physics/src/modes/vector-mode.mjs';

type Json = Record<string, any>;
interface Mode { n: number; f: Float64Array }     // field on the grid, unit norm
const DX = 0.02, HALF = 30;                        // grid step and half length
const NX = Math.round(2 * HALF / DX) + 1, xAt = (i: number): number => -HALF + i * DX;
const ACCESS = 3, PLACE = 3.2;                     // access width; places -+ (2/3 - 1/2) of 19.2 um from the centre
let model: Json;
const kept = new Map<string, Promise<Mode[]>>();
export function edit(m: Json): void { model = m; kept.clear(); }

/** Ey of a mode along the middle of the strip, zero outside the window. */
function line(m: any, mode: any): Float64Array {
  const { x, y, tri, nTris } = m.mesh, out = new Float64Array(NX), done = new Uint8Array(NX), Y0 = 0.013;   // off the mesh lines
  const cr = new Float64Array(m.dof.nloc), ci = new Float64Array(m.dof.nloc), B = K.newBasisBuffers(m.order), P = K.newPoint();
  for (let t = 0; t < nTris; t++) {
    const [a, b, c] = [tri[3 * t], tri[3 * t + 1], tri[3 * t + 2]];
    if (Math.min(y[a], y[b], y[c]) > Y0 || Math.max(y[a], y[b], y[c]) < Y0) continue;
    const D = (x[b] - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (y[b] - y[a]);
    const i0 = Math.max(0, Math.ceil((Math.min(x[a], x[b], x[c]) + HALF) / DX - 1e-6)), i1 = Math.min(NX - 1, Math.floor((Math.max(x[a], x[b], x[c]) + HALF) / DX + 1e-6));
    let got = false;
    for (let i = i0; i <= i1; i++) {
      if (done[i]) continue;
      const px = xAt(i), l1 = ((px - x[a]) * (y[c] - y[a]) - (x[c] - x[a]) * (Y0 - y[a])) / D, l2 = ((x[b] - x[a]) * (Y0 - y[a]) - (px - x[a]) * (y[b] - y[a])) / D, l0 = 1 - l1 - l2;
      if (l0 < -1e-9 || l1 < -1e-9 || l2 < -1e-9) continue;
      if (!got) { K.gatherLocal(m, mode.x, mode.xIm ?? null, t, cr, ci); got = true; }
      K.evalBasis(m.order, m.geo, m.edges, t, [l0, l1, l2], B); K.pointFields(m, B, cr, ci, P);
      out[i] = P.et[2]; done[i] = 1;
    }
  }
  const s = Math.sqrt(out.reduce((q, v) => q + v * v, 0) * DX);
  return out.map((v) => v / s);
}
/** All guided modes of a guide of width W at a wavelength (um); null: as the model says. */
function modes(level: number, W: number | null, lam: number | null, mesh?: Mesh): Promise<Mode[]> {
  const key = `${W}|${lam}`;
  if (!kept.has(key)) kept.set(key, (async () => {
    const spec = structuredClone(model);
    if (W !== null) spec.params.W = { value: W, unit: 'um' };
    if (lam !== null) spec.params.lambda0 = { value: lam, unit: 'um' };
    const own = W === null || W === spec0('W') ? mesh : undefined;
    const ctx = await prepareRun({ spec, studyId: 'modes', hFactor: own ? 4 : level });
    const o = await solveModes(problemFromContext((own ? { ...ctx, mesh: own } : ctx) as never), {});
    const side = (ctx.materials as Record<string, Record<string, number>>).beside!.n!, all = o.result.modes.filter((q: any) => q.neff > side + 1e-9);
    if (all.length === o.result.modes.length) throw new Error('more guided modes than were asked for');
    return all.map((q: any) => ({ n: q.neff, f: line(o.model, q) }));
  })());
  return kept.get(key)!;
}
const spec0 = (n: string): number => { const v = model.params[n].value; if (typeof v !== 'number') throw new Error(`parameter ${n} is not a number`); return v; };
export interface Out { same: number; other: number }
/** L in um. Fields are moved by whole grid steps. */
async function outputs(level: number, L: number, W: number | null, lam: number | null, place: number, mesh?: Mesh): Promise<Out> {
  const c = await modes(level, W, lam, mesh), a = (await modes(level, ACCESS, lam))[0]!, k0 = 2 * Math.PI / (lam ?? spec0('lambda0')), sh = Math.round(place / DX);
  if (Math.abs(sh * DX - place) > 1e-9) throw new Error('the place is not on the grid');
  const over = (m: Mode, s: number): number => { let q = 0; for (let i = Math.max(0, s); i < Math.min(NX, NX + s); i++) q += m.f[i]! * a.f[i - s]!; return q * DX; };
  const cin = c.map((m) => over(m, -sh)), cout = c.map((m) => over(m, sh));
  const p = (o: number[]): number => { let re = 0, im = 0; c.forEach((m, i) => { const w = cin[i]! * o[i]!, ph = k0 * (m.n - c[0]!.n) * L; re += w * Math.cos(ph); im += w * Math.sin(ph); }); return re * re + im * im; };
  return { same: p(cin), other: p(cout) };
}
export async function extract(_: Solution, c: { id: string; level: number; change: string | null; mesh: Mesh }): Promise<number> {
  const place = c.change === 'TM, equivalent width 19.0 um' ? 3.16 : PLACE;   // 19.0/6 = 3.167, on the 0.02 grid
  if (c.id.startsWith('known_')) {
    const [, what, L] = c.id.split('_');
    const o = await outputs(c.level, Number(L), null, null, 2, c.mesh);
    return what === 'total' ? o.same + o.other : o.same;
  }
  const m = /^(p|r|best)(\d+)_(.*)$/.exec(c.id);
  if (!m) throw new Error(`${c.id}: unknown name`);
  const L = Number(m[2]) + (c.change === 'coupler 5 um longer' ? 5 : 0), tot = (o: Out): number => o.same + o.other;
  if (m[1] === 'best') {
    let b = 0;
    for (let i = 0; i <= 24; i++) b = Math.max(b, tot(m[3] === 'l' ? await outputs(c.level, L, null, 1.44 + i * 0.005, place, c.mesh) : await outputs(c.level, L, 17.5 + Math.round(i * 100 / 24) / 100, null, place, c.mesh)));
    return b;
  }
  const o = await outputs(c.level, L, null, null, place, c.mesh);
  return m[1] === 'p' ? tot(o) : 10 * Math.log10(o.same / o.other);
}
/** Textbook estimate: self-image at 4 n We^2/(3 lambda) (half of it for equal splitting) with We = W + 1.2 um; away from it a Gaussian
 *  beam out of focus loses 5 log10(1 + (d/(2 zR))^2) dB. Waist 0.352 (3 um + 1.2 um), the best Gaussian for a cosine of that width. */
export function simple(id: string, p: Record<string, number>): number | null {
  const m = /^t(530|1060)_(l|w)([\d]+)$/.exec(id);
  if (!m) return null;
  const L = Number(m[1]), x = Number(m[3]) / 1000, n = p.n_in!, add = (p.W_eq! - p.W_design!) * 1e6;
  const f = (lam: number, W: number): number => { const z = Math.PI * n * (0.352 * (ACCESS + add)) ** 2 / lam, d = L - (L > 800 ? 1 : 0.5) * 4 * n * (W + add) ** 2 / (3 * lam); return 5 * Math.log10(1 + (d / (2 * z)) ** 2); };
  const lams = [1.44, 1.46, 1.48, 1.5, 1.52, 1.54, 1.56], widths = L > 800 ? [17.5, 17.75, 18, 18.25, 18.5] : [17.5, 17.75, 18, 18.5];
  return m[2] === 'l' ? f(x, 18) - Math.min(...lams.map((l) => f(l, 18))) : f(1.52, x) - Math.min(...widths.map((w) => f(1.52, w)));
}
