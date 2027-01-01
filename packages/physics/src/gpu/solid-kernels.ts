// SPDX-License-Identifier: GPL-3.0-or-later
// WebGPU kernels for solids of tet10 cells and for conjugate gradients with multigrid, 32 bit (first built and measured
// in packages/rt/bench/fem, DevLog/research/gpu-study.md). Every kernel gets its count as a number (u.n): the length of a
// buffer can be larger than its content, and a write behind the end lands on the last entry where a driver clamps it.
import { EDGE, POINTS, curvedTable } from './solid-cells.ts';

const B = (i: number, name: string, type: string, rw = false): string => `@group(0) @binding(${i}) var<storage, ${rw ? 'read_write' : 'read'}> ${name}: array<${type}>;\n`;
const U = (i: number): string => `struct U { n: u32, a: f32, b: f32, c: f32 } @group(0) @binding(${i}) var<uniform> u: U;\n`;
const MAIN = '@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) g: vec3u) { let i = g.x + g.y * 16384u; if (i >= u.n) { return; }\n';
const each = (n: number, f: (i: number) => string): string => Array.from({ length: n }, (_, i) => f(i)).join('');

const LAW = `fn law(l: u32, H: mat3x3f) -> mat3x3f { let e = array<f32, 6>(H[0].x, H[1].y, H[2].z, H[1].z + H[2].y, H[0].z + H[2].x, H[0].y + H[1].x);
  var s: array<f32, 6>; for (var i = 0u; i < 6u; i++) { var t = 0.0; for (var j = 0u; j < 6u; j++) { t += D[36u * l + 6u * i + j] * e[j]; } s[i] = t; }
  return mat3x3f(s[0], s[5], s[4], s[5], s[1], s[3], s[4], s[3], s[2]); }\n`;
const ISO = 'var s = mu * (H + transpose(H)); let tr = la * (H[0].x + H[1].y + H[2].z); s[0].x += tr; s[1].y += tr; s[2].z += tr;';
const LOAD = 'var n: array<vec3f, 10>; for (var a = 0u; a < 10u; a++) { let q = 3u * C[10u * c + a]; n[a] = vec3f(x[q], x[q + 1u], x[q + 2u]); } let z0 = n[0]; for (var a = 0u; a < 10u; a++) { n[a] -= z0; }\n  var y: array<vec3f, 10>;\n';
const STORE = 'for (var a = 0u; a < 10u; a++) { let o = 30u * c + 3u * a; E[o] = y[a].x; E[o + 1u] = y[a].y; E[o + 2u] = y[a].z; } }';

/** forces of the straight cells: C cells, G geometry, x, E forces, [D tensors]. u.n cells */
export const straightWgsl = (tensors: boolean): string => `${B(0, 'C', 'u32')}${B(1, 'G', 'vec4f')}${B(2, 'x', 'f32')}${B(3, 'E', 'f32', true)}${U(4)}${tensors ? B(5, 'D', 'f32') + LAW : ''}${MAIN}
  let c = i; ${LOAD} let g0 = G[3u * c]; let g1 = G[3u * c + 1u]; let g2 = G[3u * c + 2u];
  let J = mat3x3f(g0.xyz, vec3f(g0.w, g1.xy), vec3f(g1.zw, g2.x)); let la = g2.y; let mu = g2.z; var S: array<mat3x3f, 4>;
  ${each(4, (v) => { const d = (j: number): string => (j === v ? `3.0 * n[${j}]` : `4.0 * n[${EDGE[v]![j]}] - n[${j}]`); return `{ let z = ${d(0)}; let H = mat3x3f(${[1, 2, 3].map((j) => `${d(j)} - z`).join(', ')}) * transpose(J);
    ${tensors ? `if (mu < 0.0) { S[${v}] = la * law(u32(-mu) - 1u, H); } else { ${ISO} S[${v}] = s; }` : `${ISO} S[${v}] = s;`} }\n`; })}
  let sum = S[0] + S[1] + S[2] + S[3];
  ${each(4, (v) => { const add = (j: number, s: string): string => (j === v ? `y[${j}] += 3.0 * ${s};` : `y[${EDGE[v]![j]}] += 4.0 * ${s}; y[${j}] -= ${s};`); return `{ let T = (0.2 * (S[${v}] + sum)) * J; ${[1, 2, 3].map((j) => add(j, `T[${j - 1}]`)).join(' ')} let z = -(T[0] + T[1] + T[2]); ${add(0, 'z')} }\n`; })}
  ${STORE}`;

