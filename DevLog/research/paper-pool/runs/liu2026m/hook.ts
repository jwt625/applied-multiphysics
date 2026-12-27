// SPDX-License-Identifier: GPL-3.0-or-later
// liu2026m: (1) the written rule for the breathing mode, (2) whispering-gallery modes with the disk index at the wavelength
// of each mode, their spacing in the measured band, and the moving-boundary coupling. Everything is solved on the mesh of
// the command, so the mesh levels apply to it as well.

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Mesh, Solution } from '../../../../../packages/spec/src/types.ts';
import { getProperty } from '../../../../../packages/materials/src/node.ts';
import { solveAxisymModes } from '../../../../../packages/physics/src/em-axisym/index.ts';
import { evalU, interfaceEdges, modalMass, movingBoundaryIntegral, opticalEnergy, toTri3, HBAR } from '../../../../../packages/physics/src/optomech/axisym.ts';
import { compileFieldExpr, domainQuad, signChanges } from '../../../../../packages/post/src/index.ts';
import type { Hook } from '../../../../../packages/eval/src/repro/model.ts';

const C0 = 299792458;
const BAND = [1520e-9, 1600e-9] as const;            // measured band, p.4 of the paper
const X1 = (nu: number): number => {                 // first root of x J0(x) = (1 - nu) J1(x), thin free disk
  const J = (n: number, x: number): number => { let s = 0; const N = 2000; for (let i = 0; i < N; i++) { const t = (Math.PI * (i + 0.5)) / N; s += Math.cos(n * t - x * Math.sin(t)); } return s / N; };
  let a = 1, b = 3; const f = (x: number): number => x * J(0, x) - (1 - nu) * J(1, x);
  for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (f(a) * f(c) <= 0) b = c; else a = c; }
  return (a + b) / 2;
};
const index = (lambda: number): number => getProperty('sic-4h', 'n', { lambda, component: 'perp' }).value as number;

/** corner radius, bottom and top of the disk, from the mesh */
function disk(m: Mesh): { R: number; h: number } {
  const d = m.entities.domains.findIndex((x) => x.id === 'dom:disk'), k = m.cells.conn.length / m.cells.domain.length;
  let R = 0, h = 0;
  for (let c = 0; c < m.cells.domain.length; c++) if (m.cells.domain[c] === d) for (let a = 0; a < k; a++) { const v = m.cells.conn[k * c + a]!; R = Math.max(R, m.nodes[2 * v]!); h = Math.max(h, m.nodes[2 * v + 1]!); }
  return { R, h };
}
const note = (name: string, data: unknown): void => {
  const dir = join(dirname(fileURLToPath(import.meta.url)), 'details'); mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, `${name.replace(/[^\w.=-]+/g, '_')}.json`), JSON.stringify(data, null, 1) + '\n');
};

// ---- vibration: lowest mode whose radial displacement at mid-thickness keeps one sign from axis to rim and that carries
// more than half of the kinetic energy in the radial direction
function breathing(sol: Solution, m: Mesh, materials: Record<string, Record<string, number>>): { step: number; f: number; list: unknown[] } {
  const { R, h } = disk(m), q = domainQuad(m, ['dom:disk', 'dom:ped']), f = Array.from(sol.steps!.values);
  const rho = m.entities.domains.map((d) => (d.id === 'dom:disk' ? materials.SiC!.rho! : d.id === 'dom:ped' ? materials.Ox!.rho! : 0));
  const line = Array.from({ length: 200 }, (_, i) => [((i + 1) / 201) * R * 0.999, h / 2]);
  const list = f.map((hz, step) => {
    const [ur, uz] = ['u.r', 'u.z'].map((e) => compileFieldExpr(sol, e, { mesh: m, step }).evaluate(q.points)) as [Float64Array, Float64Array];
    let a = 0, b = 0;
    for (let i = 0; i < q.w.length; i++) { const w = q.w[i]! * q.points.x[2 * i]! * rho[m.cells.domain[q.points.cell[i]!]!]!; a += w * ur[i]! ** 2; b += w * uz[i]! ** 2; }
    return { step, f_MHz: hz / 1e6, radial_share: a / (a + b), sign_changes: signChanges(sol, 'u.r', line, { mesh: m, step }) };
  });
  const hit = list.find((x) => x.f_MHz > 0 && x.radial_share > 0.5 && x.sign_changes === 0);
  if (!hit) throw new Error(`no breathing mode among the lowest ${f.length} modes: ${JSON.stringify(list)}`);
  return { step: hit.step, f: f[hit.step]!, list };
}

