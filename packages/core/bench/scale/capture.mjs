// SPDX-License-Identifier: GPL-3.0-or-later
// Takes the matrix that a model of sims/ hands to the sparse direct solver, with its right-hand side, the coordinates of
// its unknowns and the order in use, and writes it to one file (DevLog-100, job 0C). The engine source is not changed on
// disk: a loader hook adds a few lines in memory, and the run ends at the factor, which is never computed.
//   node packages/core/bench/scale/capture.mjs --sim folding-table-load --h 1 --out FILE [--nth 1] [--solver direct] [--values no] [--min 5000]
// --nth k: the k-th factor of the run. --values no: pattern and coordinates only. --min n: factors with fewer unknowns do not count (port modes). With node --expose-gc: bytes of all arrays alive when the factor starts. File format: see read.mjs.
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { writeMatrix } from './read.mjs';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..');
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const sim = arg('sim'), h = Number(arg('h', 1)), nth = Number(arg('nth', 1)), solver = arg('solver', null), out = arg('out'), values = arg('values', 'yes') !== 'no', min = Number(arg('min', 0));

const edit = (src, from, to, file) => { if (!src.includes(from)) throw new Error(`capture: ${file} has changed, "${from}" is not there`); return src.replace(from, to); };
registerHooks({
  load(url, ctx, next) {
    const r = next(url, ctx);
    const src = () => String(r.source ?? readFileSync(fileURLToPath(url), 'utf8'));
    if (url.endsWith('/core/src/la/sparse.mjs')) {
      let s = edit(src(), 'const sym = symbolic(pat, opts);', 'globalThis.__amp?.pattern(pat, opts); const sym = symbolic(pat, opts); globalThis.__amp?.analysed(pat, opts, sym);', url);
      s = edit(s, 'this.num = factorNumeric(this.sym, values, this.num', 'globalThis.__amp?.factor(this.sym, values, null); this.num = factorNumeric(this.sym, values, this.num', url);
      s = edit(s, "if (!this.ok) throw new Error('SparseCholesky: solve without", "globalThis.__amp?.rhs(b); if (!this.ok) throw new Error('SparseCholesky: solve without", url);
      return { ...r, source: s };
    }
    if (url.endsWith('/em3d/order.ts')) return { ...r, source: edit(src(), 'const n = pat.n, out', 'globalThis.__amp?.cells(pat, cells, dofs, k, centre); const n = pat.n, out', url) };
    if (url.endsWith('/elastic/index.ts')) return { ...r, source: edit(src(), 'const S = new SpdSolver(R.pat', 'globalThis.__amp?.nodes(R.pat, m, (i) => Math.floor(R.inv[i]! / dim), dim); const S = new SpdSolver(R.pat', url) };
    if (url.endsWith('/heat/index.ts')) return { ...r, source: edit(src(), 'if (!c.s) c.s = new SpdSolver(R.pat, kind);', 'if (!c.s) { globalThis.__amp?.nodes(R.pat, m, (i) => R.inv[i]!, 1); c.s = new SpdSolver(R.pat, kind); }', url) };
    if (url.endsWith('/coupled/piezo.ts')) return { ...r, source: edit(src(), 'const R = restrict(pat, K, free);', 'const R = restrict(pat, K, free); if (globalThis.__amp) { const own = new Int32Array(pat.n).fill(-1); for (let q = 0; q < map.length; q++) if (map[q]! >= 0 && own[map[q]!]! < 0) own[map[q]!] = Math.floor(q / nComp); globalThis.__amp.nodes(R.pat, m, (i) => own[R.inv[i]!]!, nComp); }', url) };
    if (url.endsWith('/wave2d/kernel.ts')) return { ...r, source: edit(src(), 'this.pat = mergePattern(base, blocks);', 'this.pat = mergePattern(base, blocks); globalThis.__amp?.nodes(this.pat, mesh, (i) => i, 1);', url) };
    if (url.endsWith('/modes/vector-mode.mjs')) return { ...r, source: edit(src(), 'const pat = buildPattern(mesh, dof);', 'const pat = buildPattern(mesh, dof); globalThis.__amp?.xy(pat.pat, dof.x, dof.y);', url) };
    return r;
  },
});

