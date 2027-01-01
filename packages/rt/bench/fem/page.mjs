// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): the measurements. Called by run.ts as window.task(name, options); each returns plain data.
import { Gpu, denseWgsl, denseComplexWgsl, frontSteps, solidOperator, edgeOperator, Rows, chebyshev, dot, scalarOp, vecOp, binding as B, denseVec } from './gpu-fem.mjs';
import { denseUpdate } from './wasm-dense.mjs';
import { realFrontKernel, releaseRealFrontKernel } from '/packages/core/src/la/wasm/front-real.mjs';
import { makeCsrKernels } from '/packages/core/src/la/wasm/csr.mjs';
import { buildAMGSA, buildTwoLevel } from '/packages/core/src/la/amg-sa.mjs?open';
import { makeFactor } from '/packages/core/src/la/ldlt-select.mjs';
import { analyze, buildElementPattern } from '/packages/core/src/la/sparse.mjs';

const now = () => performance.now();
const stat = (a) => { const s = [...a].sort((x, y) => x - y); return { median: s[s.length >> 1], min: s[0], max: s[s.length - 1], runs: s.length }; };
let G = null, info = null;
async function gpu() {
  if (G) return G;
  const ad = await navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' }); if (!ad) throw new Error('no adapter');
  const L = ad.limits, need = {}; for (const k of ['maxBufferSize', 'maxStorageBufferBindingSize', 'maxStorageBuffersPerShaderStage']) need[k] = L[k];
  const d = await ad.requestDevice({ requiredLimits: need });
  const i = ad.info; info = { vendor: i.vendor, architecture: i.architecture, device: i.device, description: i.description, fallback: i.isFallbackAdapter ?? ad.isFallbackAdapter ?? null, subgroups: [i.subgroupMinSize, i.subgroupMaxSize], features: [...ad.features].sort(), limits: Object.fromEntries(['maxBufferSize', 'maxStorageBufferBindingSize', 'maxStorageBuffersPerShaderStage', 'maxComputeWorkgroupStorageSize', 'maxComputeInvocationsPerWorkgroup', 'maxComputeWorkgroupsPerDimension'].map((k) => [k, L[k]])), isolated: crossOriginIsolated, agent: navigator.userAgent };
  return (G = new Gpu(d));
}
/** time of a GPU submission that is fenced; warms up, then `runs` samples of `inner` submissions */
async function timeGpu(ops, runs = 7, inner = 1) {
  G.submit(ops()); await G.done(); G.check('gpu');
  const t = []; for (let r = 0; r < runs; r++) { const t0 = now(); for (let q = 0; q < inner; q++) G.submit(ops()); await G.done(); t.push((now() - t0) / inner); }
  return stat(t);
}
const timeCpu = (f, runs = 5) => { f(); const t = []; for (let r = 0; r < runs; r++) { const t0 = now(); f(); t.push(now() - t0); } return stat(t); };

const T = {};
T.info = async () => { await gpu(); const d = await (await navigator.gpu.requestAdapter()).requestDevice(), least = Object.fromEntries(Object.keys(info.limits).map((k) => [k, d.limits[k]])); d.destroy(); return { ...info, limitsWithoutAsking: least }; };

