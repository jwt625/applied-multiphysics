// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): edge elements of order 2 on the mesh of a library model of driven 3D waves, as raw arrays:
// unknowns per cell, metrics, tables at the integration points and the assembled matrix S - k0^2 eps M to check against.
// Product study only: curved sides are straightened, no conditions, eps = 1 in the first domain and 4 - 0.4j in the others.
// node prep-em.ts <sim> <hFactor> <out folder> <GHz> [--dry]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { parseYaml } from '../../../spec/src/index.ts';
import { defaultLibrary } from '../../../materials/src/node.ts';
import { prepareRun } from '../../../physics/src/index.ts';
import { toHcurlMesh } from '../../../physics/src/em3d/base.ts';
import { tetGrads } from '../../../physics/src/em3d/index.ts';
import { symTetRule } from '../../../physics/src/common/quad.ts';
import { ndBasis, curlOf, evalVector, pairIndex, tetMatricesP } from '../../../core/src/fem/hcurl.mjs';
import { buildSpace } from '../../../core/src/fem/space.mjs';
import { buildElementPattern, elementSlots } from '../../../core/src/la/sparse.mjs';

const [sim, hf, out, ghz] = process.argv.slice(2) as [string, string, string, string];
const spec = parseYaml(readFileSync(new URL(`../../../../sims/${sim}.yaml`, import.meta.url), 'utf8')).data as never;
const ctx = await prepareRun({ spec, library: defaultLibrary(), hFactor: Number(hf) } as never) as any, mesh = ctx.mesh;
const hm = toHcurlMesh(mesh), sp = buildSpace(hm as never, 2) as any, nT = hm.nTets, n = sp.nDof, dofs: Int32Array = sp.tetDofs;
console.log({ sim, hf, cells: nT, unknowns: n, curved: hm.curved.reduce((a: number, b: number) => a + b, 0) });
if (process.argv.includes('--dry')) process.exit(0);
// lengths in units of the mean edge, so that all numbers stay near 1 in 32 bit
let edge = 0; for (let e = 0; e < hm.nEdges; e++) { const a = 3 * hm.edges[2 * e]!, b = 3 * hm.edges[2 * e + 1]!; edge += Math.hypot(hm.nodes[a]! - hm.nodes[b]!, hm.nodes[a + 1]! - hm.nodes[b + 1]!, hm.nodes[a + 2]! - hm.nodes[b + 2]!) / hm.nEdges; }
const k0 = (2 * Math.PI * Number(ghz) * 1e9 / 299792458) * edge, X = Float64Array.from(hm.nodes, (v) => v / edge);
const Bs = ndBasis(2, 4) as any[], gRef = Float64Array.from([-1, -1, -1, 1, 0, 0, 0, 1, 0, 0, 0, 1]);
const table = (deg: number, curl: boolean) => {
  const r = symTetRule(deg)!, T = new Float64Array(r.n * 60), o = new Float64Array(3), { pairs } = pairIndex(4) as any;
  const cr = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!], G = (i: number) => Array.from(gRef.subarray(3 * i, 3 * i + 3)), P = pairs.map(([k, m]: number[]) => cr(G(k!), G(m!)));
  for (let q = 0; q < r.n; q++) {
    const [x, y, z] = [r.pts[3 * q]!, r.pts[3 * q + 1]!, r.pts[3 * q + 2]!], l = [1 - x - y - z, x, y, z], w = Math.sqrt(r.wts[q]!);
    for (let a = 0; a < 20; a++) {
      if (!curl) evalVector(Bs[a], l as never, gRef, 3, o); else { o.fill(0); for (const [c, al, p] of curlOf(Bs[a], 4) as any[]) { let v = c; al.forEach((e: number, i: number) => { if (e) v *= l[i]! ** e; }); for (let d = 0; d < 3; d++) o[d]! += v * P[p][d]; } }
      for (let d = 0; d < 3; d++) T[3 * (20 * q + a) + d] = o[d]! * w;
    }
  }
  return T;
};
const mass = table(4, false), curl = table(2, true), met = new Float64Array(14 * nT);
const pat = buildElementPattern(n, dofs, 20) as any, slots = elementSlots(pat, dofs, 20) as Int32Array, re = new Float64Array(pat.nnz), im = new Float64Array(pat.nnz);
const g = new Float64Array(12), P = new Float64Array(12), M = [0, 1, 2, 3].map(() => new Float64Array(400)), work = {};
for (let t = 0; t < nT; t++) {
  for (let a = 0; a < 4; a++) for (let d = 0; d < 3; d++) P[3 * a + d] = X[3 * hm.tets[4 * t + a]! + d]!;
  const V = tetGrads(P, g), two = mesh.cells.domain[t] > 0, er = two ? 4 : 1, ei = two ? -0.4 : 0;
  tetMatricesP(2, g, V, { re: [1, 1, 1], im: [0, 0, 0] } as never, { re: [er, er, er], im: [ei, ei, ei] } as never, M[0]!, M[1]!, M[2]!, M[3]!, work);
  for (let i = 0; i < 400; i++) { const s = slots[400 * t + i]!; re[s]! += M[0]![i]! - k0 * k0 * M[2]![i]!; im[s]! += M[1]![i]! - k0 * k0 * M[3]![i]!; }
  const J = [0, 1, 2].map((c) => [0, 1, 2].map((d) => P[3 * (c + 1) + d]! - P[d]!)), det = 6 * Math.abs(V), dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!, gr = (i: number) => Array.from(g.subarray(3 * i + 3, 3 * i + 6)), o = 14 * t;
  [[0, 0], [0, 1], [0, 2], [1, 1], [1, 2], [2, 2]].forEach(([a, b], k) => { met[o + k] = dot(J[a!]!, J[b!]!) / det; met[o + 6 + k] = dot(gr(a!), gr(b!)) * det * k0 * k0; });
  met[o + 12] = er; met[o + 13] = ei;
}
mkdirSync(out, { recursive: true });
const files: Record<string, any> = { dofs: Int32Array.from(dofs), met, mass, curl, rowptr: pat.rowptr, colidx: pat.colidx, re, im }, meta: any = { sim, hf: Number(hf), ghz: Number(ghz), n, nc: nT, nnz: pat.nnz ?? pat.rowptr[n], date: new Date().toISOString(), arrays: {} };
for (const [k, a] of Object.entries(files)) { meta.arrays[k] = { type: a.constructor.name, length: a.length }; writeFileSync(`${out}/${k}.bin`, new Uint8Array(a.buffer, a.byteOffset, a.byteLength)); }
writeFileSync(`${out}/meta.json`, JSON.stringify(meta, null, 1)); console.log({ ...meta, arrays: undefined });