const mods = (p) => import(pathToFileURL(join(REPO, p)).href);
const { ComplexSupernodalLDLT, SupernodalLDLT } = await mods('packages/core/src/la/ldlt.mjs');
const { BlockedComplexLDLT } = await mods('packages/core/src/la/ldlt-blocked.mjs');
const { parseYaml } = await mods('packages/spec/src/index.ts');
const phys = await mods('packages/physics/src/index.ts');

const coord = new Map(); let alive = null; let last = null, count = 0, got = null;
const pats = new Map();
class Done extends Error {}
const finish = (b, bi) => {
  const { pat, sym, re, im, perm } = got, xyz = coord.get(pat) ?? coord.get(`${pat.n}:${pat.rowptr[pat.n]}`);
  let big = 0; if (re) for (const v of re) big = Math.max(big, Math.abs(v));
  if (re) for (let i = 0; i < pat.n; i += 97) for (let p = pat.rowptr[i]; p < pat.rowptr[i + 1]; p++) { let q = pat.rowptr[pat.colidx[p]]; while (pat.colidx[q] !== i) q++; if (Math.abs(re[p] - re[q]) > 1e-6 * (Math.abs(re[p]) + Math.abs(re[q])) + 1e-9 * big) { console.error('capture: the values do not belong to this pattern (coarse part of an iterative solver?)'); process.exit(1); } }
  const meta = { sim, h, nth, n: pat.n, nnz: pat.rowptr[pat.n], complex: !!im, kind: got.kind, blockSize: xyz?.bs ?? 1, ownOrder: perm ? 'given' : got.ordering, date: new Date().toLocaleDateString('sv-SE') };
  writeMatrix(out, meta, { rowptr: pat.rowptr, colidx: pat.colidx, ...(values && re ? { re, ...(im ? { im } : {}) } : {}), ...(b && values ? { b: Float64Array.from(b.subarray(0, pat.n)) } : {}), ...(bi && values ? { bi: Float64Array.from(bi.subarray(0, pat.n)) } : {}), ...(xyz ? { xyz: xyz.a } : {}), perm: perm ?? sym.perm });
  console.log(JSON.stringify({ ...meta, nnzL: sym.nnzL, stored: sym.nnzLStored, GB64: +((8 * (im ? 2 : 1) * sym.nnzLStored) / 1e9).toFixed(3), flops: sym.flops, maxFront: sym.maxFront, coords: !!xyz, rhs: !!b, ...(alive ? { arraysAtFactorMB: Math.round(alive.arrayBuffers / 1e6), heapAtFactorMB: Math.round(alive.heapUsed / 1e6) } : {}), timing: sym.timing }));
  process.exit(0);
};
const put = (pat, a, bs) => { const o = { a, bs }; coord.set(pat, o); coord.set(`${pat.n}:${pat.rowptr[pat.n]}`, o); };
globalThis.__amp = {
  pattern() {},
  analysed(pat, opts, sym) { pats.set(sym, { pat, perm: opts.perm ?? null, ordering: opts.ordering ?? 'amd' }); if (process.argv.includes('--list')) console.error(`analysis n ${pat.n} nnz ${pat.nnz} stored ${sym.nnzLStored}`); },
  nodes(pat, m, node, bs) { const d = m.nodes.length / (m.nNodes ?? 0) || m.dim, dd = m.dim ?? d, a = new Float32Array(3 * pat.n); let s = 0; for (const v of m.nodes) s = Math.max(s, Math.abs(v)); for (let i = 0; i < pat.n; i++) { const v = node(i); for (let k = 0; k < dd; k++) a[3 * i + k] = m.nodes[dd * v + k] / s; } put(pat, a, bs); },
  xy(pat, x, y) { const a = new Float32Array(3 * pat.n); let s = 0; for (let i = 0; i < pat.n; i++) s = Math.max(s, Math.abs(x[i]), Math.abs(y[i])); for (let i = 0; i < pat.n; i++) { a[3 * i] = x[i] / s; a[3 * i + 1] = y[i] / s; } put(pat, a, 1); },
  cells(pat, cells, dofs, k, centre) { const a = new Float64Array(3 * pat.n), c = new Int32Array(pat.n); let s = 0; for (const v of centre) s = Math.max(s, Math.abs(v)); for (const t of cells) for (let i = 0; i < k; i++) { const d = dofs[k * t + i]; if (d < 0) continue; c[d]++; for (let q = 0; q < 3; q++) a[3 * d + q] += centre[3 * t + q] / s; } put(pat, Float32Array.from(a, (v, i) => v / c[Math.floor(i / 3)]), 1); },
  factor(sym, re, im) { if (!im) this.take(sym, re, null, 'cholesky'); },
  take(sym, re, im, kind) { if (sym.n >= min && globalThis.gc) { gc(); alive = process.memoryUsage(); } if (sym.n < min || ++count < nth) return false; got = { ...pats.get(sym), sym, re: Float64Array.from(re), im: im && Float64Array.from(im), kind }; if (!values) finish(null, null); return true; },
  rhs(b, bi) { if (got) finish(b, bi); },
};
for (const C of [SupernodalLDLT, ComplexSupernodalLDLT, BlockedComplexLDLT]) {
  const own = C.prototype.factor, real = C === SupernodalLDLT;
  C.prototype.factor = function (...a) {
    if (!got && globalThis.__amp.take(this.sym, a[0], real ? null : a[1], 'ldlt')) { const n = this.sym.n; this.ok = true; return { ok: true, nPerturbed: 0, nNeg: 0, ms: 0, n }; }
    return own.apply(this, a);
  };
}
for (const C of [SupernodalLDLT, ComplexSupernodalLDLT]) for (const name of ['solve', 'solveMany', 'solveRefined']) {
  const own = C.prototype[name]; if (!own) continue;
  C.prototype[name] = function (...a) { const i = name === 'solveRefined' ? (C === SupernodalLDLT ? 2 : 3) : 0; if (got) finish(a[i], C === SupernodalLDLT ? null : a[i + 1]); return own.apply(this, a); };
}
// a Cholesky factor: pretend it exists, the solve comes next
{
  const { SparseCholesky } = await mods('packages/core/src/la/sparse.mjs'), own = SparseCholesky.prototype.factor, many = SparseCholesky.prototype.solveMany;
  SparseCholesky.prototype.factor = function (v) { if (globalThis.__amp.take(this.sym, v, null, 'cholesky')) { this.ok = true; globalThis.__amp.factor = () => {}; return true; } const f = globalThis.__amp.factor; globalThis.__amp.factor = () => {}; try { return own.call(this, v); } finally { globalThis.__amp.factor = f; } };
  SparseCholesky.prototype.solveMany = function (bs, o) { if (got) finish(bs[0], null); return many.call(this, bs, o); };
}

const spec = parseYaml(readFileSync(join(REPO, 'sims', `${sim}.yaml`), 'utf8')).data;
if (solver) for (const p of spec.physics ?? []) if (p.type === 'emw') p.settings = { ...(p.settings ?? {}), solver };
(await mods('packages/physics/src/em3d/solver.ts')).DRIVEN_LIMITS.factorBytes = 1e12;
const ctx = await phys.prepareRun({ spec, hFactor: h, ...(arg('physics') ? { physicsId: arg('physics') } : {}) });
if (solver) ctx.study.settings = { ...(ctx.study.settings ?? {}), solver };
try { await phys.runStudy(ctx, {}); } catch (e) { console.error(`capture: ${e.stack}`); process.exit(1); }
console.error('capture: the run ended without a factor of the sparse solver'); process.exit(1);