// ------------------------------------------------------------------------------------------------ transfers
T.transfer = async ({ sizes = [4, 64 * 1024, 2 ** 20, 2 ** 24, 2 ** 26], runs = 15 } = {}) => {
  await gpu(); const out = [];
  for (const s of sizes) {
    const src = new Float32Array(s / 4).fill(1), b = G.buf(s), rd = G.d.createBuffer({ size: Math.max(16, s), usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), up = [], down = [], dst = new Float32Array(s / 4);
    for (let r = 0; r < runs + 2; r++) {
      let t0 = now(); G.d.queue.writeBuffer(b, 0, src); await G.done(); up.push(now() - t0);
      t0 = now(); const e = G.d.createCommandEncoder(); e.copyBufferToBuffer(b, 0, rd, 0, s); G.d.queue.submit([e.finish()]); await rd.mapAsync(GPUMapMode.READ); dst.set(new Float32Array(rd.getMappedRange(), 0, s / 4)); rd.unmap(); down.push(now() - t0);
    }
    out.push({ bytes: s, upMs: stat(up.slice(2)), downMs: stat(down.slice(2)) }); rd.destroy(); G.free(b);
  }
  return out;
};

// ------------------------------------------------------------------------------------------------ dense update
T.denseGpu = async ({ fronts = [256, 512, 1024, 2048, 4096], runs = 7 } = {}) => {
  await gpu(); const out = [];
  for (const m of fronts) for (const cx of [false, true]) {
    const n = m / 2, k = m / 2, c = cx ? 2 : 1, F = G.buf(4 * n * n * c), L = G.buf(4 * n * k * c), W = G.buf(4 * n * k * c);
    const a = new Float32Array(n * k * c); for (let i = 0; i < a.length; i++) a[i] = ((i * 7919) % 101) / 101 - 0.5;
    G.d.queue.writeBuffer(L, 0, a); G.d.queue.writeBuffer(W, 0, a);
    // no submission above about 30 ms: strips of columns
    const gmadd = (n * n * k * (cx ? 4 : 1)) / 2 / 1e9, strips = Math.max(1, Math.ceil(gmadd / 10)), tj = cx ? 4 : 8, cols = n / tj, per = Math.ceil(cols / strips / 8) * 8, batches = [];
    for (let x0 = 0; x0 < cols; x0 += per) { const u = G.uni(new Uint32Array([n / 4, k, cx ? 0 : 0, n / 4, x0, (n * n) / 4, (n * k) / 4, 0])); batches.push([G.op(cx ? denseComplexWgsl : denseWgsl(2, 2), [F, L, W, u], Math.ceil(n / 64), Math.min(per, cols - x0) / 8)]); }
    const t = []; let longest = 0;
    for (let r = 0; r < runs + 1; r++) { const t0 = now(); for (const b of batches) G.submit(b); await G.done(); if (r) t.push(now() - t0); }
    { const t0 = now(); G.submit(batches[0]); await G.done(); longest = now() - t0; }
    // one front with transfers: L up, product, lower triangle of the product down and subtracted from the 64 bit front
    const rd = G.d.createBuffer({ size: 4 * n * n * c, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), A64 = new Float64Array(n * n * c), L64 = Float64Array.from(a), tt = [];
    for (let r = 0; r < Math.min(runs, 5) + 1; r++) {
      const t0 = now(); const l = Float32Array.from(L64); G.d.queue.writeBuffer(L, 0, l); G.d.queue.writeBuffer(W, 0, l);
      batches.forEach((b, i) => G.submit(b, i === batches.length - 1 ? (e) => e.copyBufferToBuffer(F, 0, rd, 0, rd.size) : undefined));
      await rd.mapAsync(GPUMapMode.READ); const f = new Float32Array(rd.getMappedRange());
      for (let p = 0; p < c; p++) for (let j = 0; j < n; j++) { const o = p * n * n + j * n; for (let i = j; i < n; i++) A64[o + i] += f[o + i]; }
      rd.unmap(); if (r) tt.push(now() - t0);
    }
    G.check('dense'); rd.destroy(); G.freeAll();
    const flop = n * n * k * (cx ? 4 : 1); // lower half, one multiply and one add
    const s = stat(t), w = stat(tt); out.push({ front: m, n, k, complex: cx, gflop: flop / 1e9, residentMs: s, residentGFs: flop / 1e6 / s.median, withTransfersMs: w, withTransfersGFs: flop / 1e6 / w.median, strips: batches.length, firstSubmissionMs: longest });
  }
  return out;
};
T.denseTiles = async ({ n = 1024, k = 512 } = {}) => {
  await gpu(); const out = [], F = G.buf(4 * n * n), L = G.buf(4 * n * k), W = G.buf(4 * n * k);
  for (const [ti, tj] of [[1, 1], [2, 1], [2, 2], [4, 1], [4, 2]]) { const u = G.uni(new Uint32Array([n / 4, k, 0, n / 4, 0, 0, 0, 0])), ops = [G.op(denseWgsl(ti, tj), [F, L, W, u], Math.ceil(n / 4 / ti / 8), Math.ceil(n / 4 / tj / 8))], t = await timeGpu(() => ops); out.push({ tile: [4 * ti, 4 * tj], ms: t, GFs: (n * n * k) / 1e6 / t.median }); }
  G.freeAll(); return out;
};
T.denseCpu = async ({ fronts = [256, 512, 1024, 2048], runs = 3 } = {}) => {
  const out = [];
  for (const m of fronts) {
    const n = Math.floor(m / 2 / 12) * 12, k = m / 2, r = { front: m, n, k };
    for (const [name, o] of [['f64', { f32: false }], ['f32', { f32: true }], ['f64fma', { f32: false, fma: true }], ['f32fma', { f32: true, fma: true }]]) {
      try { const K = denseUpdate(n, k, o); for (let i = 0; i < 2 * n * k; i++) K.H[K.oA + i] = ((i * 7919) % 101) / 101 - 0.5; const t = timeCpu(K.run, runs); r[name] = { ms: t, GFs: (n * n * k) / 1e6 / t.median }; } catch (e) { r[name] = String(e.message); }
    }
    // today: real kernel of the engine on the same trailing block (the calls of RealFront.front after the panel)
    const K = realFrontKernel(m), H = K.H, nc = m / 2; for (let i = 0; i < m * m; i++) H[i] = ((i * 7919) % 101) / 1e4;
    const wt = (t, c) => H[t + c * m], ng = nc >> 2;
    const t = timeCpu(() => { for (let j = nc; j + 3 < m; j += 4) { K._pack4(j, ng, m, wt); K._heads(j, ng, nc, nc, m, wt); K.ex.g4(0, K.wIdx * 8, m, j, j + 3, ng); } }, runs);
    r.engineReal = { ms: t, GFs: (nc * nc * nc) / 1e6 / t.median }; releaseRealFrontKernel();
    out.push(r);
  }
  // today, complex: whole LDL^T of a full matrix (one front)
  for (const m of [512, 1024]) {
    const rowptr = Int32Array.from({ length: m + 1 }, (_, i) => i * m), colidx = new Int32Array(m * m), re = new Float64Array(m * m), im = new Float64Array(m * m);
    for (let i = 0; i < m; i++) for (let j = 0; j < m; j++) { colidx[i * m + j] = j; re[i * m + j] = Math.exp(-Math.abs(i - j) / 50) + (i === j ? 1 : 0); im[i * m + j] = i === j ? 0.1 : 0; }
    const f = makeFactor('wasm', analyze({ n: m, rowptr, colidx, nnz: m * m })), t = timeCpu(() => f.factor(re, im), runs); out.push({ front: m, engineComplexFactor: { ms: t, GFs: (4 * m ** 3) / 3 / 1e6 / t.median } });
  }
  return out;
};

// ------------------------------------------------------------------------------------------------ front that stays on the GPU
T.front = async ({ fronts = [256, 512, 1024, 2048, 4096], runs = 5, cpu = true } = {}) => {
  await gpu(); const out = [];
  for (const m of fronts) for (const nc of [m / 2, m]) {
    const A = new Float32Array(m * m); for (let j = 0; j < m; j++) for (let i = j; i < m; i++) A[i + j * m] = Math.exp(-(i - j) / 50) + (i === j ? 1 : 0);
    const F = G.buf(A), A0 = G.buf(A), { ops } = frontSteps(G, F, m, nc), per = m >= 4096 ? 24 : m >= 2048 ? 96 : 1e9, t = []; let sub = 0;
    for (let r = 0; r < runs + 1; r++) {
      const e = G.d.createCommandEncoder(); e.copyBufferToBuffer(A0, 0, F, 0, F.size); G.d.queue.submit([e.finish()]); await G.done();
      const t0 = now(); for (let i = 0; i < ops.length; i += per) G.submit(ops.slice(i, i + per)); await G.done(); if (r) t.push(now() - t0);
      if (!r) { const e2 = G.d.createCommandEncoder(); e2.copyBufferToBuffer(A0, 0, F, 0, F.size); G.d.queue.submit([e2.finish()]); await G.done(); const t1 = now(); G.submit(ops.slice(0, per)); await G.done(); sub = now() - t1; }
    }
    G.check('front');
    const s = m - nc, flop = (m ** 3 - s ** 3) / 3, s0 = stat(t), row = { front: m, pivots: nc, gflop: flop / 1e9, ms: s0, GFs: flop / 1e6 / s0.median, firstSubmissionMs: sub };
    if (m <= 512 && nc === m) { // product of the factors against the matrix, in 64 bit
      const f = await G.read(F); let worst = 0; for (let i = 0; i < m; i += 7) for (let j = 0; j <= i; j += 5) { let v = 0; for (let c = 0; c <= j; c++) v += (c === i ? 1 : f[i + c * m]) * f[c * (m + 1)] * (c === j ? 1 : f[j + c * m]); worst = Math.max(worst, Math.abs(v - A[i + j * m])); } row.worstEntryError = worst;
    }
    if (cpu && m <= 2048) { const K = realFrontKernel(m), tc = []; for (let r = 0; r < 3; r++) { for (let i = 0; i < m * m; i++) K.H[i] = A[i]; const D = new Float64Array(m), t0 = now(); K.front(m, nc, 1, D, 0, 0, { nNeg: 0, nPert: 0 }); tc.push(now() - t0); } row.engineMs = stat(tc); row.engineGFs = flop / 1e6 / row.engineMs.median; releaseRealFrontKernel(); }
    G.freeAll(); out.push(row);
  }
  return out;
};

// ------------------------------------------------------------------------------------------------ solid
const cache = new Map();
async function solid(name) {
  if (cache.has(name)) return cache.get(name);
  const meta = await (await fetch(`/data/${name}/meta.json`)).json(), M = { ...meta, name };
  for (const [k, a] of Object.entries(meta.arrays)) M[k] = new globalThis[a.type](await (await fetch(`/data/${name}/${k}.bin`)).arrayBuffer());
  M.A = { n: M.n, rowptr: M.rowptr, colidx: M.colidx, val: M.val }; M.P = { n: M.n, m: M.ncoarse, rowptr: M.prow, colidx: M.pcol, val: M.pval }; M.geo = M.geo64;
  M.blocks = () => {
    const { nn, map, inv } = M, ptr = new Uint32Array(nn + 1), mark = new Int32Array(nn).fill(-1); let z = 0;
    const each = (i, f) => { for (let d = 0; d < 3; d++) { const r = map[3 * i + d]; if (r >= 0) for (let q = M.rowptr[r]; q < M.rowptr[r + 1]; q++) f(d, inv[M.colidx[q]], M.val[q]); } };
    for (let i = 0; i < nn; i++) { each(i, (_, g) => { const j = (g / 3) | 0; if (mark[j] !== i) { mark[j] = i; z++; } }); ptr[i + 1] = z; }
    const col = new Uint32Array(z), val = new Float32Array(9 * z), at = new Int32Array(nn); mark.fill(-1); z = 0;
    for (let i = 0; i < nn; i++) each(i, (d, g, v) => { const j = (g / 3) | 0; if (mark[j] !== i) { mark[j] = i; at[j] = z; col[z++] = j; } val[9 * at[j] + 3 * (g % 3) + d] = v; });
    return { ptr, col, val };
  };
  cache.set(name, M); return M;
}
const EDGE = [[0, 4, 6, 7], [4, 0, 5, 8], [6, 5, 0, 9], [7, 8, 9, 0]];
/** 64 bit matrix-free on the CPU in plain JavaScript, full numbering; y = A x. With `worst`: largest stress entry of x instead */
function cells64(M, x, y, wantStress) {
  const { conn, geo64: g, nc } = M, H = new Float64Array(36), S = new Float64Array(36), u = new Float64Array(30), f = new Float64Array(30); let worst = 0; if (y) y.fill(0);
  for (let e = 0; e < nc; e++) {
    const o = 11 * e, la = g[o + 9], mu = g[o + 10]; for (let a = 0; a < 10; a++) { const i = 3 * conn[10 * e + a]; u[3 * a] = x[i]; u[3 * a + 1] = x[i + 1]; u[3 * a + 2] = x[i + 2]; }
    for (let v = 0; v < 4; v++) { for (let c = 0; c < 3; c++) { const D = (j) => (j === v ? 3 * u[3 * j + c] : 4 * u[3 * EDGE[v][j] + c] - u[3 * j + c]), z = D(0), a = D(1) - z, b = D(2) - z, d = D(3) - z; for (let r = 0; r < 3; r++) H[9 * v + 3 * c + r] = a * g[o + r] + b * g[o + 3 + r] + d * g[o + 6 + r]; }
      const h = 9 * v, tr = la * (H[h] + H[h + 4] + H[h + 8]); for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) S[h + 3 * c + r] = mu * (H[h + 3 * c + r] + H[h + 3 * r + c]) + (c === r ? tr : 0); }
    if (wantStress) { const det24 = mu / wantStress(e); for (let i = 0; i < 36; i++) worst = Math.max(worst, Math.abs(S[i] / det24)); continue; }
    f.fill(0);
    for (let c = 0; c < 3; c++) for (let v = 0; v < 4; v++) { let z = 0; for (let k = 0; k < 3; k++) { let t = 0; for (let r = 0; r < 3; r++) { const q = 3 * c + r; t += 0.2 * (S[9 * v + q] + S[q] + S[9 + q] + S[18 + q] + S[27 + q]) * g[o + 3 * k + r]; } z -= t; const j = k + 1; if (j === v) f[3 * j + c] += 3 * t; else { f[3 * EDGE[v][j] + c] += 4 * t; f[3 * j + c] -= t; } } if (v === 0) f[c] += 3 * z; else { f[3 * EDGE[v][0] + c] += 4 * z; f[c] -= z; } }
    for (let a = 0; a < 10; a++) { const i = 3 * conn[10 * e + a]; y[i] += f[3 * a]; y[i + 1] += f[3 * a + 1]; y[i + 2] += f[3 * a + 2]; }
  }
  return worst;
}
const dets = (M) => (e) => { const g = M.geo64, o = 11 * e; // 24 / det from the inverse Jacobian
  return 24 * Math.abs(g[o] * (g[o + 4] * g[o + 8] - g[o + 5] * g[o + 7]) - g[o + 1] * (g[o + 3] * g[o + 8] - g[o + 5] * g[o + 6]) + g[o + 2] * (g[o + 3] * g[o + 7] - g[o + 4] * g[o + 6])); };
const toFull = (M, x) => { const y = new Float64Array(3 * M.nn); for (let i = 0; i < M.n; i++) y[M.inv[i]] = x[i]; return y; };
const relDiff = (a, b) => { let d = 0, s = 0; for (let i = 0; i < a.length; i++) { d += (a[i] - b[i]) ** 2; s += b[i] ** 2; } return Math.sqrt(d / s); };

T.product = async ({ name = 'plate50', runs = 7, inner = 20 } = {}) => {
  await gpu(); const M = await solid(name), N = 3 * M.nn, x = new Float64Array(M.n).map((_, i) => Math.sin(1 + i * 0.37)), y = new Float64Array(M.n), out = { name, n: M.n, nn: M.nn, cells: M.nc, nnz: M.nnz };
  const K = makeCsrKernels(M.A, M.val); out.wasm = { ms: timeCpu(() => K.spmv(x, y), runs), bytesPerUnknown: (12 * M.nnz + 4 * M.n) / M.n };
  { const t = timeCpu(() => { const { rowptr, colidx, val } = M; for (let i = 0; i < M.n; i++) { let s = 0; for (let q = rowptr[i]; q < rowptr[i + 1]; q++) s += val[q] * x[colidx[q]]; y[i] = s; } }, runs); out.js = { ms: t }; }
  const xf = toFull(M, x), yf = toFull(M, y), y2 = new Float64Array(N), fixed = M.map; out.cells64js = { ms: timeCpu(() => cells64(M, xf, y2), 3) };
  for (let i = 0; i < N; i++) if (fixed[i] < 0) y2[i] = 0; out.cells64js.error = relDiff(y2, yf);
  const X = G.buf(Float32Array.from(xf)), Y = G.buf(4 * N);
  for (const kind of ['blocks', 'gather', 'colors']) {
    const t0 = now(), O = solidOperator(G, M, kind), setup = now() - t0, ops = O.make(X, Y); const t = await timeGpu(() => ops, runs, kind === 'colors' ? 4 : inner);
    const g = await G.read(Y, 4 * N); for (let i = 0; i < N; i++) if (fixed[i] < 0) g[i] = 0; G.check(kind);
    out[kind] = { ms: t, bytesPerUnknown: O.bytes / M.n, error: relDiff(g, yf), setupMs: setup, ncol: O.ncol };
  }
  G.freeAll(); return out;
};

/** hierarchy of the engine for the matrix of the corner unknowns */
function cpuSolver(M) {
  const t0 = now(); let Ac = null, C = null;
  const two = buildTwoLevel(M.A, M.P, (A) => (Ac = A, C = buildAMGSA(A, { nodeOf: M.nodeOf, nNodes: M.nNodesC, B: M.modes, nB: 6 })));
  return { two, C, Ac, setupMs: now() - t0 };
}
/** conjugate gradients exactly as SpdSolver (physics/common/scalar.ts); wasm: product by the WASM kernel instead of JavaScript */
function pcg64(M, S, { rtol = 0, maxIter = 500, each = null, wasm = false }) {
  const n = M.n, { rowptr, colidx, val, b } = M, x = new Float64Array(n), r = Float64Array.from(b), z = new Float64Array(n), q = new Float64Array(n), K = wasm ? (M.K ??= makeCsrKernels(M.A, val)) : null;
  const mul = (p, y) => { if (K) return K.spmv(p, y); for (let i = 0; i < n; i++) { let s = 0; for (let k = rowptr[i]; k < rowptr[i + 1]; k++) s += val[k] * p[colidx[k]]; y[i] = s; } };
  let bn = 0; for (const v of b) bn += v * v; bn = Math.sqrt(bn); S.two.cycle(r, z); const p = Float64Array.from(z); let rz = 0; for (let i = 0; i < n; i++) rz += r[i] * z[i]; let it = 0, rn = 0;
  for (; ; it++) {
    rn = 0; for (let i = 0; i < n; i++) rn += r[i] * r[i]; rn = Math.sqrt(rn) / bn;
    if (each?.(it, rn, x)) break; if (rn <= rtol || it >= maxIter) break;
    mul(p, q); let pq = 0; for (let i = 0; i < n; i++) pq += p[i] * q[i]; const al = rz / pq; for (let i = 0; i < n; i++) { x[i] += al * p[i]; r[i] -= al * q[i]; }
    z.fill(0); S.two.cycle(r, z); let r2 = 0; for (let i = 0; i < n; i++) r2 += r[i] * z[i]; const be = r2 / rz; rz = r2; for (let i = 0; i < n; i++) p[i] = z[i] + be * p[i];
  }
  return { x, it, rn };
}
/** 64 bit solution with a residual near 1e-13: the "truth" of a mesh */
function truth(M) {
  if (M.truth) return M.truth; const S = (M.S ??= cpuSolver(M)), n = M.n, K = (M.K ??= makeCsrKernels(M.A, M.val)), x = pcg64(M, S, { rtol: 1e-13, wasm: true, maxIter: 400 }).x, y = new Float64Array(n), b0 = M.b;
  for (let q = 0; q < 2; q++) { K.spmv(x, y); M.b = b0.map((v, i) => v - y[i]); const d = pcg64(M, S, { rtol: 1e-6, wasm: true, maxIter: 400 }).x; for (let i = 0; i < n; i++) x[i] += d[i]; } M.b = b0;
  K.spmv(x, y); M.truthResidual = relDiff(y, b0); return (M.truth = x);
}
function errors(M, x) {
  const t = truth(M); let d = 0, s = 0; const e = new Float64Array(M.n); for (let i = 0; i < M.n; i++) { e[i] = x[i] - t[i]; d = Math.max(d, Math.abs(e[i])); s = Math.max(s, Math.abs(t[i])); }
  const w = dets(M); M.sigma ??= cells64(M, toFull(M, t), null, w); return { l2: relDiff(x, t), max: d / s, stress: cells64(M, toFull(M, e), null, w) / M.sigma };
}

/** conjugate gradients in 32 bit on the GPU; coarse: 'gpu' (the levels of the engine with Chebyshev steps) | 'cpu' (its cycle, one round trip per step) */
async function gpuSolver(M, { kind = 'gather', degree = 2, coarseDegree = 2, ratio = 8, coarseRatio = 8, coarse = 'gpu' } = {}) {
  const t0 = now(), g0 = G.bytes, N = 3 * M.nn, S = (M.S ??= cpuSolver(M)), nc = M.ncoarse, f = () => G.buf(4 * N), t1 = now();
  const O = solidOperator(G, M, kind), A = O.make, di = new Float32Array(N); for (let i = 0; i < M.n; i++) { let d = 0; for (let q = M.rowptr[i]; q < M.rowptr[i + 1]; q++) if (M.colidx[q] === i) { d = M.val[q]; break; } di[M.inv[i]] = 1 / d; }
  const D = G.buf(di), x = f(), r = f(), p = f(), q = f(), z = f(), rw = f(), d = f(), sc = G.buf(64), scr = G.d.createBuffer({ size: 64, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  // interpolation in full numbering
  const pr = new Int32Array(N + 1); for (let g = 0; g < N; g++) { const i = M.map[g]; pr[g + 1] = pr[g] + (i >= 0 ? M.prow[i + 1] - M.prow[i] : 0); }
  const P = new Rows(G, { n: N, rowptr: pr, colidx: M.pcol, val: M.pval }), tr = { rowptr: new Int32Array(nc + 1), colidx: new Int32Array(M.pcol.length), val: new Float64Array(M.pcol.length), n: nc };
  for (const c of M.pcol) tr.rowptr[c + 1]++; for (let i = 0; i < nc; i++) tr.rowptr[i + 1] += tr.rowptr[i]; { const at = tr.rowptr.slice(); for (let g = 0; g < N; g++) for (let k = pr[g]; k < pr[g + 1]; k++) { const c = M.pcol[k]; tr.colidx[at[c]] = g; tr.val[at[c]++] = M.pval[k]; } }
  const PT = new Rows(G, tr);
  /** largest eigenvalue of D^-1 A: power steps, all on the GPU, one read */
  const top = async (n, mul, m) => {
    const a = G.buf(Float32Array.from({ length: n }, (_, i) => Math.sin(1 + 1.7 * i))), b = G.buf(4 * n), s = G.buf(16), ops = [vecOp(G, n, [a, m], `${B(0, 'a', 'f32', true)}${B(1, 'm', 'f32')}`, 'if (m[i] == 0.0) { a[i] = 0.0; }')], step = vecOp(G, n, [a, b, m], `${B(0, 'a', 'f32', true)}${B(1, 'b', 'f32')}${B(2, 'm', 'f32')}`, 'a[i] = m[i] * b[i];');
    for (let k = 0; k < 14; k++) { ops.push(...mul(a, b), step); if (k === 12) ops.push(...dot(G, n, a, a, s, 0)); if (k === 13) ops.push(...dot(G, n, a, a, s, 1)); }
    for (let k = 0; k < ops.length; k += 200) G.submit(ops.slice(k, k + 200)); const v = await G.read(s, 16); G.free(a, b, s); return 1.1 * Math.sqrt(v[1] / v[0]);
  };
  const hi = await top(N, (a, b) => A(a, b), D), lev = [], his = [hi];
  if (coarse === 'gpu') for (const L of S.C.raw) {
    const n = L.A.n, e = { n, b: G.buf(4 * n), x: G.buf(4 * n) };
    if (L.solve) { const I = new Float32Array(n * n), u = new Float64Array(n), w = new Float64Array(n); for (let j = 0; j < n; j++) { u.fill(0); u[j] = 1; L.solve(u, w); for (let i = 0; i < n; i++) I[i * n + j] = w[i]; } e.I = G.buf(I); }
    else { e.A = new Rows(G, L.A); e.m = G.buf(Float32Array.from(L.d, (v) => 1 / v)); e.d = G.buf(4 * n); e.P = new Rows(G, L.P); e.PT = new Rows(G, L.PT); e.hi = await top(n, (a, b) => [e.A.op(a, b)], e.m); his.push(e.hi); }
    lev.push(e);
  }
  const bc = lev[0]?.b ?? G.buf(4 * nc), xc = lev[0]?.x ?? G.buf(4 * nc);
  const down = (l) => {
    const e = lev[l]; if (e.I) return [denseVec(G, e.n, e.I, e.b, e.x)]; const c = lev[l + 1], mul = (a, y, s) => [e.A.op(a, y, s)], o = { zero: true, keep: true };
    return [...chebyshev(G, e.n, mul, e.m, e.hi, coarseRatio, coarseDegree, e.x, e.b, e.d, o), e.PT.op(e.b, c.b), ...down(l + 1), e.P.op(c.x, e.d), vecOp(G, e.n, [e.x, e.d], `${B(0, 'x', 'f32', true)}${B(1, 'd', 'f32')}`, 'x[i] += d[i];'), e.A.op(e.d, e.b, '-'), ...chebyshev(G, e.n, mul, e.m, e.hi, coarseRatio, coarseDegree, e.x, e.b, e.d, { zero: false, keep: false })];
  };
  const mul = (a, y, s) => A(a, y, s === '-');
  const pre = [vecOp(G, N, [rw, r], `${B(0, 'a', 'f32', true)}${B(1, 'r', 'f32')}`, 'a[i] = r[i];'), ...chebyshev(G, N, mul, D, hi, ratio, degree, z, rw, d, { zero: true, keep: true }), PT.op(rw, bc)];
  const post = [P.op(xc, d), vecOp(G, N, [z, d], `${B(0, 'x', 'f32', true)}${B(1, 'd', 'f32')}`, 'x[i] += d[i];'), ...mul(d, rw, '-'), ...chebyshev(G, N, mul, D, hi, ratio, degree, z, rw, d, { zero: false, keep: false })];
  const mid = coarse === 'gpu' ? down(0) : null;
  const S4 = (i) => `${B(i, 'S', 'f32')}`;
  const head = [...dot(G, N, r, z, sc, 0), vecOp(G, N, [p, z], `${B(0, 'p', 'f32', true)}${B(1, 'z', 'f32')}`, 'p[i] = z[i];')];
  const stepA = [...A(p, q), ...dot(G, N, p, q, sc, 1), scalarOp(G, sc, 'S[4] = S[0] / S[1];'), vecOp(G, N, [x, p, r, q, sc], `${B(0, 'x', 'f32', true)}${B(1, 'p', 'f32')}${B(2, 'r', 'f32', true)}${B(3, 'q', 'f32')}${S4(4)}`, 'x[i] += S[4] * p[i]; r[i] -= S[4] * q[i];'), ...dot(G, N, r, r, sc, 3, D)];
  const stepB = [...dot(G, N, r, z, sc, 2), scalarOp(G, sc, 'S[5] = S[2] / S[0]; S[0] = S[2];'), vecOp(G, N, [p, z, sc], `${B(0, 'p', 'f32', true)}${B(1, 'z', 'f32')}${S4(2)}`, 'p[i] = z[i] + S[5] * p[i];')];
  const zero = [x].map((v) => vecOp(G, N, [v], B(0, 'v', 'f32', true), 'v[i] = 0.0;'));
  await G.done(); G.check('solver setup');
  const peekB = async () => { const e = G.d.createCommandEncoder(); e.copyBufferToBuffer(sc, 0, scr, 0, 64); G.d.queue.submit([e.finish()]); await scr.mapAsync(GPUMapMode.READ); const v = new Float32Array(scr.getMappedRange().slice(0)); scr.unmap(); return v; };
  const bcr = G.d.createBuffer({ size: 16 * Math.ceil(nc / 4), usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), b64 = new Float64Array(nc), x64 = new Float64Array(nc), x32 = new Float32Array(nc); let trips = 0, tripMs = 0, coarseMs = 0;
  /** z = M^-1 r, after the steps `before`, followed by `then` */
  const precond = async (before, then) => {
    if (mid) { G.submit([...before, ...pre, ...mid, ...post, ...then]); return; }
    G.submit([...before, ...pre], (e) => e.copyBufferToBuffer(bc, 0, bcr, 0, 4 * nc)); const a = now(); await bcr.mapAsync(GPUMapMode.READ); b64.set(new Float32Array(bcr.getMappedRange(), 0, nc)); bcr.unmap();
    const c = now(); x64.fill(0); S.C.cycle(b64, x64); x32.set(x64); coarseMs += now() - c; tripMs += c - a; trips++; G.d.queue.writeBuffer(xc, 0, x32); G.submit([...post, ...then]);
  };
  /** solve A x = r0 from zero until |r| <= tol |r0| or `iters` steps; look every `every` steps */
  const inner = async (r0, { tol = 0, iters = 400, every = 8, watch = null }) => {
    const f32 = new Float32Array(N); let s = 0; for (let i = 0; i < M.n; i++) s = Math.max(s, Math.abs(r0[i])); for (let i = 0; i < M.n; i++) f32[M.inv[i]] = r0[i] / s;
    let bn = 0; for (const v of f32) bn += v * v; bn = Math.sqrt(bn); G.d.queue.writeBuffer(r, 0, f32); G.submit(zero); await precond([], head); let it = 0, rel = 1, longest = 0;
    while (it < iters) {
      const t2 = now(), k = Math.min(every, iters - it); for (let j = 0; j < k; j++) await precond(stepA, stepB); it += k; const v = await peekB(); longest = Math.max(longest, now() - t2); rel = Math.sqrt(v[3]) / bn;
      if (watch) { const w = await G.read(x, 4 * N), o = new Float64Array(M.n); for (let i = 0; i < M.n; i++) o[i] = w[M.inv[i]] * s; if (watch(it, rel, o)) break; }
      if (!(rel > tol)) break; if (Number.isNaN(rel)) throw new Error('the iteration diverged');
    }
    const w = await G.read(x, 4 * N), o = new Float64Array(M.n); for (let i = 0; i < M.n; i++) o[i] = w[M.inv[i]] * s; G.check('inner'); return { x: o, it, rel, longest };
  };
  return { inner, his, bytes: G.bytes - g0, opBytes: O.bytes, levels: lev.map((l) => l.n), setupMs: now() - t1, totalSetupMs: now() - t0, counters: () => ({ trips, tripMs, coarseMs }) };
}

/** iteration counts at which each solver reaches the error, and how far 32 bit alone gets */
T.reach = async ({ name = 'plate50', kind = 'gather', degree = 2, ratio = 8, coarseDegree = 2, coarseRatio = 8, coarse = 'gpu', target = 1e-6, iters = 240, every = 4, cpu = true, tight = true } = {}) => {
  await gpu(); const M = await solid(name); truth(M); const out = { name, n: M.n, truthResidual: M.truthResidual, kind, degree, ratio, coarseDegree, coarseRatio, coarse };
  if (cpu) { let hit = null, first = null; const c = []; pcg64(M, M.S, { maxIter: 300, wasm: true, each: (it, rn, x) => { const e = relDiff(x, M.truth); if (it % 10 === 0) c.push([it, rn, e]); if (e < target) { const w = { it, rn, ...errors(M, x) }; first ??= w; if (w.stress < 10 * target) { hit = w; return true; } } return false; } }); out.cpu = { first, hit, curve: c, levels: M.S.two.levels }; }
  const S = await gpuSolver(M, { kind, degree, ratio, coarseDegree, coarseRatio, coarse }); out.gpu = { levels: S.levels, his: S.his, bytesPerUnknown: S.bytes / M.n };
  const curve = []; let hit = null, best = 1; const r = await S.inner(M.b, { iters, every, tol: 1e-9, watch: (it, rel, x) => { const e = relDiff(x, M.truth); curve.push([it, rel, e]); if (!hit && e < target) hit = it; best = Math.min(best, e); return tight ? false : !!hit; } });
  const K = (M.K ??= makeCsrKernels(M.A, M.val)), y = new Float64Array(M.n); K.spmv(r.x, y);
  out.alone = { hit, best, curve, end: { it: r.it, ...errors(M, r.x), residual64: relDiff(y, M.b) } }; G.freeAll(); return out;
};
/** whole solves. plan: list of inner tolerances, one per 64 bit round */
T.solve = async ({ name = 'plate50', plan = [1e-4, 1e-4], runs = 3, rtolCpu = 1e-9, cpu = true, cpuModes = [false, true], every = 8, cpuMatrixFree = false, x32out = false, ...o } = {}) => {
  await gpu(); const M = await solid(name); truth(M); const out = { name, n: M.n, plan, o, cpuSetupMs: M.S.setupMs };
  if (cpu) for (const wasm of cpuModes) { const t = []; let r; for (let k = 0; k < runs; k++) { const t0 = now(); r = pcg64(M, M.S, { rtol: rtolCpu, wasm }); t.push(now() - t0); } out[wasm ? 'cpuWasm' : 'cpuToday'] = { ms: stat(t), it: r.it, residual: r.rn, error: errors(M, r.x) }; }
  const S = await gpuSolver(M, o), K = (M.K ??= makeCsrKernels(M.A, M.val)), n = M.n, y = new Float64Array(n), yf = new Float64Array(3 * M.nn), ts = []; let last = null;
  const residual = (x) => { const r = new Float64Array(n); if (cpuMatrixFree) { cells64(M, toFull(M, x), yf); for (let i = 0; i < n; i++) r[i] = M.b[i] - yf[M.inv[i]]; } else { K.spmv(x, y); for (let i = 0; i < n; i++) r[i] = M.b[i] - y[i]; } return r; };
  const norm = (v) => { let s = 0; for (const a of v) s += a * a; return Math.sqrt(s); }, bn = norm(M.b);
  for (let k = 0; k < runs + 1; k++) {
    const t0 = now(), x = new Float64Array(n), its = [], res = [], step = []; let r = M.b, longest = 0;
    for (const tol of plan) { const d = await S.inner(r, { tol, every }); for (let i = 0; i < n; i++) x[i] += d.x[i]; its.push(d.it); longest = Math.max(longest, d.longest); step.push(norm(d.x) / norm(x)); r = residual(x); res.push(norm(r) / bn); }
    if (k) ts.push(now() - t0); last = { x, its, res, step, longest };
  }
  out.gpu = { ms: stat(ts), its: last.its, residuals: last.res, corrections: last.step, error: errors(M, last.x), longestBatchMs: last.longest, setupMs: S.setupMs, bytesPerUnknown: S.bytes / n, opBytesPerUnknown: S.opBytes / n, his: S.his, levels: S.levels, ...S.counters() };
  if (x32out) { window.answers ??= {}; out.x = Array.from(last.x); } G.freeAll(); return out;
};

/** every sparse and dense product of the coarse levels against the CPU, one by one */
T.levels = async ({ name = 'plate50' } = {}) => {
  await gpu(); const M = await solid(name), S = (M.S ??= cpuSolver(M)), out = [];
  const mul = (A, x) => Float64Array.from({ length: A.n }, (_, i) => { let s = 0; for (let q = A.rowptr[i]; q < A.rowptr[i + 1]; q++) s += A.val[q] * x[A.colidx[q]]; return s; }), wave = (n) => Float32Array.from({ length: n }, (_, i) => Math.sin(1 + 0.37 * i));
  for (const [l, L] of S.C.raw.entries()) {
    for (const k of ['A', 'P', 'PT']) { if (!L[k]) continue; const A = L[k], x = wave(A.m ?? A.n), X = G.buf(x), Y = G.buf(4 * A.n); G.submit([new Rows(G, A).op(X, Y)]); out.push([l, k, A.n, relDiff(await G.read(Y, 4 * A.n), mul(A, x))]); }
    if (L.solve) { const n = L.A.n, I = new Float32Array(n * n), u = new Float64Array(n), w = new Float64Array(n); for (let j = 0; j < n; j++) { u.fill(0); u[j] = 1; L.solve(u, w); for (let i = 0; i < n; i++) I[i * n + j] = w[i]; } const x = wave(n), X = G.buf(x), Y = G.buf(4 * n); L.solve(Float64Array.from(x), w); G.submit([denseVec(G, n, G.buf(I), X, Y)]); out.push([l, 'inverse', n, relDiff(await G.read(Y, 4 * n), w)]); }
  }
  G.check('levels'); G.freeAll(); return out;
};
/** matrix of the corner unknowns straight from the cells, without the large matrix; checked against P^T A P */
function cornerMatrix(M) {
  const { conn, geo64: g, nc, nn } = M, cn = new Int32Array(nn).fill(-1), e4 = new Int32Array(4 * nc); let nv = 0;
  for (let e = 0; e < nc; e++) for (let a = 0; a < 4; a++) { const v = conn[10 * e + a]; cn[v] = 1; } const node = []; for (let v = 0; v < nn; v++) if (cn[v] > 0) { cn[v] = nv++; node.push(v); }
  for (let e = 0; e < nc; e++) for (let a = 0; a < 4; a++) e4[4 * e + a] = cn[conn[10 * e + a]];
  const pat = buildElementPattern(nv, e4, 4), V = new Float64Array(9 * pat.rowptr[nv]), G4 = new Float64Array(12);
  for (let e = 0; e < nc; e++) {
    const o = 11 * e, la = 4 * g[o + 9], mu = 4 * g[o + 10]; for (let d = 0; d < 3; d++) { G4[3 + d] = g[o + d]; G4[6 + d] = g[o + 3 + d]; G4[9 + d] = g[o + 6 + d]; G4[d] = -G4[3 + d] - G4[6 + d] - G4[9 + d]; }
    for (let i = 0; i < 4; i++) { const r = e4[4 * e + i]; for (let j = 0; j < 4; j++) { const c = e4[4 * e + j]; let lo = pat.rowptr[r], hi = pat.rowptr[r + 1] - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (pat.colidx[m] < c) lo = m + 1; else hi = m; }
      const a = 3 * i, b = 3 * j, dd = mu * (G4[a] * G4[b] + G4[a + 1] * G4[b + 1] + G4[a + 2] * G4[b + 2]); for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) V[9 * lo + 3 * p + q] += la * G4[a + p] * G4[b + q] + mu * G4[a + q] * G4[b + p] + (p === q ? dd : 0); } }
  }
  // free rows and columns in the order of the free corner unknowns
  const id = new Int32Array(3 * nv); let n = 0; for (let v = 0; v < nv; v++) for (let d = 0; d < 3; d++) id[3 * v + d] = M.map[3 * node[v] + d] >= 0 ? n++ : -1;
  const rowptr = new Int32Array(n + 1), col = new Int32Array(V.length), val = new Float64Array(V.length); let z = 0, r = 0;
  for (let v = 0; v < nv; v++) for (let d = 0; d < 3; d++) { if (id[3 * v + d] < 0) continue; for (let q = pat.rowptr[v]; q < pat.rowptr[v + 1]; q++) for (let c = 0; c < 3; c++) { const j = id[3 * pat.colidx[q] + c]; if (j >= 0) { col[z] = j; val[z++] = V[9 * q + 3 * d + c]; } } rowptr[++r] = z; }
  return { n, rowptr, colidx: col.slice(0, z), val: val.slice(0, z) };
}
T.corner = async ({ name = 'plate50' } = {}) => {
  const M = await solid(name), t = []; let A; for (let k = 0; k < 4; k++) { const t0 = now(); A = cornerMatrix(M); t.push(now() - t0); } const S = (M.S ??= cpuSolver(M)), t0 = now(); buildAMGSA(A, { nodeOf: M.nodeOf, nNodes: M.nNodesC, B: M.modes, nB: 6 }); const levels = now() - t0;
  const x = Float64Array.from({ length: A.n }, (_, i) => Math.sin(1 + i)), mul = (A) => { const y = new Float64Array(A.n); for (let i = 0; i < A.n; i++) for (let q = A.rowptr[i]; q < A.rowptr[i + 1]; q++) y[i] += A.val[q] * x[A.colidx[q]]; return y; };
  return { name, n: A.n, ms: stat(t.slice(1)), levelsMs: levels, engineSetupMs: S.setupMs, error: relDiff(mul(A), mul(S.Ac)) };
};
// ------------------------------------------------------------------------------------------------ edge elements of order 2
T.edge = async ({ name = 'em50', runs = 7, inner = 10 } = {}) => {
  await gpu(); const meta = await (await fetch(`/data/${name}/meta.json`)).json(), M = { ...meta }; for (const [k, a] of Object.entries(meta.arrays)) M[k] = new globalThis[a.type](await (await fetch(`/data/${name}/${k}.bin`)).arrayBuffer());
  const { n, rowptr, colidx, re, im } = M, x = new Float32Array(2 * n).map((_, i) => Math.sin(1 + 0.37 * i)), xr = new Float64Array(n), xi = new Float64Array(n), yr = new Float64Array(n), yi = new Float64Array(n); for (let i = 0; i < n; i++) { xr[i] = x[2 * i]; xi[i] = x[2 * i + 1]; }
  // today: `multiply` of physics/em3d/twolevel.ts
  const js = timeCpu(() => { for (let i = 0; i < n; i++) { let sr = 0, si = 0; for (let q = rowptr[i], e = rowptr[i + 1]; q < e; q++) { const j = colidx[q], a = re[q], b = im[q]; sr += a * xr[j] - b * xi[j]; si += a * xi[j] + b * xr[j]; } yr[i] = sr; yi[i] = si; } }, Math.min(5, runs));
  const ref = new Float64Array(2 * n); for (let i = 0; i < n; i++) { ref[2 * i] = yr[i]; ref[2 * i + 1] = yi[i]; }
  const out = { name, sim: M.sim, n, cells: M.nc, nnz: M.nnz, js: { ms: js, bytesPerUnknown: (20 * M.nnz + 4 * n) / n } }, X = G.buf(x), Y = G.buf(8 * n);
  for (const kind of ['rows', 'cells']) { const O = edgeOperator(G, M, kind), ops = O.make(X, Y), ms = await timeGpu(() => ops, runs, inner), y = await G.read(Y, 8 * n); G.check(kind); out[kind] = { ms, bytesPerUnknown: O.bytes / n, error: relDiff(y, ref) }; }
  G.freeAll(); return out;
};

window.task = async (name, o) => { try { return { ok: true, value: await T[name](o ?? {}) }; } catch (e) { return { ok: false, error: String(e.stack ?? e) }; } };
window.addTask = (k, f) => { T[k] = f; }; window.ready = true; export { T, gpu, stat, timeGpu, timeCpu, now, solid, relDiff };