// ---- light
interface Te { m: number; f: number; lambda: number; n: number; rounds: number; ez: number; inDisk: number; r: Awaited<ReturnType<typeof solveAxisymModes>>; k: number; eps: Float64Array }
const PEC = ['bnd:box.right', 'bnd:box.top', 'bnd:box.bottom'];
const epsOf = (m: Mesh, materials: Record<string, Record<string, number>>, n: number | null): Float64Array => {
  const e = m.entities.domains.map((d) => (n === null ? 1 : d.id === 'dom:disk' ? n * n : d.id === 'dom:ped' ? materials.Ox!.eps_r! : 1));
  return Float64Array.from(m.cells.domain, (d) => e[d]!);
};
async function te00(m3: Mesh, materials: Record<string, Record<string, number>>, m: number, guess: number): Promise<Te> {
  const { R, h } = disk(m3), one = new Float64Array(m3.cells.domain.length).fill(1), q = domainQuad(m3), inside = m3.entities.domains.map((d) => d.id === 'dom:disk');
  const radial = Array.from({ length: 200 }, (_, i) => [R * (0.4 + (0.595 * i) / 199), h / 2]);
  let f = guess;
  for (let round = 1; round <= 12; round++) {
    const n = index(C0 / f), eps = epsOf(m3, materials, n);
    const r = await solveAxisymModes({ mesh: m3, m, order: 2, epsR: eps, muR: one, pec: PEC, nModes: 16, shiftHz: f });
    const ok: Array<{ k: number; inDisk: number }> = [];
    r.steps!.values.forEach((_, k) => {
      if (r.detail.ezFraction[k]! >= 0.5) return;
      const e2 = ['r', 'phi', 'z'].map((c) => compileFieldExpr(r, `E_rphiz.${c}`, { mesh: m3, step: k }).evaluate(q.points));
      let a = 0, b = 0, peak = 0, rp = R;
      for (let i = 0; i < q.w.length; i++) {
        const c = q.points.cell[i]!, s = e2.reduce((x, v) => x + v[i]! ** 2, 0), w = q.w[i]! * q.points.x[2 * i]! * eps[c]! * s;
        b += w; if (inside[m3.cells.domain[c]!]) { a += w; if (Math.abs(e2[0]![i]!) > peak) { peak = Math.abs(e2[0]![i]!); rp = q.points.x[2 * i]!; } }
      }
      if (a / b < 0.5) return;
      const up = Array.from({ length: 60 }, (_, i) => [Math.min(rp, 0.98 * R), h * (0.01 + (0.98 * i) / 59)]);
      if (signChanges(r, 'E_rphiz.r', radial, { mesh: m3, step: k, floor: 0.1 }) || signChanges(r, 'E_rphiz.r', up, { mesh: m3, step: k, floor: 0.1 })) return;
      ok.push({ k, inDisk: a / b });
    });
    if (ok.length !== 1) throw new Error(`azimuthal order ${m}: ${ok.length} modes fit the TE00 rule near ${(f / 1e12).toFixed(2)} THz (${ok.map((x) => (r.steps!.values[x.k]! / 1e12).toFixed(3)).join(', ')})`);
    const g = r.steps!.values[ok[0]!.k]!;
    if (Math.abs(g / f - 1) < 1e-9) return { m, f: g, lambda: C0 / g, n, rounds: round, ez: r.detail.ezFraction[ok[0]!.k]!, inDisk: ok[0]!.inDisk, r, k: ok[0]!.k, eps };
    f = g;
  }
  throw new Error(`azimuthal order ${m}: frequency and index did not settle`);
}
/** TE mode of a film in air: effective index and group index at a wavelength (dispersive film) */
function slab(lambda: number, h: number): { n: number; ng: number } {
  const one = (l: number): number => {
    const n = index(l), k = (2 * Math.PI) / l; let a = 1 + 1e-9, b = n - 1e-9;
    const g = (N: number): number => k * h * Math.sqrt(n * n - N * N) - 2 * Math.atan(Math.sqrt((N * N - 1) / (n * n - N * N)));
    for (let i = 0; i < 80; i++) { const c = (a + b) / 2; if (g(c) > 0) a = c; else b = c; }
    return (a + b) / 2;
  };
  const d = 1e-10, n = one(lambda);
  return { n, ng: n - (lambda * (one(lambda + d) - one(lambda - d))) / (2 * d) };
}
/** All TE00 modes with resonance inside the band (at least the ones next to it as well, which end the search). */
async function family(m3: Mesh, materials: Record<string, Record<string, number>>, centre: number): Promise<Te[]> {
  const { R, h } = disk(m3), fc = C0 / centre, s = slab(centre, h), step = C0 / (2 * Math.PI * R * s.ng);
  // start: order at which the outer turning point of the film wave meets the rim (first Airy zero 2.338)
  const X = (2 * Math.PI * s.n * R) / centre, m0 = Math.round(X - 2.338 * Math.cbrt(X / 2));
  const got = new Map<number, Te>();
  const at = async (m: number, g: number): Promise<Te> => { const x = got.get(m) ?? await te00(m3, materials, m, g); got.set(m, x); return x; };
  let x = await at(m0, fc);
  const lo = C0 / BAND[1], hi = C0 / BAND[0];
  while (x.f < hi) x = await at(x.m + 1, x.f + step);
  while (x.f > lo) x = await at(x.m - 1, x.f - step);
  return [...got.values()].sort((a, b) => a.m - b.m);
}
const brief = (t: Te): unknown => ({ m: t.m, f_THz: t.f / 1e12, lambda_nm: t.lambda * 1e9, n: t.n, rounds: t.rounds, ez_share: t.ez, share_in_disk: t.inDisk });