/** forces of the curved cells (numbers u.a to u.a + u.n): Q has 3 vec4 per point (inverse Jacobian, det x weight, lambda, mu) */
export const curvedWgsl = (tensors: boolean): string => {
  const t = curvedTable(), p = t.rule.pts, L = each(POINTS, (q) => { const [x, y, z] = [p[3 * q]!, p[3 * q + 1]!, p[3 * q + 2]!]; return `${q ? ', ' : ''}vec4f(${[1 - x - y - z, x, y, z].map((v) => v.toFixed(12)).join(', ')})`; });
  const pairs = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]] as const;
  return `${B(0, 'C', 'u32')}${B(1, 'Q', 'vec4f')}${B(2, 'x', 'f32')}${B(3, 'E', 'f32', true)}${U(4)}${tensors ? B(5, 'D', 'f32') + LAW : ''}const PT = array<vec4f, ${POINTS}>(${L});\n${MAIN}
  let c = i + u32(u.a); ${LOAD} var pt = PT;
  for (var q = 0u; q < ${POINTS}u; q++) { let g0 = Q[3u * (${POINTS}u * i + q)]; let g1 = Q[3u * (${POINTS}u * i + q) + 1u]; let g2 = Q[3u * (${POINTS}u * i + q) + 2u]; let l = pt[q];
    let J = mat3x3f(g0.xyz, vec3f(g0.w, g1.xy), vec3f(g1.zw, g2.x)); let w = g2.y; let la = g2.z; let mu = g2.w;
    ${each(4, (k) => `let d${k} = (4.0 * l[${k}] - 1.0) * n[${k}] + 4.0 * (${[0, 1, 2, 3].filter((j) => j !== k).map((j) => `l[${j}] * n[${EDGE[k]![j]}]`).join(' + ')});\n`)}
    let H = mat3x3f(d1 - d0, d2 - d0, d3 - d0) * transpose(J); ${tensors ? `var s: mat3x3f; if (mu < 0.0) { s = law(u32(-mu) - 1u, H); } else { s = mu * (H + transpose(H)); let tr = la * (H[0].x + H[1].y + H[2].z); s[0].x += tr; s[1].y += tr; s[2].z += tr; }` : ISO}
    let T = (w * s) * J; let t1 = T[0]; let t2 = T[1]; let t3 = T[2]; let t0 = -(t1 + t2 + t3);
    ${each(4, (k) => `y[${k}] += (4.0 * l[${k}] - 1.0) * t${k}; `)}${pairs.map(([a, b], j) => `y[${4 + j}] += 4.0 * (l[${b}] * t${a} + l[${a}] * t${b});`).join(' ')} }
  ${STORE}`;
};

/** y = (or y -=) sum of the cell forces of each node; the upper three bits of P say which components supports hold (result 0) */
export const gatherWgsl = (sub: boolean): string => `${B(0, 'P', 'u32')}${B(1, 'Q', 'u32')}${B(2, 'E', 'f32')}${B(3, 'y', 'f32', true)}${U(4)}${MAIN}
  let p = P[i]; var s = vec3f(0); for (var q = p & 0x1fffffffu; q < (P[i + 1u] & 0x1fffffffu); q++) { let o = Q[q]; s += vec3f(E[o], E[o + 1u], E[o + 2u]); }
  s = select(s, vec3f(0), vec3<bool>((p & 0x20000000u) != 0u, (p & 0x40000000u) != 0u, (p & 0x80000000u) != 0u));
  ${[0, 1, 2].map((d) => `y[3u * i + ${d}u] ${sub ? '-' : ''}= s[${d}];`).join(' ')} }`;

