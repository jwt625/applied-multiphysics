// SPDX-License-Identifier: GPL-3.0-or-later
// Bands of a piezoelectric cell along a path of wavevectors (lane solids-a, 2026-12-28): at every point the Hermitian
// pencil of piezo-modes.ts, the output in the form of the elastic bands (elastic/bloch.ts). Where the factor between the
// sides is 1 a constant potential repeats from cell to cell; without an electrode the potential is then known up to a
// constant only. It is held at one node of each connected body: no charge flows there, so no mode changes. In large 3D
// cells the inside is factored once for all wavevectors with a factor (common/bloch-split.ts).

import { FRESH } from '@amp/spec/fresh';
import type { FieldData, RunContext, Solution } from '@amp/spec/types';
import { BlochReduction, ModeFollower, PeriodicNodes, bandPath, hermitianEigen, pathReasons, type CVec, type Embedding, type HermitianResult } from '../common/bloch.ts';
import { SideSplit } from '../common/bloch-split.ts';
import { markOpen } from '../common/eigen.ts';
import { NPC, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { freeMotions, hertz, strainless } from '../common/rigid.ts';
import { StageTimer, attachMesh, checkAbort, makeSolution, scalar } from '../common/solution.ts';
import type { SolidBands, SolidPath } from '../elastic/bloch.ts';
import { isTurned, repeating } from './periodic.ts';
import { jacobiScale } from './assemble.ts';
import { assemblePiezo, type PiezoProblem, type PiezoSystem } from './piezo.ts';
import { PIEZO_WAVES_NORMALIZATION, belowSpectrum, freeSystem, modeFields, openReasons } from './piezo-modes.ts';

export interface PiezoBandsProblem extends Omit<PiezoProblem, 'study' | 'layers' | 'strains'> {
  periodic: NonNullable<PiezoProblem['periodic']>;
  path: SolidPath;
  nModes: number;
  /** factor the inside of the cell once for all wavevectors; absent: large 3D cells */
  split?: boolean;
  progress?: RunContext['progress'];
}

/** Holds the potential of one node in every connected dielectric that no electrode touches. */
function holdPotentials(p: PiezoProblem, s: PiezoSystem): boolean {
  const m = p.mesh, k = NPC[m.cells.type], nComp = m.dim + 1, up = Int32Array.from({ length: s.n }, (_, i) => i);
  const find = (i: number): number => { while (up[i] !== i) { up[i] = up[up[i]!]!; i = up[i]!; } return i; };
  const at = (e: number, a: number): number => s.map[nComp * m.cells.conn[k * e + a]! + m.dim]!;
  const cells = Array.from({ length: nCells(m) }, (_, e) => e).filter((e) => p.dielectric[e]);
  for (const e of cells) for (let a = 1; a < k; a++) { const i = find(at(e, 0)), j = find(at(e, a)); if (i !== j) up[Math.max(i, j)] = Math.min(i, j); }
  const held = new Set<number>();
  let any = false;
  for (const e of cells) for (let a = 0; a < k; a++) if (s.fixed[at(e, a)]) held.add(find(at(e, a)));
  for (const e of cells) { const r = find(at(e, 0)); if (!held.has(r)) { held.add(r); s.fixed[r] = 1; any = true; } }
  return any;
}

/** Unknowns of a 3D cell above which its inside is factored once, and of its periodic sides up to which that pays. */
const SPLIT_FROM = 6000, SPLIT_SIDES = 3000;

/** Modes of one wavevector: vectors over all unknowns of the cell in SI units, x^H M x = 1. */
interface PointModes { e: HermitianResult; full: CVec[]; dof: number; nnz: number }

/** The cell with its sides apart, ready for every wavevector at which the sides differ by a factor. Null: too small, or its sides too large. */
function splitCell(p: PiezoProblem, pm: PeriodicNodes, s0: PiezoSystem, sigma: number, must: boolean): ((ph: CVec, want: number) => PointModes) | null {
  const { periodic: _, ...one } = p, s = assemblePiezo(one), nComp = p.mesh.dim + 1, N = s.map.length, back = new Int32Array(s.n);
  // the pattern over all nodes and components, those without an unknown empty
  const rowptr = new Int32Array(N + 1);
  for (let i = 0; i < N; i++) { const q = s.map[i]!; if (q >= 0) back[q] = i; rowptr[i + 1] = rowptr[i]! + (q >= 0 ? s.pat.rowptr[q + 1]! - s.pat.rowptr[q]! : 0); }
  for (let i = 1, last = -1; i < N; i++) { const q = s.map[i]!; if (q >= 0) { if (q < last) throw new Error('piezo: internal: unknowns out of order'); last = q; } }
  const full = { ...FRESH, n: N, rowptr, colidx: s.pat.colidx.map((c) => back[c]!), nnz: s.pat.nnz }, out = Uint8Array.from(s.map, (q) => (q < 0 || s.fixed[q] ? 1 : 0));
  const red = new BlochReduction(p.mesh, pm, full, out, nComp);
  if (!must && (red.n < SPLIT_FROM || SideSplit.sides(red) > SPLIT_SIDES)) return null;
  // one scale for all nodes of a class
  const d = jacobiScale(red.pat, red.reduce(full, s.K, null, pm.phases(new Array<number>(p.mesh.dim).fill(0))).re), K = s.K, M = s.M;
  for (let i = 0; i < N; i++) for (let q = rowptr[i]!; q < rowptr[i + 1]!; q++) { const a = red.red[i]!, b = red.red[full.colidx[q]!]!, t = a < 0 || b < 0 ? 0 : d[a]! * d[b]!; K[q]! *= t; M[q]! *= t; }
  const shifted = (t: number): Float64Array => K.map((v, q) => v - t * M[q]!), minus = Uint8Array.from(red.at, (i) => (i % nComp === nComp - 1 ? 1 : 0));
  const split = new SideSplit(red, full, shifted(sigma), minus);
  let at = sigma;
  return (ph, want) => {
    const solver = (t: number) => { if (t !== at) { at = NaN; split.shift(shifted(t)); at = t; } return split.at(ph); };
    const e = hermitianEigen({ ...FRESH, pat: red.pat, K: red.reduce(full, K, null, ph), M: red.reduce(full, M, null, ph), sigma: at, want, tol: 1e-10, solver, below: (t) => split.below(shifted(t), ph), ...(p.signal ? { signal: p.signal } : {}) });
    const place = Int32Array.from(red.at, (i) => s0.map[i]!);
    return { ...FRESH, e, dof: red.n, nnz: red.pat.nnz, full: e.vecs.map((x) => { const re = new Float64Array(s0.n), im = new Float64Array(s0.n); place.forEach((q, j) => { re[q] = x.re[j]! * d[j]!; im[q] = x.im[j]! * d[j]!; }); return { re, im }; }) };
  };
}

/** One wavevector with a factor of its own; `emb` keeps the pattern of the real form while the unknowns stay the same. */
function wholeCell(s: PiezoSystem, sigma: number, want: number, emb: { current: Embedding | null } | undefined, signal: AbortSignal | undefined): PointModes {
  const zeros = (): Float64Array => new Float64Array(s.pat.nnz), { free, R, d, K, M } = freeSystem(s, { re: s.K, im: s.KI ?? zeros() }, { re: s.M, im: s.MI ?? zeros() });
  const e = hermitianEigen({ ...FRESH, pat: R.pat, K, M, sigma, want, tol: 1e-10, ...(emb ? { emb } : {}), ...(signal ? { signal } : {}) });
  return { ...FRESH, e, dof: R.pat.n, nnz: R.pat.nnz, full: e.vecs.map((x) => { const re = new Float64Array(s.n), im = new Float64Array(s.n); for (let q = 0; q < s.n; q++) if (free[q]) { const j = R.map[q]!; re[q] = x.re[j]! * d[j]!; im[q] = x.im[j]! * d[j]!; } return { re, im }; }) };
}

export async function solvePiezoBands(o: PiezoBandsProblem): Promise<Solution & { detail: { residual: number[][]; weakestShare: number } }> {
  const timer = new StageTimer(), { path: way, nModes, progress, split: must, ...rest } = o, m = o.mesh, dim = m.dim, nn = nNodes(m), nComp = dim + 1;
  const bad = [...(o.periodic.length ? [] : ['a bands study needs a cell with one or more periodic conditions']), ...pathReasons(way.kPath, o.periodic.length)];
  if (bad.length) throw new Error(`piezo: ${bad.join('; ')}`);
  if (o.floating.some((f) => f.branches?.length)) throw new Error('piezo: capacitors and inductors on a terminal are not solved in a bands study; remove them or use a frequency study');
  const at = (k: readonly number[]): PiezoProblem => ({ ...rest, periodic: o.periodic.map((c, i) => ({ ...c, k: k[i] ?? 0 })), study: { kind: 'eigen', nModes }, freePotential: true });
  const pm = new PeriodicNodes(m, o.periodic.map((c) => ({ id: c.id, facets: facetsOn(m, c.select) }))), path = bandPath(way.kPath, way.interpolate), kVec = path.k.map((k) => pm.kFromReduced(k));
  timer.start('assemble');
  const s0 = assemblePiezo(at([])), sigma = belowSpectrum(at([]));
  timer.stop('assemble');
  // for following the modes: all unknowns in SI units, at the place of their first node; the potential has no mass
  const X = new Float64Array(dim * s0.n), placed = new Uint8Array(s0.n);
  for (let v = 0; v < nn; v++) for (let c = 0; c < nComp; c++) { const q = s0.map[nComp * v + c]!; if (q >= 0 && !placed[q]) { placed[q] = 1; for (let d = 0; d < dim; d++) X[dim * q + d] = m.nodes[dim * v + d]!; } }
  const follower = new ModeFollower(s0.pat, kVec.length === 1 ? null : { re: s0.M, im: new Float64Array(s0.pat.nnz) }, X, dim);
  const f: number[][] = [], residual: number[][] = [], fields: FieldData[] = [], fieldSteps: SolidBands['fieldSteps'] = [], stepF: number[] = [], notes: string[] = [], open: string[] = [], seen = new Set<string>();
  const scalars: Solution['scalars'] = {}, axes = ['x', 'y', 'z'].slice(0, dim), emb: { current: Embedding | null } = { current: null };
  let loose = false, applications = 0, factor = '', nnz = 0, dof = 0;
  const rough: string[] = [], canSplit = must ?? (dim === 3 && !o.floating.length && !o.openPotential && !o.periodic.some((c) => c.uniform));
  let cell: ReturnType<typeof splitCell> | undefined;
  for (let ki = 0; ki < kVec.length; ki++) {
    checkAbort(o.signal);
    progress?.('solve', ki / kVec.length, `wavevector ${ki + 1} of ${kVec.length}`, { of: kVec.length });
    const p = at(path.k[ki]!), turned = isTurned(p.periodic), ph = pm.phases(kVec[ki]!);
    timer.start('solve');
    if (turned && cell === undefined) cell = canSplit ? splitCell(p, pm, s0, sigma, !!must) : null;
    let r: PointModes, s = s0;
    if (turned && cell) {
      r = cell(ph, nModes);
      s = { ...s0, turn: { re: new Float64Array(nn * nComp).map((_, i) => ph.re[Math.floor(i / nComp)]!), im: new Float64Array(nn * nComp).map((_, i) => ph.im[Math.floor(i / nComp)]!) } };
    } else {
      s = assemblePiezo(p);
      if (!turned && holdPotentials(p, s)) loose = true;
      // the unknowns are the same at every wavevector with a factor
      r = wholeCell(s, sigma, nModes, turned ? emb : undefined, o.signal);
    }
    timer.stop('solve');
    timer.start('post');
    const { e, full } = r;
    applications += e.applications; factor = e.factor; nnz = Math.max(nnz, r.nnz); dof = Math.max(dof, r.dof);
    for (const x of openReasons(e)) if (!open.includes(x)) open.push(x);
    // 0 Hz for the motions that the supports leave free and that repeat
    const still = turned ? [] : repeating(freeMotions(m, o.solid, s.sc.fixed), dim, s.ties!.root).map((u) => { const x = new Float64Array(s.n); for (let v = 0; v < nn; v++) for (let c = 0; c < dim; c++) { const q = s.map[nComp * v + c]!; if (q >= 0 && !s.fixed[q]) x[q] = u[dim * v + c]!; } return x; });
    const zero = turned ? [] : strainless(s.pat, s.M, still, full.map((x) => x.re)), lam = e.lambda.map((l, i) => (zero[i] ? 0 : l)), fk = lam.map((l) => (l === 0 ? 0 : hertz(l)));
    if (zero.filter((z) => z).length < Math.min(still.length, lam.length)) open.push(`piezo: at wavevector ${ki + 1} fewer modes at 0 Hz were found than the ${still.length} motions without strain of the cell; the lowest frequencies there may be mixtures`);
    e.rounded.forEach((x, i) => { if (lam[i] !== 0 && x > 1e-2 * Math.abs(lam[i]!)) rough.push(`mode ${i + 1} at wavevector ${ki + 1}`); });
    f.push(fk); residual.push(e.residual);
    follower.add(kVec[ki]!, full, lam);
    fk.forEach((v, b) => { scalars[`f_${b}_${ki}`] = scalar(v, 'Hz'); });
    // shapes at every named point of the path
    const label = path.label[ki], key = path.k[ki]!.map((v) => v.toFixed(12)).join(',');
    if (label !== null && label !== undefined && !seen.has(key)) {
      seen.add(key);
      const all = { free: Uint8Array.from(s.fixed, (v) => (v ? 0 : 1)), index: Int32Array.from({ length: s.n }, (_, q) => q), d: new Float64Array(s.n).fill(1) };
      full.forEach((x, b) => {
        const step = stepF.length;
        fields.push(...modeFields(p, s, all, x, 1, step).fields);
        axes.forEach((c, i) => { scalars[`k${c}_${step}`] = scalar(kVec[ki]![i]!, '1/m'); });
        stepF.push(fk[b]!); fieldSteps.push({ ...FRESH, step, label, k: ki, band: b });
      });
    }
    timer.stop('post');
  }
  const nb = Math.min(...f.map((r) => r.length));
  for (let b = 0; b < nb; b++) { const col = f.map((r) => r[b]!); scalars[`fmax_${b}`] = scalar(Math.max(...col), 'Hz'); scalars[`fmin_${b}`] = scalar(Math.min(...col), 'Hz'); }
  follower.at.forEach((r, ki) => r.forEach((j, b) => { if (j >= 0) scalars[`follow_${b}_${ki}`] = scalar(f[ki]![j]!, 'Hz'); }));
  const distance = [0];
  for (let i = 1; i < kVec.length; i++) distance.push(distance[i - 1]! + Math.hypot(...kVec[i]!.map((v, c) => v - kVec[i - 1]![c]!)));
  const bands: SolidBands = {
    labels: path.label.flatMap((l, index) => (l === null ? [] : [{ index, label: l }])), k: kVec, kReduced: path.k, distance, f, follow: follower.at, lattice: { a: pm.lattice, b: pm.reciprocal() }, fieldSteps,
  };
  const sol = await makeSolution({
    mesh: m, ...(o.spec !== undefined ? { spec: o.spec } : { problemDigest: { ...FRESH, module: 'piezoelectric-bands', model: o.model, nModes, k: path.k, mesh: m.hash } }),
    fields, steps: { kind: 'eigen', values: Float64Array.from(stepF), unit: 'Hz' }, scalars,
    stats: { ...FRESH, dof, nnz, iterations: applications, residual: Math.max(...residual.flat()), solver: `Hermitian pencil of one periodic cell, shift-invert block Arnoldi, ${cell ? 'L D L^T of the inside of the cell, dense on its periodic sides' : `${factor} (supernodal)`}` }, timer,
  });
  attachMesh(sol, m);
  notes.push(`bands: ${kVec.length} wavevectors, ${nb} bands in rising frequency; shapes at the named points of the path, in its order`);
  const lost = follower.at.at(-1)!.filter((j) => j < 0).length;
  if (lost) notes.push(`bands: ${lost} of the ${nb} modes of the first wavevector could not be followed to the end of the path (they leave the ${nb} lowest, or change shape by more than half between two points); more bands or more points follow them further`);
  if (o.openPotential) notes.push('piezo: the potential does not repeat (potential: open): the sides of the cell carry no charge, as if every cell stood alone electrically');
  if (loose && !o.openPotential && o.mats.some((x) => x.e)) notes.push('piezo: no electrode fixes the potential, so at the zone centre the electric field has no mean value along the periodic directions. For a long wave the charges at its crests make such a field, so a band whose motion polarises the whole cell can jump at the zone centre');
  if (rough.length) notes.push(`piezo: rounding limits the frequency of ${rough.slice(0, 4).join(', ')}${rough.length > 4 ? ` and ${rough.length - 4} more` : ''}; the wave there is very long`);
  const out = sol as Solution & { notes?: string[]; normalization?: string };
  out.notes = [...open, ...notes]; out.normalization = PIEZO_WAVES_NORMALIZATION;
  markOpen(sol, open);
  Object.assign(sol, { wave2d: { kind: 'elastic', field: 'u', study: 'bands', bands } });
  return Object.assign(sol, { detail: { ...FRESH, residual, weakestShare: follower.weakest } });
}