const saved = new Map<string, Record<string, number>>();
export const extract: Hook['extract'] = async (sol, c) => {
  const cells = c.mesh.cells.domain.length, tag = `${c.change ?? 'main'}-${cells}cells`;
  if (c.id.startsWith('cavity')) {                    // known answer: the same solver call with nothing but vacuum inside the walls
    const m3 = toTri3(c.mesh), one = new Float64Array(cells).fill(1);
    const r = await solveAxisymModes({ mesh: m3, m: 38, order: 2, epsR: epsOf(m3, c.materials, null), muR: one, pec: PEC, nModes: 4, shiftHz: 285e12 });
    return Math.min(...r.steps!.values) / 1e12;
  }
  const b = breathing(sol, c.mesh, c.materials);
  if (c.id.startsWith('f_') || c.id.startsWith('strain')) { note(`modes-${c.id}-${tag}`, b); return b.f / 1e6; }
  const m3 = toTri3(c.mesh);
  if (c.id === 'fsr') {
    const all = await family(m3, c.materials, (BAND[0] + BAND[1]) / 2), inBand = all.filter((t) => t.lambda >= BAND[0] && t.lambda <= BAND[1]);
    if (inBand.length < 2) throw new Error('fewer than two TE00 resonances in the band');
    const fsr = (inBand.at(-1)!.f - inBand[0]!.f) / (inBand.at(-1)!.m - inBand[0]!.m) / 1e12;
    note(`light-${c.id}-${tag}`, { fsr_THz: fsr, in_band: inBand.map((t) => t.m), all: all.map(brief) });
    return fsr;
  }
  // coupling of the TE00 mode nearest 1550 nm with the breathing mode, moving boundary only
  const key = `${cells}`;
  if (!saved.has(key)) {
    const all = await family(m3, c.materials, 1550e-9), t = all.reduce((p, x) => (Math.abs(x.lambda - 1550e-9) < Math.abs(p.lambda - 1550e-9) ? x : p));
    const dom = m3.entities.domains.map((d) => d.id), solid = Uint8Array.from(c.mesh.cells.domain, (d) => (dom[d] === 'dom:air' ? 0 : 1)), every = new Uint8Array(cells).fill(1);
    const rho = Float64Array.from(c.mesh.cells.domain, (d) => (dom[d] === 'dom:disk' ? c.materials.SiC!.rho! : dom[d] === 'dom:ped' ? c.materials.Ox!.rho! : NaN));
    const raw = sol.fields.find((x) => x.name === 'u' && x.step === b.step)!.data as Float64Array, mm = modalMass(c.mesh, raw, solid, rho);
    const u = Float64Array.from(raw, (v) => v / mm.umax), mass = mm.mass / mm.umax ** 2, xz = Math.sqrt(HBAR / (2 * mass * 2 * Math.PI * b.f));
    const o = { mesh: m3, space: t.r.space, order: 2 as const, x: t.r.x[t.k]!, omega: 2 * Math.PI * t.f, m: t.m };
    const { edges } = interfaceEdges(m3, every, solid, t.eps);
    const g = ((-t.f / 2) * movingBoundaryIntegral(o, edges, t.eps, (e, r, z) => { const v = evalU(c.mesh, u, e, r, z); return [v[0]!, v[1]!]; })) / opticalEnergy(o, t.eps, every);
    const v = { pull: Math.abs(g) / 1e18, mass: mass * 1e15, g0: (Math.abs(g) * xz) / 1e3 };
    note(`coupling-${tag}`, { ...v, unit: 'GHz/nm (frequency, not angular), pg, kHz', light: brief(t), breathing_MHz: b.f / 1e6, xzpf_m: xz, simple_pull_f_over_R: t.f / disk(c.mesh).R / 1e18 });
    saved.set(key, v);
  }
  return saved.get(key)![c.id]!;
};

export const simple: Hook['simple'] = (id, p) => {
  if (id.startsWith('f_')) return ((X1(p.nu_disk!) / (2 * Math.PI * p.R!)) * Math.sqrt(p.E_disk! / (p.rho_disk! * (1 - p.nu_disk! ** 2)))) / 1e6;
  if (id === 'fsr') return C0 / (2 * Math.PI * p.R! * slab(1560e-9, p.h!).ng) / 1e12;
  if (id === 'pull') return C0 / 1550e-9 / p.R! / 1e18;
  return null;
};