/** to the corners: residual of a corner and half of that of its middle nodes. N corner -> node, I free unknown of each component */
export const restrictWgsl = `${B(0, 'N', 'u32')}${B(1, 'P', 'u32')}${B(2, 'Q', 'u32')}${B(3, 'I', 'u32')}${B(4, 'r', 'f32')}${B(5, 'y', 'f32', true)}${U(6)}${MAIN}
  let o = 3u * N[i]; var s = vec3f(r[o], r[o + 1u], r[o + 2u]); var h = vec3f(0); for (var q = P[i]; q < P[i + 1u]; q++) { let m = 3u * Q[q]; h += vec3f(r[m], r[m + 1u], r[m + 2u]); } s += 0.5 * h;
  for (var d = 0u; d < 3u; d++) { let j = I[3u * i + d]; if (j != 0xffffffffu) { y[j] = s[d]; } } }`;
/** back from the corners: z = P c, held components 0 (bits of P) */
export const prolongWgsl = `${B(0, 'W', 'vec2u')}${B(1, 'I', 'u32')}${B(2, 'c', 'f32')}${B(3, 'z', 'f32', true)}${B(4, 'P', 'u32')}${U(5)}fn at(j: u32) -> f32 { if (j == 0xffffffffu) { return 0.0; } return c[j]; }
${MAIN}  let w = W[i]; let p = P[i]; for (var d = 0u; d < 3u; d++) { z[3u * i + d] = select(0.5 * (at(I[3u * w.x + d]) + at(I[3u * w.y + d])), 0.0, (p & (0x20000000u << d)) != 0u); } }`;

/** sparse rows: '=' y = A x, '-' y -= A x */
export const rowsWgsl = (mode: '=' | '-'): string => `${B(0, 'P', 'u32')}${B(1, 'J', 'u32')}${B(2, 'V', 'f32')}${B(3, 'x', 'f32')}${B(4, 'y', 'f32', true)}${U(5)}${MAIN}
  var s = 0.0; for (var q = P[i]; q < P[i + 1u]; q++) { s += V[q] * x[J[q]]; } y[i] ${mode === '=' ? '' : '-'}= s; }`;
/** y = M x, full matrix by rows */
export const fullWgsl = `${B(0, 'M', 'f32')}${B(1, 'x', 'f32')}${B(2, 'y', 'f32', true)}${U(3)}${MAIN}  var s = 0.0; for (var j = 0u; j < u.n; j++) { s += M[i * u.n + j] * x[j]; } y[i] = s; }`;

/** first step of the smoother: d = b m r, then x = d or x += d */
export const firstWgsl = (zero: boolean): string => `${B(0, 'd', 'f32', true)}${B(1, 'r', 'f32')}${B(2, 'm', 'f32')}${B(3, 'x', 'f32', true)}${U(4)}${MAIN}  let t = u.b * m[i] * r[i]; d[i] = t; x[i] ${zero ? '' : '+'}= t; }`;
/** next step: d = a d + b m r, x += d */
export const nextWgsl = `${B(0, 'd', 'f32', true)}${B(1, 'r', 'f32')}${B(2, 'm', 'f32')}${B(3, 'x', 'f32', true)}${U(4)}${MAIN}  let t = u.a * d[i] + u.b * m[i] * r[i]; d[i] = t; x[i] += t; }`;
export const copyWgsl = `${B(0, 'a', 'f32', true)}${B(1, 'b', 'f32')}${U(2)}${MAIN}  a[i] = b[i]; }`;
export const addWgsl = `${B(0, 'a', 'f32', true)}${B(1, 'b', 'f32')}${U(2)}${MAIN}  a[i] += b[i]; }`;
export const zeroWgsl = `${B(0, 'a', 'f32', true)}${U(1)}${MAIN}  a[i] = 0.0; }`;
/** a = m b (power steps) */
export const scaleWgsl = `${B(0, 'a', 'f32', true)}${B(1, 'b', 'f32')}${B(2, 'm', 'f32')}${U(3)}${MAIN}  a[i] = m[i] * b[i]; }`;

