// SPDX-License-Identifier: GPL-3.0-or-later
// Physics 'equation' (C4): -div(c grad u) + a u = E d u in the plane, c, a, d complex functions of the place, one set per
// part. Lagrange elements of the mesh order. The pencil is complex symmetric; the levels nearest to `near` come from the
// shift-invert search of wave2d/arnoldi-complex.ts. The weak form carries c du/dn across the border of two parts.
// Every u is scaled to a largest modulus of 1, real and positive there.

import type { Mesh, PhysicsModule, RunContext, Solution, Spec } from '@amp/spec/types';
import { FRESH } from '@amp/spec/fresh';
import { analyze, elementSlots } from '@amp/core/la/sparse';
import { NPC, cellMask, facetNodes, facetsOn, nCells, nNodes, selectEntities } from '../common/mesh.ts';
import { cellOrder, cellPattern } from '../common/scalar.ts';
import { defaultRule, gatherX, physGrad, shapeTable } from '../common/lagrange.ts';
import { compileField, evalField, type FieldValue } from '../common/field.ts';
import { makeSolution, StageTimer, scalar, attachMesh, checkAbort } from '../common/solution.ts';
import { bcsOf, eigenStudy, physicsNode, q as qty } from '../common/ctx.ts';
import { complexShiftInvert, cspmv, type CMatrix, type Pencil } from '../wave2d/arnoldi-complex.ts';

type Pair = { re: FieldValue; im: FieldValue };
interface Part { select: string[]; c: Pair; a: Pair; d: Pair }
interface Settings { parts?: Array<{ select: string[] } & Partial<Record<'c' | 'a' | 'd', { re?: unknown; im?: unknown }>>>; near?: unknown }
const settingsOf = (spec: Spec, id: string): Settings => ((physicsNode(spec, id) as { settings?: Settings }).settings ?? {});
/** Above this relative residual |K u - E M u| / |K u| a level is marked as uncertain. */
export const EQUATION_RESIDUAL_WARN = 1e-7;

function partsOf(spec: Spec, id: string): Part[] {
  return (settingsOf(spec, id).parts ?? []).map((p, i) => {
    const get = (k: 'c' | 'a' | 'd', absent: number): Pair => {
      const v = p[k], f = (x: unknown, part: string): FieldValue => (x === undefined ? 0 : compileField(spec, x, '2d', `parts[${i}].${k}.${part}`, 'space'));
      return v ? { re: f(v.re, 're'), im: f(v.im, 'im') } : { re: absent, im: 0 };
    };
    return { select: p.select, c: get('c', 1), a: get('a', 0), d: get('d', 1) };
  });
}

