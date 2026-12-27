// 3D finger capacitor on a graded tensor grid of hex8 cells, solved by the repo electrostatics kernel.
import { solveElectrostatics } from '../../../../../packages/physics/src/electrostatics/index.ts';
import { makeMesh } from '../../../../../packages/physics/src/common/mesh.ts';
type Any = any;
const um = 1e-6;
/** Mesh rules. n: cells per finger and per gap (cosine graded to the edges); ox, tm: cells in oxide and metal; r: growth. */
export const LEVELS: Any[] = [
  { n: 4, ox: 2, tm: 1, r: 2.0, m: 2 }, { n: 6, ox: 3, tm: 2, r: 1.7, m: 3 }, { n: 8, ox: 4, tm: 2, r: 1.5, m: 4 },
  { n: 16, ox: 8, tm: 4, r: 1.25, m: 8 }, { n: 32, ox: 16, tm: 8, r: 1.12, m: 16 },
];
export const DEF = { finger: 3.3, gap: 3.3, length: 100, end: 3.3, kGround: 0.66, tox: 0.55, t: 0.2, eps_si: 11.6, eps_ox: 3.78, spine: 10, lineGap: 6.6, stub: 100, side: 100, zwin: 250 };
const cosine = (a: number, b: number, n: number) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * (1 - Math.cos(Math.PI * i / n)) / 2);
/** cells growing from a (first cell h) to b */
function grow(a: number, b: number, h: number, r: number): number[] {
  const L = Math.abs(b - a), s = Math.sign(b - a), d = [0];
  for (let c = h; d.at(-1)! < L; c *= r) d.push(d.at(-1)! + c);
  const k = L / d.at(-1)!;
  return d.map((x) => a + s * x * k);
}
const both = (a: number, b: number, h: number, r: number) => { const m = (a + b) / 2; return [...grow(a, m, h, r), ...grow(b, m, h, r)]; };
export const uniq = (v: number[]) => { const s = [...v].sort((a, b) => a - b), o: number[] = []; for (const x of s) if (!o.length || x - o.at(-1)! > 1e-6) o.push(x); return o; };

/** Tensor-grid solve (um). owner(x,y): conductor index at the cell centre in the metal layer, or -1. t = 0: sheets at z = 0. */
export async function solveGrid(xs: number[], ys: number[], zs: number[], epsOf: (z: number) => number, owner: (x: number, y: number) => number, t: number, names: string[], groundIdx: number) {
  const NX = xs.length, NY = ys.length, NZ = zs.length;
  const nodes = new Float64Array(3 * NX * NY * NZ);
  for (let k = 0, q = 0; k < NZ; k++) for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) { nodes[q++] = xs[i]! * um; nodes[q++] = ys[j]! * um; nodes[q++] = zs[k]! * um; }
  const mid = (g: number[], i: number) => (g[i]! + g[i + 1]!) / 2;
  const own = new Int8Array((NX - 1) * (NY - 1));
  for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) own[i + (NX - 1) * j] = owner(mid(xs, i), mid(ys, j));
  const ks = zs.findIndex((z) => Math.abs(z) < 1e-9);
  const inMetal = (k: number) => t > 0 && mid(zs, k) > 0 && mid(zs, k) < t;
  const conn = new Int32Array(8 * (NX - 1) * (NY - 1) * (NZ - 1)), eps = new Float64Array((NX - 1) * (NY - 1) * (NZ - 1));
  const fc: number[] = [], fb: number[] = [];
  let c = 0;
  for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    const n = i + NX * (j + NY * k), a = [n, n + 1, n + 1 + NX, n + NX], o = own[i + (NX - 1) * j]!;
    if (o >= 0 && (inMetal(k) || (t === 0 && k === ks))) { // conductor: bottom face, and for thick metal the top and all sides (all 8 nodes are on conductor cells)
      fc.push(...a); fb.push(o);
      if (t > 0) { fc.push(...a.map((v) => v + NX * NY)); fb.push(o); continue; }
    }
    for (let q = 0; q < 4; q++) { conn[8 * c + q] = a[q]!; conn[8 * c + q + 4] = a[q]! + NX * NY; }
    eps[c++] = epsOf(mid(zs, k));
  }
  const mesh: Any = makeMesh({ dim: 3, nodes, cells: { type: 'hex8', conn: conn.slice(0, 8 * c), domain: new Int32Array(c) }, facets: { type: 'quad4', conn: Int32Array.from(fc), boundary: Int32Array.from(fb) }, entities: { domains: [{ id: 'dom:all' }], boundaries: names.map((x) => ({ id: `bnd:${x}` })) } } as Any);
  const t0 = performance.now();
  const sol: Any = await solveElectrostatics({ mesh, epsR: eps.slice(0, c), terminals: names.filter((_, i) => i !== groundIdx).map((id) => ({ id, select: [`bnd:${id}`] })), ...(groundIdx >= 0 ? { ground: [`bnd:${names[groundIdx]}`] } : {}), solver: 'amg-pcg' });
  return { C: Array.from(sol.C as Float64Array), dof: sol.stats.dof as number, ms: Math.round(performance.now() - t0) };
}

