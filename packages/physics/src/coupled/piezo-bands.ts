// SPDX-License-Identifier: GPL-3.0-or-later
// Bands of a piezoelectric cell along a path of wavevectors (lane solids-a, 2026-12-28): at every point the Hermitian
// pencil of piezo-modes.ts, the output in the form of the elastic bands (elastic/bloch.ts). Where the factor between the
// sides is 1 a constant potential repeats from cell to cell; without an electrode the potential is then known up to a
// constant only. It is held at one node of each connected body: no charge flows there, so no mode changes.

import { FRESH } from '@amp/spec/fresh';
import type { FieldData, RunContext, Solution } from '@amp/spec/types';
import { ModeFollower, PeriodicNodes, bandPath, hermitianEigen, hermitianMul, cdotc, pathReasons, type CVec, type Embedding } from '../common/bloch.ts';
import { markOpen } from '../common/eigen.ts';
import { NPC, facetsOn, nCells, nNodes } from '../common/mesh.ts';
import { freeMotions, hertz, strainless } from '../common/rigid.ts';
import { StageTimer, attachMesh, checkAbort, makeSolution, scalar } from '../common/solution.ts';
import type { SolidBands, SolidPath } from '../elastic/bloch.ts';
import { isTurned, repeating } from './periodic.ts';
import { assemblePiezo, type PiezoProblem, type PiezoSystem } from './piezo.ts';
import { PIEZO_WAVES_NORMALIZATION, belowSpectrum, freeSystem, modeFields, openReasons } from './piezo-modes.ts';

export interface PiezoBandsProblem extends Omit<PiezoProblem, 'study' | 'layers' | 'strains'> {
  periodic: NonNullable<PiezoProblem['periodic']>;
  path: SolidPath;
  nModes: number;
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

export async function solvePiezoBands(o: PiezoBandsProblem): Promise<Solution & { detail: { residual: number[][]; weakestShare: number } }> {
  const timer = new StageTimer(), { path: way, nModes, progress, ...rest } = o, m = o.mesh, dim = m.dim, nn = nNodes(m), nComp = dim + 1;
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
  const rough: string[] = [];
  for (let ki = 0; ki < kVec.length; ki++) {
    checkAbort(o.signal);
    progress?.('solve', ki / kVec.length, `wavevector ${ki + 1} of ${kVec.length}`, { of: kVec.length });
    timer.start('assemble');
    const p = at(path.k[ki]!), turned = isTurned(p.periodic), s = assemblePiezo(p), zeros = (): Float64Array => new Float64Array(s.pat.nnz);
    if (!turned && holdPotentials(p, s)) loose = true;
    const { free, R, d, K, M } = freeSystem(s, { re: s.K, im: s.KI ?? zeros() }, { re: s.M, im: s.MI ?? zeros() });
    timer.stop('assemble');
    timer.start('solve');
    // the unknowns are the same at every wavevector with a factor, so the pattern of the real form is kept
    const e = hermitianEigen({ ...FRESH, pat: R.pat, K, M, sigma, want: nModes, tol: 1e-10, ...(turned ? { emb } : {}), ...(o.signal ? { signal: o.signal } : {}) });
    timer.stop('solve');
    timer.start('post');
    applications += e.applications; factor = e.factor; nnz = Math.max(nnz, R.pat.nnz); dof = Math.max(dof, R.pat.n);
    for (const r of openReasons(e)) if (!open.includes(r)) open.push(r);
    // 0 Hz for the motions that the supports leave free and that repeat
    const still = turned ? [] : repeating(freeMotions(m, o.solid, s.sc.fixed), dim, s.ties!.root).map((u) => { const x = new Float64Array(R.pat.n); for (let v = 0; v < nn; v++) for (let c = 0; c < dim; c++) { const q = s.map[nComp * v + c]!; if (q >= 0 && free[q]) x[R.map[q]!] = u[dim * v + c]! / d[R.map[q]!]!; } return x; });
    const zero = strainless(R.pat, M.re, still, e.vecs.map((x) => x.re)), lam = e.lambda.map((l, i) => (!turned && zero[i] ? 0 : l)), fk = lam.map((l) => (l === 0 ? 0 : hertz(l)));
    if (!turned && zero.filter((z) => z).length < Math.min(still.length, lam.length)) open.push(`piezo: at wavevector ${ki + 1} fewer modes at 0 Hz were found than the ${still.length} motions without strain of the cell; the lowest frequencies there may be mixtures`);
    e.rounded.forEach((r, i) => { if (lam[i] !== 0 && r > 1e-2 * Math.abs(lam[i]!)) rough.push(`mode ${i + 1} at wavevector ${ki + 1}`); });
    f.push(fk); residual.push(e.residual);
    const full = e.vecs.map((x): CVec => { const re = new Float64Array(s.n), im = new Float64Array(s.n); for (let q = 0; q < s.n; q++) if (free[q]) { const j = R.map[q]!; re[q] = x.re[j]! * d[j]!; im[q] = x.im[j]! * d[j]!; } return { re, im }; });
    follower.add(kVec[ki]!, full, lam);
    fk.forEach((v, b) => { scalars[`f_${b}_${ki}`] = scalar(v, 'Hz'); });
    // shapes at every named point of the path
    const label = path.label[ki], key = path.k[ki]!.map((v) => v.toFixed(12)).join(',');
    if (label !== null && label !== undefined && !seen.has(key)) {
      seen.add(key);
      e.vecs.forEach((x, b) => {
        const step = stepF.length;
        fields.push(...modeFields(p, s, { free, index: R.map, d }, x, cdotc(x, hermitianMul(R.pat, M, x))[0], step).fields);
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
    stats: { ...FRESH, dof, nnz, iterations: applications, residual: Math.max(...residual.flat()), solver: `Hermitian pencil of one periodic cell, shift-invert block Arnoldi, ${factor} (supernodal)` }, timer,
  });
  attachMesh(sol, m);
  notes.push(`bands: ${kVec.length} wavevectors, ${nb} bands in rising frequency; shapes at the named points of the path, in its order`);
  const lost = follower.at.at(-1)!.filter((j) => j < 0).length;
  if (lost) notes.push(`bands: ${lost} of the ${nb} modes of the first wavevector could not be followed to the end of the path (they leave the ${nb} lowest, or change shape by more than half between two points); more bands or more points follow them further`);
  if (loose && o.mats.some((x) => x.e)) notes.push('piezo: no electrode fixes the potential, so at the zone centre the electric field has no mean value along the periodic directions. For a long wave the charges at its crests make such a field, so a band whose motion polarises the whole cell can jump at the zone centre');
  if (rough.length) notes.push(`piezo: rounding limits the frequency of ${rough.slice(0, 4).join(', ')}${rough.length > 4 ? ` and ${rough.length - 4} more` : ''}; the wave there is very long`);
  const out = sol as Solution & { notes?: string[]; normalization?: string };
  out.notes = [...open, ...notes]; out.normalization = PIEZO_WAVES_NORMALIZATION;
  markOpen(sol, open);
  Object.assign(sol, { wave2d: { kind: 'elastic', field: 'u', study: 'bands', bands } });
  return Object.assign(sol, { detail: { ...FRESH, residual, weakestShare: follower.weakest } });
}