/** sum a b into entry k of S: sums per group, then one group adds them */
export const dotWgsl = `${B(0, 'a', 'f32')}${B(1, 'b', 'f32')}${B(2, 'T', 'f32', true)}${U(3)}var<workgroup> w: array<f32, 64>;
@compute @workgroup_size(64) fn main(@builtin(workgroup_id) g: vec3u, @builtin(local_invocation_index) l: u32) { var s = 0.0; let o = g.x * 4096u + 64u * l;
  for (var q = o; q < min(o + 64u, u.n); q++) { s += a[q] * b[q]; } w[l] = s; workgroupBarrier();
  if (l == 0u) { var t = 0.0; for (var q = 0u; q < 64u; q++) { t += w[q]; } T[g.x] = t; } }`;
export const sumWgsl = (k: number): string => `${B(0, 'T', 'f32')}${B(1, 'S', 'f32', true)}${U(2)}var<workgroup> w: array<f32, 64>;
@compute @workgroup_size(64) fn main(@builtin(local_invocation_index) l: u32) { var s = 0.0; for (var q = l; q < u.n; q += 64u) { s += T[q]; } w[l] = s; workgroupBarrier();
  if (l == 0u) { var t = 0.0; for (var q = 0u; q < 64u; q++) { t += w[q]; } S[${k}] = t; } }`;

/**
 * Entries of S: 0 r.z, 1 p.q, 2 new r.z, 3 r.r, 4 alpha, 5 beta, 6 not positive definite, 7 iterations,
 * 8 wanted r.r, then |r|^2 of each iteration of a batch */
export const HIST = 9;
/** Once r.r is small enough x stays as it is: how many steps are handed over at once depends on the time they take, and the answer must not. */
export const alphaWgsl = `${B(0, 'S', 'f32', true)}@compute @workgroup_size(1) fn main() { if (S[7] > 0.0 && S[3] <= S[8]) { S[4] = 0.0; } else if (S[1] > 0.0) { S[4] = S[0] / S[1]; } else { S[4] = 0.0; S[6] = 1.0; } }`;
export const betaWgsl = `${B(0, 'S', 'f32', true)}@compute @workgroup_size(1) fn main() { S[5] = select(0.0, S[2] / S[0], S[0] > 0.0); S[0] = S[2]; let k = u32(S[7]); S[${HIST}u + k % 32u] = S[3]; S[7] = f32(k + 1u); }`;
export const stepWgsl = `${B(0, 'x', 'f32', true)}${B(1, 'p', 'f32')}${B(2, 'r', 'f32', true)}${B(3, 'q', 'f32')}${B(4, 'S', 'f32')}${U(5)}${MAIN}  x[i] += S[4] * p[i]; r[i] -= S[4] * q[i]; }`;
export const turnWgsl = `${B(0, 'p', 'f32', true)}${B(1, 'z', 'f32')}${B(2, 'S', 'f32')}${U(3)}${MAIN}  p[i] = z[i] + S[5] * p[i]; }`;

/** every kernel of a solve */
export const kernels = (tensors: boolean): string[] => [straightWgsl(tensors), curvedWgsl(tensors), gatherWgsl(true), gatherWgsl(false), restrictWgsl, prolongWgsl, rowsWgsl('='), rowsWgsl('-'), fullWgsl, firstWgsl(true), firstWgsl(false), nextWgsl,
  copyWgsl, addWgsl, zeroWgsl, scaleWgsl, dotWgsl, ...[0, 1, 2, 3].map(sumWgsl), alphaWgsl, betaWgsl, stepWgsl, turnWgsl];