export function zGrid(l: Any, g: Any): number[] {
  const h0 = Math.min(g.finger * (1 - Math.cos(Math.PI / l.n)) / 2, g.tox / 2);
  return uniq([...grow(-g.tox, -g.zwin, h0, l.r), ...cosine(-g.tox, 0, l.ox), ...(g.t > 0 ? cosine(0, g.t, l.tm) : []), ...grow(g.t, g.zwin, h0, l.r)]);
}
/** N finger pairs. full = 3D device; section = middle of the overlap, 1 um thick slab with the same x and z grid (F per um). */
export async function fingers(N: number, level: number, kind: 'full' | 'section', o: Any = {}) {
  const g = { ...DEF, ...o }, l = LEVELS[level], p = g.finger + g.gap, W = 2 * N * p - g.gap, X = W / 2, G = X + g.kGround * W;
  const h0 = g.finger * (1 - Math.cos(Math.PI / l.n)) / 2;
  const xs: number[] = [];
  for (let i = 0; i < 2 * N; i++) { const a = -X + i * p; xs.push(...cosine(a, a + g.finger, l.n)); if (i < 2 * N - 1) xs.push(...cosine(a + g.finger, a + p, l.n)); }
  for (const s of [-1, 1]) xs.push(...both(s * X, s * G, h0, l.r), ...grow(s * G, s * (G + g.side), 2 * h0, l.r));
  const xg = uniq(xs), zg = zGrid(l, g), fing = (x: number) => { const i = Math.floor((x + X) / p); return x > -X && x < X && x + X - i * p < g.finger ? i % 2 : -1; };
  const epsOf = (z: number) => (z > 0 ? 1 : z > -g.tox ? g.eps_ox : g.eps_si), names = ['res', 'feed', 'gnd'];
  if (kind === 'section') { const r = await solveGrid(xg, [0, 1], zg, epsOf, (x) => (Math.abs(x) > G ? 2 : fing(x)), g.t, names, 2); return { ...r, Cm: -r.C[1]! }; }
  const H = (g.length + g.end) / 2, Yp = H + g.spine, Yg = Yp + g.lineGap; // pad inner edge, pad outer edge, ground start on the line side
  const wl = g.gap / 2 + g.finger, gl = wl + 2 * g.finger; // 4.95 and 11.55 um: the 10 um line and 6.6 um gap snapped to finger edges
  const tip = g.length - H, ys: number[] = [];
  ys.push(...both(-tip, tip, 0.5, l.r));
  for (const s of [-1, 1]) ys.push(...cosine(s * tip, s * H, l.m), ...both(s * H, s * Yp, 1, l.r), ...cosine(s * Yp, s * Yg, l.m), ...grow(s * Yg, s * (Yg + g.stub), 2, l.r));
  const own = (x: number, y: number) => {
    const ax = Math.abs(x), ay = Math.abs(y), side = y < 0 ? 0 : 1;
    if (ay > Yp) return ax < wl ? side : ay > Yg && ax > gl ? 2 : ax > G ? 2 : -1;
    if (ax > G) return 2;
    if (ax > X) return -1;
    if (ay > H) return side;
    const f = fing(x);
    return f === 0 ? (y < tip ? 0 : -1) : f === 1 ? (y > -tip ? 1 : -1) : -1;
  };
  const yg = uniq(ys), r = await solveGrid(xg, yg, zg, epsOf, own, g.t, names, 2);
  return { ...r, Cm: -r.C[1]!, Cg: r.C[0]! + r.C[1]!, grid: [xg.length, yg.length, zg.length] };
}
/** Exact test: infinite comb, equal width and gap, sheets between half spaces: C = eps0 (1 + eps) / 2 per finger pair cell and length. */
export async function combTest(level: number, eps: number) {
  const l = LEVELS[level], c = cosine(-1.65, 1.65, l.n).filter((x) => x > -1e-9);
  const xs = uniq([...c, ...cosine(1.65, 4.95, l.n), ...c.map((x) => 6.6 - x)]);
  const g = { ...DEF, t: 0, zwin: 60 };
  const r = await solveGrid(xs, [0, 1], zGrid(l, g), (z) => (z > 0 ? 1 : eps), (x) => (x < 1.65 ? 0 : x > 4.95 ? 1 : -1), 0, ['a', 'b'], -1);
  return -r.C[1]! / um / (8.8541878128e-12 * (1 + eps) / 2) - 1;
}
