// SPDX-License-Identifier: GPL-3.0-or-later
// GPU study (DevLog-100, job 0D): WebGPU kernels, all 32 bit. Dense updates, partial factor of a front, products with a solid
// of tet10 cells (stored blocks; matrix-free), sparse rows, conjugate gradients with multigrid, edge elements of order 2.

export class Gpu {
  constructor(device) { this.d = device; this.pipes = new Map(); this.bytes = 0; this.list = []; this.errors = []; device.addEventListener?.('uncapturederror', (e) => this.errors.push(e.error.message)); device.lost?.then((i) => this.errors.push(`lost: ${i.reason} ${i.message}`)); }
  buf(x, usage = 0) {
    const size = Math.max(16, Math.ceil((typeof x === 'number' ? x : x.byteLength) / 16) * 16);
    const b = this.d.createBuffer({ size, usage: usage || GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
    if (typeof x !== 'number') this.d.queue.writeBuffer(b, 0, x.buffer, x.byteOffset, x.byteLength);
    this.bytes += size; this.list.push(b); return b;
  }
  uni(x) { return this.buf(x, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST); }
  free(...bs) { for (const b of bs) { const i = this.list.indexOf(b); if (i >= 0) { this.list.splice(i, 1); this.bytes -= b.size; } b.destroy(); } }
  freeAll() { this.free(...this.list.slice()); }
  pipe(code) {
    let p = this.pipes.get(code);
    if (!p) { p = this.d.createComputePipeline({ layout: 'auto', compute: { module: this.d.createShaderModule({ code }), entryPoint: 'main' } }); this.pipes.set(code, p); }
    return p;
  }
  /** a prepared step: pipeline, buffers, groups */
  op(code, bufs, x, y = 1, z = 1) {
    const p = this.pipe(code);
    return { p, g: this.d.createBindGroup({ layout: p.getBindGroupLayout(0), entries: bufs.map((b, i) => ({ binding: i, resource: b.buffer ? b : { buffer: b } })) }), x, y, z };
  }
  submit(ops, after) {
    const e = this.d.createCommandEncoder(), c = e.beginComputePass();
    let last = null;
    for (const o of ops) { if (o.p !== last) c.setPipeline(last = o.p); c.setBindGroup(0, o.g); c.dispatchWorkgroups(o.x, o.y, o.z); }
    c.end(); after?.(e); this.d.queue.submit([e.finish()]);
  }
  done() { return this.d.queue.onSubmittedWorkDone(); }
  async read(b, bytes = b.size, T = Float32Array) {
    const r = this.d.createBuffer({ size: bytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const e = this.d.createCommandEncoder(); e.copyBufferToBuffer(b, 0, r, 0, bytes); this.d.queue.submit([e.finish()]);
    await r.mapAsync(GPUMapMode.READ); const o = new T(r.getMappedRange().slice(0)); r.destroy(); return o;
  }
  check(where) { if (this.errors.length) throw new Error(`${where}: ${this.errors.slice(0, 3).join(' | ')}`); }
}

const B = (i, name, type, rw = false) => `@group(0) @binding(${i}) var<storage, ${rw ? 'read_write' : 'read'}> ${name}: array<${type}>;\n`;
const U = (i, s) => `struct U { ${s} } @group(0) @binding(${i}) var<uniform> u: U;\n`;
const range = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');

// ------------------------------------------------------------------------------------------------ dense
/** F -= L W^T, tiles of (4 ti) x (4 tj) per invocation, columns in vec4 of rows; u: n4 rows/4, k, j0 (offset of the trailing block /4), ld4 */
export const denseWgsl = (ti = 2, tj = 2, lower = true) => `${B(0, 'F', 'vec4f', true)}${B(1, 'L', 'vec4f')}${B(2, 'W', 'vec4f')}${U(3, 'n4: u32, k: u32, o4: u32, ld4: u32, x0: u32, p0: u32, p1: u32, p2: u32')}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x * ${ti}u + u.o4; let j = (g.y + u.x0) * ${tj}u + u.o4;
  if (i >= u.n4 || j >= u.n4${lower ? ` || i + ${ti}u <= j` : ''}) { return; }
  ${range(ti, (a) => range(tj * 4, (b) => `var c${a}_${b} = vec4f(0);`))}
  for (var c = 0u; c < u.k; c++) { let o = c * u.ld4;
    ${range(ti, (a) => `let a${a} = L[o + i + ${a}u];`)}
    ${range(tj, (b) => `let b${b} = W[o + j + ${b}u];`)}
    ${range(ti, (a) => range(tj * 4, (b) => `c${a}_${b} = fma(a${a}, vec4f(b${b >> 2}[${b & 3}]), c${a}_${b});`))} }
  ${range(tj * 4, (b) => range(ti, (a) => `F[(4u * j + ${b}u) * u.ld4 + i + ${a}u] -= c${a}_${b};`))}
}`;
/** complex: real parts first, imaginary parts after `s` vec4; tile 8 rows x 4 columns */
export const denseComplexWgsl = `${B(0, 'F', 'vec4f', true)}${B(1, 'L', 'vec4f')}${B(2, 'W', 'vec4f')}${U(3, 'n4: u32, k: u32, o4: u32, ld4: u32, x0: u32, sF: u32, sL: u32, p2: u32')}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x * 2u; let j = g.y + u.x0; if (i >= u.n4 || j >= u.n4 || i + 2u <= j) { return; }
  ${range(2, (a) => range(4, (b) => `var r${a}_${b} = vec4f(0); var m${a}_${b} = vec4f(0);`))}
  for (var c = 0u; c < u.k; c++) { let o = c * u.ld4; let wr = W[o + j]; let wi = W[o + j + u.sL];
    ${range(2, (a) => `let p${a} = L[o + i + ${a}u]; let q${a} = L[o + i + ${a}u + u.sL];`)}
    ${range(2, (a) => range(4, (b) => `r${a}_${b} = fma(p${a}, vec4f(wr[${b}]), fma(-q${a}, vec4f(wi[${b}]), r${a}_${b})); m${a}_${b} = fma(p${a}, vec4f(wi[${b}]), fma(q${a}, vec4f(wr[${b}]), m${a}_${b}));`))} }
  ${range(4, (b) => range(2, (a) => `F[(4u * j + ${b}u) * u.ld4 + i + ${a}u] -= r${a}_${b}; F[u.sF + (4u * j + ${b}u) * u.ld4 + i + ${a}u] -= m${a}_${b};`))}
}`;
const NB = 32;
/** LDL^T of the 32 x 32 block at p and the inverse of its unit factor: 32 invocations, one per row */
const diagWgsl = `${B(0, 'F', 'f32', true)}${B(1, 'X', 'f32', true)}${U(2, 'm: u32, p: u32, a: u32, b: u32')}
var<workgroup> A: array<f32, 1024>; var<workgroup> V: array<f32, 1024>;
@compute @workgroup_size(32) fn main(@builtin(local_invocation_index) i: u32) {
  for (var c = 0u; c < 32u; c++) { A[i + 32u * c] = F[u.p + i + (u.p + c) * u.m]; V[i + 32u * c] = select(0.0, 1.0, c == i); }
  workgroupBarrier();
  for (var k = 0u; k < 32u; k++) {
    if (i > k) { let l = A[i + 32u * k] / A[k + 32u * k]; for (var c = k + 1u; c <= i; c++) { A[i + 32u * c] -= l * A[c + 32u * k]; } 
      for (var c = 0u; c <= k; c++) { V[i + 32u * c] -= l * V[k + 32u * c]; } }
    workgroupBarrier();
  }
  // column k of A holds L D; rows of V: inverse of the unit factor
  for (var c = 0u; c < 32u; c++) { X[i + 32u * c] = V[i + 32u * c]; if (c < i) { F[u.p + i + (u.p + c) * u.m] = A[i + 32u * c] / A[c + 32u * c]; } }
  X[1024u + i] = A[33u * i]; F[(u.p + i) * (u.m + 1u)] = A[33u * i];
}`;
/** W = A21 V^T, L = W D^-1; panel columns p .. p + 31, rows below */
const panelWgsl = `${B(0, 'F', 'vec4f', true)}${B(1, 'X', 'f32')}${B(2, 'L', 'vec4f', true)}${B(3, 'W', 'vec4f', true)}${U(4, 'm4: u32, p: u32, a: u32, b: u32')}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) {
  let i = g.x + u.p / 4u + 8u; if (i >= u.m4) { return; }
  var a: array<vec4f, 32>; for (var c = 0u; c < 32u; c++) { a[c] = F[(u.p + c) * u.m4 + i]; }
  for (var c = 0u; c < 32u; c++) { var s = vec4f(0); for (var q = 0u; q <= c; q++) { s = fma(a[q], vec4f(X[c + 32u * q]), s); }
    W[c * u.m4 + i] = s; let l = s / X[1024u + c]; L[c * u.m4 + i] = l; F[(u.p + c) * u.m4 + i] = l; }
}`;
/** steps of the partial LDL^T of an m x m front with nc pivots (multiples of 32), all on the GPU */
export function frontSteps(G, F, m, nc) {
  const X = G.buf(4 * 1056), L = G.buf(4 * NB * m), W = G.buf(4 * NB * m), ops = [], own = [X, L, W];
  const dense = denseWgsl(2, 2, true);
  for (let p = 0; p < nc; p += NB) {
    const u1 = G.uni(new Uint32Array([m, p, 0, 0])), u2 = G.uni(new Uint32Array([m / 4, p, 0, 0])), u3 = G.uni(new Uint32Array([m / 4, NB, (p + NB) / 4, m / 4, 0, 0, 0, 0])), s = m - p - NB;
    own.push(u1, u2, u3);
    ops.push(G.op(diagWgsl, [F, X, u1], 1));
    if (s > 0) { ops.push(G.op(panelWgsl, [F, X, L, W, u2], Math.ceil(s / 256))); ops.push(G.op(dense, [F, L, W, u3], Math.ceil(s / 64), Math.ceil(s / 64))); }
  }
  return { ops, own };
}

// ------------------------------------------------------------------------------------------------ solid, tet10
// Exact stiffness of a straight cell: the strain is linear, so its values at the 4 corners are enough, and the integral
// of two linear functions is V/20 (1 + delta). Gradient of corner j at corner v: 4 u_vj - u_j, own corner 3 u_v.
const EDGE = [[0, 4, 6, 7], [4, 0, 5, 8], [6, 5, 0, 9], [7, 8, 9, 0]];
const cellBody = (load, store) => `
  var n: array<vec3f, 10>; for (var a = 0u; a < 10u; a++) { ${load} }
  let g0 = G[3u * e]; let g1 = G[3u * e + 1u]; let g2 = G[3u * e + 2u];
  let J = mat3x3f(g0.xyz, vec3f(g0.w, g1.xy), vec3f(g1.zw, g2.x)); let la = g2.y; let mu = g2.z;
  var S: array<mat3x3f, 4>; 
  ${range(4, (v) => { const D = (j) => (j === v ? `3.0 * n[${j}]` : `4.0 * n[${EDGE[v][j]}] - n[${j}]`); return `{ let z = ${D(0)}; let H = mat3x3f(${[1, 2, 3].map((j) => `${D(j)} - z`).join(', ')}) * transpose(J);
    let tr = la * (H[0].x + H[1].y + H[2].z); var s = mu * (H + transpose(H)); s[0].x += tr; s[1].y += tr; s[2].z += tr; S[${v}] = s; }\n`; })}
  let sum = S[0] + S[1] + S[2] + S[3]; var y: array<vec3f, 10>;
  ${range(4, (v) => { const add = (j, s) => (j === v ? `y[${j}] += 3.0 * ${s};` : `y[${EDGE[v][j]}] += 4.0 * ${s}; y[${j}] -= ${s};`); return `{ let T = (0.2 * (S[${v}] + sum)) * J; ${[1, 2, 3].map((j) => add(j, `T[${j - 1}]`)).join(' ')} let z = -(T[0] + T[1] + T[2]); ${add(0, 'z')} }\n`; })}
  for (var a = 0u; a < 10u; a++) { ${store} }`;
const rd3 = (v, i) => `vec3f(${v}[3u * ${i}], ${v}[3u * ${i} + 1u], ${v}[3u * ${i} + 2u])`;
const cellWgsl = `${B(0, 'C', 'u32')}${B(1, 'G', 'vec4f')}${B(2, 'x', 'f32')}${B(3, 'E', 'f32', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let e = g.x + g.y * 16384u; if (3u * e >= arrayLength(&G)) { return; }
  ${cellBody(`let i = C[10u * e + a]; n[a] = ${rd3('x', 'i')};`, 'let o = 30u * e + 3u * a; E[o] = y[a].x; E[o + 1u] = y[a].y; E[o + 2u] = y[a].z;')} }`;
const gatherWgsl = (sub) => `${B(0, 'P', 'u32')}${B(1, 'Q', 'u32')}${B(2, 'E', 'f32')}${B(3, 'y', 'f32', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 16384u; if (i + 1u >= arrayLength(&P)) { return; }
  var s = vec3f(0); for (var q = P[i]; q < P[i + 1u]; q++) { let o = Q[q]; s += vec3f(E[o], E[o + 1u], E[o + 2u]); }
  ${sub ? 'y[3u * i] -= s.x; y[3u * i + 1u] -= s.y; y[3u * i + 2u] -= s.z;' : 'y[3u * i] = s.x; y[3u * i + 1u] = s.y; y[3u * i + 2u] = s.z;'} }`;
const colorWgsl = (sub) => `${B(0, 'C', 'u32')}${B(1, 'G', 'vec4f')}${B(2, 'x', 'f32')}${B(3, 'y', 'f32', true)}${U(4, 'e0: u32, e1: u32, a: u32, b: u32')}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let e = u.e0 + g.x; if (e >= u.e1) { return; }
  ${cellBody(`let i = C[10u * e + a]; n[a] = ${rd3('x', 'i')};`, `let i = 3u * C[10u * e + a]; ${['x', 'y', 'z'].map((c, d) => `y_[i + ${d}u] ${sub ? '-' : '+'}= Y[a].${c};`).join(' ')}`).replace(/\by\[/g, 'Y[').replace('var y:', 'var Y:').replace(/y_\[/g, 'y[')} }`;
const clearWgsl = `${B(0, 'y', 'f32', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 4194304u; if (i < arrayLength(&y)) { y[i] = 0.0; } }`;
const blockWgsl = (sub) => `${B(0, 'P', 'u32')}${B(1, 'J', 'u32')}${B(2, 'V', 'f32')}${B(3, 'x', 'f32')}${B(4, 'y', 'f32', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 16384u; if (i + 1u >= arrayLength(&P)) { return; }
  var s = vec3f(0); for (var q = P[i]; q < P[i + 1u]; q++) { let j = J[q]; let o = 9u * q; let a = ${rd3('x', 'j')};
    s += vec3f(V[o], V[o + 1u], V[o + 2u]) * a.x + vec3f(V[o + 3u], V[o + 4u], V[o + 5u]) * a.y + vec3f(V[o + 6u], V[o + 7u], V[o + 8u]) * a.z; }
  ${sub ? 'y[3u * i] -= s.x; y[3u * i + 1u] -= s.y; y[3u * i + 2u] -= s.z;' : 'y[3u * i] = s.x; y[3u * i + 1u] = s.y; y[3u * i + 2u] = s.z;'} }`;
const g2 = (n) => { const w = Math.ceil(n / 64); return w <= 256 ? [w, 1] : [256, Math.ceil(w / 256)]; };

/** greedy coloring: cells of one color share no node. Returns the order of cells and the start of each color */
export function colorCells(conn, nn) {
  const nc = conn.length / 10, words = 4, used = new Uint32Array(words * nn), col = new Int32Array(nc); let ncol = 0;
  for (let e = 0; e < nc; e++) {
    let c = -1;
    for (let w = 0; w < words && c < 0; w++) { let m = 0; for (let a = 0; a < 10; a++) m |= used[words * conn[10 * e + a] + w]; if (~m) c = 32 * w + 31 - Math.clz32(~m & -~m); }
    if (c < 0) throw new Error('more than 128 colors');
    col[e] = c; ncol = Math.max(ncol, c + 1);
    for (let a = 0; a < 10; a++) used[words * conn[10 * e + a] + (c >> 5)] |= 1 << (c & 31);
  }
  const start = new Int32Array(ncol + 1); for (const c of col) start[c + 1]++; for (let c = 0; c < ncol; c++) start[c + 1] += start[c];
  const at = start.slice(), order = new Int32Array(nc); for (let e = 0; e < nc; e++) order[at[col[e]]++] = e;
  return { start, order, ncol };
}

/** Product of the solid on the GPU. kind: 'blocks' | 'gather' | 'colors'. make(x, y, sub): steps of y = A x or y -= A x */
export function solidOperator(G, M, kind) {
  const b0 = G.bytes, { nn, nc } = M;
  let make;
  if (kind === 'blocks') {
    const { ptr, col, val } = M.blocks(), P = G.buf(ptr), J = G.buf(col), V = G.buf(val);
    make = (x, y, sub = false) => [G.op(blockWgsl(sub), [P, J, V, x, y], ...g2(nn))];
  } else {
    let conn = M.conn, geo = M.geo; const pack = (order) => { const c = new Uint32Array(10 * nc), g = new Float32Array(12 * nc); for (let e = 0; e < nc; e++) { const s = order ? order[e] : e; for (let a = 0; a < 10; a++) c[10 * e + a] = conn[10 * s + a]; for (let a = 0; a < 11; a++) g[12 * e + a] = geo[11 * s + a]; } return [G.buf(c), G.buf(g)]; };
    if (kind === 'gather') {
      const [C, Ge] = pack(null), E = G.buf(120 * nc), ptr = new Uint32Array(nn + 1), list = new Uint32Array(10 * nc);
      for (const v of conn) ptr[v + 1]++; for (let i = 0; i < nn; i++) ptr[i + 1] += ptr[i]; const at = ptr.slice(); for (let q = 0; q < 10 * nc; q++) list[at[conn[q]]++] = 3 * q;
      const P = G.buf(ptr), Q = G.buf(list);
      make = (x, y, sub = false) => [G.op(cellWgsl, [C, Ge, x, E], ...g2(nc)), G.op(gatherWgsl(sub), [P, Q, E, y], ...g2(nn))];
    } else {
      const { start, order, ncol } = colorCells(conn, nn), [C, Ge] = pack(order), us = Array.from({ length: ncol }, (_, c) => G.uni(new Uint32Array([start[c], start[c + 1], 0, 0])));
      const f = (x, y, sub = false) => [...(sub ? [] : [G.op(clearWgsl, [y], Math.ceil((3 * nn) / 64) > 65535 ? 65535 : Math.ceil((3 * nn) / 64))]), ...us.map((u, c) => G.op(colorWgsl(sub), [C, Ge, x, y, u], Math.ceil((start[c + 1] - start[c]) / 64)))];
      f.ncol = ncol; make = f;
    }
  }
  return { make, kind, bytes: G.bytes - b0, ncol: make.ncol };
}

// ------------------------------------------------------------------------------------------------ sparse rows, vectors
/** mode '=': y = A x; '-': y -= A x; '+': y += A x */
const rowsWgsl = (mode) => `${B(0, 'P', 'u32')}${B(1, 'J', 'u32')}${B(2, 'V', 'f32')}${B(3, 'x', 'f32')}${B(4, 'y', 'f32', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 16384u; if (i + 1u >= arrayLength(&P)) { return; }
  var s = 0.0; for (var q = P[i]; q < P[i + 1u]; q++) { s += V[q] * x[J[q]]; } y[i] ${mode === '=' ? '' : mode}= s; }`;
export class Rows {
  constructor(G, A) { this.G = G; this.n = A.n; const b = G.bytes, nz = A.rowptr[A.n]; this.P = G.buf(Uint32Array.from(A.rowptr.subarray(0, A.n + 1))); this.J = G.buf(Uint32Array.from(A.colidx.subarray(0, nz))); this.V = G.buf(Float32Array.from(A.val.subarray(0, nz))); this.bytes = G.bytes - b; }
  op(x, y, mode = '=') { return this.G.op(rowsWgsl(mode), [this.P, this.J, this.V, x, y], ...g2(this.n)); }
}
const vec = (G, n, bufs, decl, body, u) => G.op(`${decl}@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 16384u; if (i >= ${n}u) { return; } ${body} }`, u ? [...bufs, u] : bufs, ...g2(n));

/** Chebyshev steps on D^-1 A over [hi / ratio, hi]; r holds the residual, x is added to, r is kept up to date. d: work */
export function chebyshev(G, n, A, dinv, hi, ratio, degree, x, r, d, { zero, keep }) {
  const lo = hi / ratio, th = (hi + lo) / 2, de = (hi - lo) / 2, sg = th / de, ops = []; let rho = 1 / sg;
  const first = G.uni(new Float32Array([0, 1 / th, 0, 0]));
  const dir = (u) => vec(G, n, [d, r, dinv], `${B(0, 'd', 'f32', true)}${B(1, 'r', 'f32')}${B(2, 'm', 'f32')}${U(3, 'a: f32, b: f32, p: f32, q: f32')}`, 'd[i] = u.a * d[i] + u.b * m[i] * r[i];', u);
  const fst = vec(G, n, [d, r, dinv], `${B(0, 'd', 'f32', true)}${B(1, 'r', 'f32')}${B(2, 'm', 'f32')}${U(3, 'a: f32, b: f32, p: f32, q: f32')}`, 'd[i] = u.b * m[i] * r[i];', first);
  const add = (z) => vec(G, n, [x, d], `${B(0, 'x', 'f32', true)}${B(1, 'd', 'f32')}`, z ? 'x[i] = d[i];' : 'x[i] += d[i];');
  ops.push(fst, add(zero));
  for (let k = 1; k < degree; k++) { const r1 = 1 / (2 * sg - rho); ops.push(...A(d, r, '-'), dir(G.uni(new Float32Array([r1 * rho, (2 * r1) / de, 0, 0]))), add(false)); rho = r1; }
  if (keep) ops.push(...A(d, r, '-'));
  return ops;
}
/** dot product(s) into slot `k` of S: sums per workgroup, then one workgroup adds them */
export function dot(G, n, a, b, S, k, mask) {
  const groups = Math.ceil(n / 4096), T = G.buf(4 * groups);
  const c1 = `${B(0, 'a', 'f32')}${B(1, 'b', 'f32')}${B(2, 'T', 'f32', true)}${mask ? B(3, 'm', 'f32') : ''}var<workgroup> w: array<f32, 64>;
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) l: u32) { var s = 0.0; let o = g.x * 4096u + 64u * l;
  for (var q = o; q < min(o + 64u, ${n}u); q++) { s += ${mask ? 'select(0.0, a[q] * b[q], m[q] != 0.0)' : 'a[q] * b[q]'}; } w[l] = s; workgroupBarrier();
  if (l == 0u) { var t = 0.0; for (var q = 0u; q < 64u; q++) { t += w[q]; } T[g.x] = t; } }`;
  const c2 = `${B(0, 'T', 'f32')}${B(1, 'S', 'f32', true)}var<workgroup> w: array<f32, 64>;
@compute @workgroup_size(64) fn main(@builtin(local_invocation_index) l: u32) { var s = 0.0; for (var q = l; q < ${groups}u; q += 64u) { s += T[q]; } w[l] = s; workgroupBarrier();
  if (l == 0u) { var t = 0.0; for (var q = 0u; q < 64u; q++) { t += w[q]; } S[${k}] = t; } }`;
  return [G.op(c1, mask ? [a, b, T, mask] : [a, b, T], groups), G.op(c2, [T, S], 1)];
}
export const scalarOp = (G, S, body) => G.op(`${B(0, 'S', 'f32', true)}@compute @workgroup_size(1) fn main() { ${body} }`, [S], 1);
export const vecOp = vec;
export { B as binding };
/** y = M x, dense n x n by rows */
export const denseVec = (G, n, M, x, y) => G.op(`${B(0, 'M', 'f32')}${B(1, 'x', 'f32')}${B(2, 'y', 'f32', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { if (g.x >= ${n}u) { return; } var s = 0.0; for (var j = 0u; j < ${n}u; j++) { s += M[g.x * ${n}u + j] * x[j]; } y[g.x] = s; }`, [M, x, y], Math.ceil(n / 64));

// ------------------------------------------------------------------------------------------------ edge elements of order 2
/** cell products of S - k0^2 eps M for 20 complex unknowns: curl at 4 points, field at 14 points, tables from a buffer */
const hcurlWgsl = `${B(0, 'D', 'u32')}${B(1, 'G', 'vec4f')}${B(2, 'x', 'vec2f')}${B(3, 'E', 'vec2f', true)}${B(4, 'Q', 'vec4f')}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let e = g.x + g.y * 16384u; if (4u * e >= arrayLength(&G)) { return; }
  let a = G[4u * e]; let b = G[4u * e + 1u]; let c = G[4u * e + 2u]; let d = G[4u * e + 3u];
  let C = mat3x3f(a.x, a.y, a.z, a.y, a.w, b.x, a.z, b.x, b.y); let M = mat3x3f(b.z, b.w, c.x, b.w, c.y, c.z, c.x, c.z, c.w); let eps = d.xy;
  var u: array<vec2f, 20>; var y: array<vec2f, 20>; for (var i = 0u; i < 20u; i++) { u[i] = x[D[20u * e + i]]; y[i] = vec2f(0); }
  for (var q = 0u; q < 18u; q++) { var r = vec3f(0); var m = vec3f(0); let o = 20u * q;
    for (var i = 0u; i < 20u; i++) { let t = Q[o + i].xyz; r += t * u[i].x; m += t * u[i].y; }
    if (q < 4u) { r = C * r; m = C * m; } else { let p = -(M * r); let s = -(M * m); r = eps.x * p - eps.y * s; m = eps.x * s + eps.y * p; }
    for (var i = 0u; i < 20u; i++) { let t = Q[o + i].xyz; y[i] += vec2f(dot(t, r), dot(t, m)); } }
  for (var i = 0u; i < 20u; i++) { E[20u * e + i] = y[i]; } }`;
const gather2Wgsl = `${B(0, 'P', 'u32')}${B(1, 'Q', 'u32')}${B(2, 'E', 'vec2f')}${B(3, 'y', 'vec2f', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 16384u; if (i + 1u >= arrayLength(&P)) { return; } var s = vec2f(0); for (var q = P[i]; q < P[i + 1u]; q++) { s += E[Q[q]]; } y[i] = s; }`;
const rowsComplexWgsl = `${B(0, 'P', 'u32')}${B(1, 'J', 'u32')}${B(2, 'V', 'vec2f')}${B(3, 'x', 'vec2f')}${B(4, 'y', 'vec2f', true)}
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 16384u; if (i + 1u >= arrayLength(&P)) { return; } var s = vec2f(0); for (var q = P[i]; q < P[i + 1u]; q++) { let a = V[q]; let b = x[J[q]]; s += vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); } y[i] = s; }`;
export function edgeOperator(G, M, kind) {
  const b0 = G.bytes, { n, nc } = M;
  if (kind === 'rows') { const v = new Float32Array(2 * M.nnz); for (let q = 0; q < M.nnz; q++) { v[2 * q] = M.re[q]; v[2 * q + 1] = M.im[q]; } const P = G.buf(Uint32Array.from(M.rowptr)), J = G.buf(Uint32Array.from(M.colidx)), V = G.buf(v); return { bytes: G.bytes - b0, make: (x, y) => [G.op(rowsComplexWgsl, [P, J, V, x, y], ...g2(n))] }; }
  const g = new Float32Array(16 * nc), t = new Float32Array(4 * 360); for (let e = 0; e < nc; e++) for (let i = 0; i < 14; i++) g[16 * e + i] = M.met[14 * e + i];
  for (let q = 0; q < 18; q++) for (let i = 0; i < 20; i++) for (let d = 0; d < 3; d++) t[4 * (20 * q + i) + d] = q < 4 ? M.curl[3 * (20 * q + i) + d] : M.mass[3 * (20 * (q - 4) + i) + d];
  const ptr = new Uint32Array(n + 1), list = new Uint32Array(20 * nc); for (const v of M.dofs) ptr[v + 1]++; for (let i = 0; i < n; i++) ptr[i + 1] += ptr[i]; const at = ptr.slice(); for (let q = 0; q < 20 * nc; q++) list[at[M.dofs[q]]++] = q;
  const D = G.buf(Uint32Array.from(M.dofs)), Ge = G.buf(g), Q = G.buf(t), E = G.buf(160 * nc), P = G.buf(ptr), L = G.buf(list);
  return { bytes: G.bytes - b0, make: (x, y) => [G.op(hcurlWgsl, [D, Ge, x, E, Q], ...g2(nc)), G.op(gather2Wgsl, [P, L, E, y], ...g2(n))] };
}
