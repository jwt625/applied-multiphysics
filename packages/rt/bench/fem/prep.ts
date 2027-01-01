// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): writes one library solid as raw arrays for page.mjs: mesh, free matrix, load,
// interpolation to the corner unknowns, rigid-body modes. Engine functions only; the answer of the engine is written too.
// node prep.ts <sim> <hFactor> <out folder> [--dry] [--check] [--straight]: middle nodes of curved sides moved to the straight edge
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseYaml } from '../../../spec/src/index.ts';
import { defaultLibrary } from '../../../materials/src/node.ts';
import { prepareRun } from '../../../physics/src/index.ts';
import { solveElastic, elasticProblemFromContext, dMatrix, solidMask } from '../../../physics/src/elastic/index.ts';
import { solidConstraints, solidKernel, solidKernelWork, strainB } from '../../../physics/src/coupled/assemble.ts';
import { cellBlockPattern, cellBlockSlots, restrict } from '../../../physics/src/common/scalar.ts';
import { defaultRule, shapeTable, gatherX, physGrad, isAffineTet10 } from '../../../physics/src/common/lagrange.ts';
import { rigidBodyModes } from '../../../core/src/la/amg-sa.mjs';

const [sim, hf, out] = process.argv.slice(2) as [string, string, string];
const ROOT = new URL('../../../../', import.meta.url);
const spec = parseYaml(readFileSync(new URL(`sims/${sim}.yaml`, ROOT), 'utf8')).data as never;
let t = performance.now();
const lap = (s: string): void => { const n = performance.now(); console.log(`${s} ${(n - t).toFixed(0)} ms`); t = n; };
const ctx = await prepareRun({ spec, library: defaultLibrary(), hFactor: Number(hf), physicsId: 'solid' } as never) as any;
lap('mesh');
const m = ctx.mesh, conn: Int32Array = m.cells.conn, nn = m.nodes.length / 3, nc = conn.length / 10;
if (process.argv.includes('--dry')) { const X = new Float64Array(30); let c = 0; for (let e = 0; e < nc; e++) { gatherX(m.nodes, 3, conn, e, 10, X); if (!isAffineTet10(X)) c++; } console.log({ sim, hf, type: m.cells.type, nn, nc, unknowns: 3 * nn, curved: c, keys: Object.keys(ctx).join() }); process.exit(0); }
if (process.argv.includes('--straight')) for (let e = 0; e < nc; e++) [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]].forEach(([i, j], q) => { for (let d = 0; d < 3; d++) m.nodes[3 * conn[10 * e + 4 + q]! + d] = 0.5 * (m.nodes[3 * conn[10 * e + i!]! + d]! + m.nodes[3 * conn[10 * e + j!]! + d]!); });
// both sims are cooled uniformly by 100 K: the heat answer is 298.15 K everywhere, free of strain at 398.15 K (sim file);
// alpha per cell from the materials of the context, as the coupling does
const p = elasticProblemFromContext({ ...ctx, inputs: undefined }) as any;
if (!p.thermal) {
  const alpha = new Float64Array(nc), dom = m.entities.domains.map((d: any) => d.id);
  for (const mat of (ctx.spec.materials as any[])) { const { selectEntities } = await import('../../../physics/src/common/mesh.ts'); const ds = new Set(selectEntities(m.entities, 'domains', mat.select)); const r = ctx.materials[mat.id]; for (let e = 0; e < nc; e++) if (ds.has(m.cells.domain[e])) alpha[e] = r.alpha; }
  if (alpha.some((v) => !(v > 0))) throw new Error(`no thermal expansion for ${dom}`);
  p.thermal = { alpha, T: new Float64Array(nn).fill(298.15), Tref: 398.15 };
}
const mask = solidMask(p);
const pat = cellBlockPattern(m, 3), slots = cellBlockSlots(m, pat, 3), K = new Float64Array(pat.nnz), F = new Float64Array(3 * nn);
lap('pattern');
const tK = shapeTable('tet10', defaultRule('tet10', 2)), tF = shapeTable('tet10', defaultRule('tet10', 3));
const X = new Float64Array(30), G = new Float64Array(30), B = new Float64Array(180), N = new Float64Array(10), Ke = new Float64Array(900), kw = solidKernelWork(6, 30);
// per cell: 9 entries of the inverse Jacobian (reference to physical gradient), lambda det/24, mu det/24
const geo64 = new Float64Array(11 * nc); let curved = 0;
for (let e = 0; e < nc; e++) {
  if (!mask[e]) throw new Error('a cell without the solid');
  gatherX(m.nodes, 3, conn, e, 10, X);
  if (!isAffineTet10(X)) curved++;
  const D = dMatrix('3d', p.E[e], p.nu[e]);
  Ke.fill(0);
  for (let q = 0; q < tK.rule.n; q++) { const det = physGrad(tK, q, X, 3, G); strainB('3d', G, N, 0, 10, B); solidKernel(D, B, 6, 30, det * tK.rule.wts[q]!, Ke, kw); }
  for (let q = 0; q < tF.rule.n; q++) {
    const w = physGrad(tF, q, X, 3, G) * tF.rule.wts[q]!;
    let T = 0; for (let a = 0; a < 10; a++) T += tF.N[q * 10 + a]! * p.thermal.T[conn[10 * e + a]!];
    const s = (D[0]! + D[1]! + D[2]!) * p.thermal.alpha[e] * (T - p.thermal.Tref) * w;
    for (let a = 0; a < 10; a++) for (let d = 0; d < 3; d++) F[3 * conn[10 * e + a]! + d]! += G[3 * a + d]! * s;
  }
  // J[r][c] = x_r(c+1) - x_r(0); rows of its inverse
  const x = (i: number, d: number) => X[3 * i + d]! - X[d]!;
  const a = x(1, 0), b = x(2, 0), c = x(3, 0), d = x(1, 1), ee = x(2, 1), f = x(3, 1), g = x(1, 2), h = x(2, 2), k = x(3, 2);
  const dt = a * (ee * k - f * h) - b * (d * k - f * g) + c * (d * h - ee * g);
  const I = [ee * k - f * h, c * h - b * k, b * f - c * ee, f * g - d * k, a * k - c * g, c * d - a * f, d * h - ee * g, b * g - a * h, a * ee - b * d].map((v) => v / dt);
  for (let i = 0; i < 9; i++) geo64[11 * e + i] = I[i]!;
  geo64[11 * e + 9] = (D[1]! * dt) / 24; geo64[11 * e + 10] = (D[21]! * dt) / 24;
  const base = 900 * e;
  for (let i = 0; i < 30; i++) for (let j = 0; j < 30; j++) K[slots[base + i * 30 + j]!]! += i <= j ? Ke[30 * i + j]! : Ke[30 * j + i]!;
}
lap(`assembly (${curved} curved cells of ${nc})`);
const { fixed } = solidConstraints(m, '3d', p.bcs, new Map());
const R = restrict(pat, K, Uint8Array.from(fixed, (v: number) => (v ? 0 : 1))), n = R.pat.n, b = new Float64Array(n);
for (let i = 0; i < n; i++) b[i] = F[R.inv[i]!]!;
// interpolation from the corner unknowns, as in elasticPreconditioner
const E6 = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]], pa = new Int32Array(nn).fill(-1), pb = new Int32Array(nn).fill(-1), corner = new Uint8Array(nn);
for (let e = 0; e < nc; e++) { for (let a = 0; a < 4; a++) corner[conn[10 * e + a]!] = 1; E6.forEach(([i, j], q) => { const v = conn[10 * e + 4 + q]!; pa[v] = conn[10 * e + i!]!; pb[v] = conn[10 * e + j!]!; }); }
const ci = new Int32Array(3 * nn).fill(-1), cinv: number[] = [];
for (let v = 0; v < nn; v++) if (corner[v]) for (let d = 0; d < 3; d++) if (R.map[3 * v + d]! >= 0) { ci[3 * v + d] = cinv.length; cinv.push(3 * v + d); }
const pr = new Int32Array(n + 1), pc: number[] = [], pv: number[] = [];
for (let i = 0; i < n; i++) {
  const g = R.inv[i]!, v = Math.floor(g / 3), d = g % 3;
  if (corner[v]) { if (ci[g]! >= 0) { pc.push(ci[g]!); pv.push(1); } } else for (const j of [ci[3 * pa[v]! + d]!, ci[3 * pb[v]! + d]!].sort((x, y) => x - y)) if (j >= 0) { pc.push(j); pv.push(0.5); }
  pr[i + 1] = pc.length;
}
const rb = rigidBodyModes(Int32Array.from(cinv), m.nodes, 3);
mkdirSync(out, { recursive: true });
const files: Record<string, ArrayBufferView> = { conn, geo64, rowptr: R.pat.rowptr, colidx: R.pat.colidx, val: R.val, b, inv: R.inv, map: R.map, prow: pr, pcol: Int32Array.from(pc), pval: Float64Array.from(pv), nodeOf: rb.nodeOf, modes: rb.B, dN: tK.dN };
const meta: any = { sim, hf: Number(hf), nn, nc, n, nnz: R.pat.rowptr[n], ncoarse: cinv.length, nNodesC: rb.nNodes, curved, date: new Date().toISOString(), arrays: {} };
for (const [k, a] of Object.entries(files)) { meta.arrays[k] = { type: a.constructor.name, length: (a as any).length }; writeFileSync(`${out}/${k}.bin`, new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
lap('written');
if (process.argv.includes('--check')) {
  const s = await solveElastic({ ...p, solver: 'amg-pcg' }), u = new Float64Array(n); for (let i = 0; i < n; i++) u[i] = s.u[R.inv[i]!]!;
  let r2 = 0, b2 = 0; for (let i = 0; i < n; i++) { let q = b[i]!; for (let z = R.pat.rowptr[i]!; z < R.pat.rowptr[i + 1]!; z++) q -= R.val[z]! * u[R.pat.colidx[z]!]!; r2 += q * q; b2 += b[i]! ** 2; }
  meta.engine = { stats: s.stats, timing: s.timing, residualOnExport: Math.sqrt(r2 / b2) };
  lap('engine solve');
}
writeFileSync(`${out}/meta.json`, JSON.stringify(meta, null, 1)); console.log({ ...meta, arrays: undefined });