/** K = int c grad u . grad v + a u v and M = int d u v on the free nodes. */
export function assembleEquation(m: Mesh, mask: Uint8Array, parts: readonly Part[], fixed: Uint8Array): Pencil {
  const k = NPC[m.cells.type], pat = cellPattern(m), slots = elementSlots(pat, m.cells.conn, k) as Int32Array;
  const t = shapeTable(m.cells.type, defaultRule(m.cells.type, 2 * cellOrder(m) + 4)), owner = new Map<number, Part>();
  for (const p of parts) for (const d of selectEntities(m.entities, 'domains', p.select)) {
    if (owner.has(d)) throw new Error(`equation: ${m.entities.domains[d]!.id} stands in two parts`);
    owner.set(d, p);
  }
  const zero = (): CMatrix => ({ re: new Float64Array(pat.nnz), im: new Float64Array(pat.nnz) }), K = zero(), M = zero();
  const X = new Float64Array(2 * k), G = new Float64Array(2 * k), P = new Float64Array(2), bare = new Set<number>(), used = new Uint8Array(pat.n);
  for (let e = 0; e < nCells(m); e++) {
    if (!mask[e]) continue;
    const p = owner.get(m.cells.domain[e]!);
    if (!p) { bare.add(m.cells.domain[e]!); continue; }
    gatherX(m.nodes, 2, m.cells.conn, e, k, X);
    for (let a = 0; a < k; a++) used[m.cells.conn[k * e + a]!] = 1;
    for (let g = 0; g < t.rule.n; g++) {
      const w = physGrad(t, g, X, 2, G) * t.rule.wts[g]!, N = t.N.subarray(g * k, g * k + k);
      P.fill(0); for (let a = 0; a < k; a++) { P[0]! += N[a]! * X[2 * a]!; P[1]! += N[a]! * X[2 * a + 1]!; }
      const cr = evalField(p.c.re, P) * w, ci = evalField(p.c.im, P) * w, ar = evalField(p.a.re, P) * w, ai = evalField(p.a.im, P) * w, dr = evalField(p.d.re, P) * w, di = evalField(p.d.im, P) * w;
      if (![cr, ci, ar, ai, dr, di].every(Number.isFinite)) throw new Error(`equation: a coefficient of ${p.select.join(', ')} is not a finite number at x = ${P[0]} m, y = ${P[1]} m`);
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) {
        const s = slots[k * k * e + k * a + b]!;
        if (fixed[m.cells.conn[k * e + a]!] || fixed[m.cells.conn[k * e + b]!]) continue;
        const gg = G[2 * a]! * G[2 * b]! + G[2 * a + 1]! * G[2 * b + 1]!, nn = N[a]! * N[b]!;
        K.re[s]! += cr * gg + ar * nn; K.im[s]! += ci * gg + ai * nn; M.re[s]! += dr * nn; M.im[s]! += di * nn;
      }
    }
  }
  if (bare.size) throw new Error(`equation: no part gives the coefficients of ${[...bare].map((d) => m.entities.domains[d]!.id).join(', ')}`);
  // held and unused nodes: unit diagonal in K, none in M
  for (let i = 0; i < pat.n; i++) if (fixed[i] || !used[i]) { fixed[i] = 1; for (let s = pat.rowptr[i]!; s < pat.rowptr[i + 1]!; s++) if (pat.colidx[s] === i) K.re[s] = 1; }
  const x = new Float64Array(pat.n), y = x.slice(); for (let i = 0; i < pat.n; i++) { x[i] = m.nodes[2 * i]!; y[i] = m.nodes[2 * i + 1]!; }
  return { pat, sym: analyze(pat, { ordering: 'nd', x, y }), K, M };
}

export const equationModule: PhysicsModule = {
  type: 'equation',
  dims: ['2d'],
  readiness(spec, physicsId) {
    const reasons: string[] = [], s = spec as Spec;
    try {
      if (!partsOf(s, physicsId).length) reasons.push('give the coefficients of the equation (setting parts)');
      for (const b of bcsOf(s, physicsId)) if (b.type !== 'zero') reasons.push(`unsupported condition '${b.type}' ('${b.id}'); the equation takes u = 0 (zero)`);
      const g = s.geometry as { dim?: number; axisym?: boolean } | undefined;
      if (g && (g.dim !== 2 || g.axisym)) reasons.push('the equation is solved in a planar 2D geometry');
      for (const st of s.studies ?? []) if (st.type === 'eigen' && st.physics.includes(physicsId) && (st.settings as { shift?: unknown } | undefined)?.shift !== undefined) reasons.push(`study '${st.id}': a search frequency does not belong to this equation; give near in its settings`);
    } catch (e) { reasons.push((e as Error).message); }
    return { ready: !reasons.length, reasons };
  },
  async run(ctx: RunContext) {
    if (ctx.study.type !== 'eigen') throw new Error(`equation: study type '${ctx.study.type}' is not supported (eigen only)`);
    const timer = new StageTimer(), spec = ctx.spec as Spec, m = ctx.mesh, id = ctx.physicsId, near = settingsOf(spec, id).near;
    if (m.cells.type !== 'tri3' && m.cells.type !== 'tri6' && m.cells.type !== 'quad4') throw new Error(`equation: cells '${m.cells.type}' are not supported`);
    const mask = cellMask(m, (physicsNode(spec, id).select ?? undefined) as string[] | undefined), fixed = new Uint8Array(nNodes(m));
    for (const b of bcsOf(spec, id)) for (const n of facetNodes(m, facetsOn(m, b.select))) fixed[n] = 1;
    const p = timer.time('assemble', () => assembleEquation(m, mask, partsOf(spec, id), fixed)), dof = fixed.reduce((s, x) => s - x, fixed.length);
    checkAbort(ctx.signal); ctx.progress('solve', 0.2, `${dof} unknowns`);
    const nModes = eigenStudy(ctx).nModes, want = Math.min(nModes + 4, dof - 2);
    if (want < 1) throw new Error('equation: no free unknowns');
    const r = timer.time('solve', () => complexShiftInvert(p, { sigma: near === undefined ? 0 : qty(spec, near, 'near'), nWant: want, tol: 1e-10, ...(ctx.signal ? { signal: ctx.signal } : {}) }));
    const pairs = r.pairs.slice(0, nModes), space: 'H1P1' | 'H1P2' = cellOrder(m) === 2 ? 'H1P2' : 'H1P1', fields: Solution['fields'] = [], scalars: Solution['scalars'] = {}, notes: string[] = [];
    // listed by real part, then by imaginary part (values that differ by rounding only count as equal)
    const size = Math.max(...pairs.map((x) => Math.hypot(...x.lambda)));
    pairs.sort((x, y) => (Math.abs(x.lambda[0] - y.lambda[0]) > 1e-9 * size ? x.lambda[0] - y.lambda[0] : x.lambda[1] - y.lambda[1]));
    let worst = 0;
    pairs.forEach((x, i) => {
      const [er, ei] = x.lambda, Ku = cspmv(p.pat, p.K, x.x), Mu = cspmv(p.pat, p.M, x.x);
      let res = 0, all = 0; for (let n = 0; n < fixed.length; n++) if (!fixed[n]) { res += (Ku.re[n]! - er * Mu.re[n]! + ei * Mu.im[n]!) ** 2 + (Ku.im[n]! - er * Mu.im[n]! - ei * Mu.re[n]!) ** 2; all += Ku.re[n]! ** 2 + Ku.im[n]! ** 2; }
      const rel = Math.sqrt(res / (all || 1)); worst = Math.max(worst, rel);
      if (rel > EQUATION_RESIDUAL_WARN) notes.push(`warning: level ${i} is uncertain, its residual is ${rel.toExponential(1)}`);
      let top = 0, at = 0; for (let n = 0; n < fixed.length; n++) if (!fixed[n]) { const a = Math.hypot(x.x.re[n]!, x.x.im[n]!); if (a > top * (1 + 1e-9)) { top = a; at = n; } }
      const c = x.x.re[at]! / top ** 2, s = -x.x.im[at]! / top ** 2, re = new Float64Array(fixed.length), im = re.slice(), abs = re.slice();
      for (let n = 0; n < fixed.length; n++) { if (fixed[n]) continue; const a = x.x.re[n]!, b = x.x.im[n]!; re[n] = a * c - b * s; im[n] = a * s + b * c; abs[n] = Math.hypot(re[n]!, im[n]!); }
      for (const [name, data] of [['u_re', re], ['u_im', im], ['u_abs', abs]] as const) fields.push({ name, unit: '1', space, components: 1, data, step: i });
      scalars[`E_re_${i}`] = scalar(er, '1/m^2'); scalars[`E_im_${i}`] = scalar(ei, '1/m^2');
    });
    if (!r.converged) notes.push('warning: the search for levels ended above its tolerance; some may be missing');
    const sol = await makeSolution({ mesh: m, spec, fields, steps: { kind: 'eigen', values: Float64Array.from(pairs, (x) => x.lambda[0]), unit: '1/m^2' }, scalars, stats: { ...FRESH, dof, nnz: p.pat.nnz, residual: worst, solver: 'complex shift-invert Arnoldi, direct factor' }, timer });
    attachMesh(sol, m);
    if (notes.length) (sol as Solution & { notes?: string[] }).notes = notes;
    ctx.progress('done', 1);
    return sol;
  },
};
