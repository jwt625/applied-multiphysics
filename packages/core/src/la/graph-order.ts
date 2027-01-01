// SPDX-License-Identifier: GPL-3.0-or-later
// Elimination orders from the graph of a symmetric matrix, without coordinates (DevLog-100, wave 1; prototype and study:
// bench/scale/nd.mjs, DevLog/research/factor-study.md). Written from the published descriptions.
//   1. Unknowns with equal neighbours (the components of a vector field at a node) are joined: one vertex with a weight.
//   2. Minimum degree gives an order; the operations of its factor are counted on the joined graph (column counts after
//      J. R. Gilbert, E. G. Ng and B. W. Peyton, SIAM J. Matrix Anal. Appl. 15, 1075 (1994), here with weights).
//   3. When the factor is large for the size of its graph, nested dissection is tried as well: multilevel vertex separators
//      (heavy-edge matching; growing from several starts on the coarsest graph; node moves on every level: G. Karypis and
//      V. Kumar, SIAM J. Sci. Comput. 20, 359 (1998); C. Ashcraft and J. W. H. Liu, SIAM J. Matrix Anal. Appl. 19, 816
//      (1998)), parts below LEAF unknowns and the separators ordered by minimum degree. The order with fewer operations is taken.
//   4. Children of the elimination tree are visited so that the stack of update matrices stays smallest (J. W. H. Liu, ACM
//      Trans. Math. Softw. 12, 249 (1986)). This changes no entry of the factor.
// Same pattern, same order: ties are broken by position and the random numbers are our own. Orders of the last patterns are kept.
import { amdOrder } from './sparse.mjs';

export interface Pattern { n: number; rowptr: Int32Array; colidx: Int32Array }
/** Graph without loops. vw: unknowns per vertex; ew: edges of the finest graph that an edge stands for. */
interface Graph { n: number; xadj: Int32Array; adj: Int32Array; vw: Int32Array; ew: Int32Array }
interface Joined { G: Graph; /** unknown -> vertex */ of: Int32Array; /** unknowns of vertex g: list[start[g]] to list[start[g + 1] - 1], rising */ start: Int32Array; list: Int32Array }
/** Sizes of the factor of an order: entries of L, sum of squared column counts, entries of the stack of update matrices. */
export interface OrderSize { nnzL: number; flops: number; stack: number }

/** Unknowns of a part that is no longer divided. */
const LEAF = 600;
/** Below this number of entries of the matrix minimum degree is taken as it is: the rest costs more than it can save. */
const SMALL = 4e5;
/** Dissection is tried when the operations with minimum degree exceed this many per edge of the joined graph: it costs a
 *  fixed time per edge, and that has to come back in the factor (measured, DevLog/lanes/2026-12-31-elimination-orders.md). */
const TRY_FLOPS_PER_EDGE = 20000;
/** Parts with at least 1 / LARGE of all unknowns decide about the size of the factor: more starts and passes, and several
 *  searches on the graph coarsened to MIDDLE vertices. Their number grows with the operations that are at stake: one for
 *  every SEARCH_FLOPS per edge, 2 to 8. */
const LARGE = 16, MIDDLE = 2000, PASSES = 3, TRIES = 6, PATIENCE = 100, SEARCH_FLOPS = 5000;
/** The same for smaller parts. */
const FEW_PASSES = 2, FEW_TRIES = 3, FEW_PATIENCE = 80;
/** Vertices of the coarsest graph; largest share of a side; weight of unequal sides against a small separator; moves without
 *  gain that are always allowed. */
const COARSEST = 80, LEAN = 0.6, IMBALANCE = 1, LEAST_PATIENCE = 25;

// ---- joined graph ---------------------------------------------------------------------------------------------------

/** One hash per row, and one of the whole pattern. */
function rowHashes(pat: Pattern): { rows: Int32Array; all: string } {
  const { n, rowptr, colidx } = pat, rows = new Int32Array(n); let a = 17, b = 29;
  for (let i = 0; i < n; i++) {
    const end = rowptr[i + 1]!; let h = end - rowptr[i]!;
    for (let p = rowptr[i]!; p < end; p++) { h = Math.imul(h ^ colidx[p]!, 0x9e3779b1); h ^= h >>> 15; }
    rows[i] = h; a = Math.imul(a ^ h, 0x85ebca6b); a ^= a >>> 13; b = (Math.imul(b, 31) + h) | 0;
  }
  return { rows, all: `${n}:${rowptr[n]}:${a >>> 0}:${b >>> 0}` };
}

/** Joins unknowns with equal rows (a full pattern holds the diagonal, so they are neighbours of each other). */
function join(pat: Pattern, hash: Int32Array): Joined {
  const { n, rowptr, colidx } = pat, of = new Int32Array(n), first = new Int32Array(n), next = new Int32Array(n);
  let size = 16; while (size < 2 * n) size *= 2;
  const head = new Int32Array(size).fill(-1); let m = 0;
  for (let i = 0; i < n; i++) {
    const h = hash[i]! & (size - 1), p0 = rowptr[i]!, len = rowptr[i + 1]! - p0; let g = head[h]!;
    for (; g >= 0; g = next[g]!) {
      const j = first[g]!, q0 = rowptr[j]!;
      if (hash[j] !== hash[i] || rowptr[j + 1]! - q0 !== len) continue;
      let k = 0; while (k < len && colidx[p0 + k] === colidx[q0 + k]) k++;
      if (k === len) break;
    }
    if (g < 0) { g = m++; first[g] = i; next[g] = head[h]!; head[h] = g; }
    of[i] = g;
  }
  const start = new Int32Array(m + 1), vw = new Int32Array(m), list = new Int32Array(n);
  for (let i = 0; i < n; i++) vw[of[i]!]!++;
  for (let g = 0; g < m; g++) start[g + 1] = start[g]! + vw[g]!;
  const at = start.slice(0, m); for (let i = 0; i < n; i++) list[at[of[i]!]!++] = i;
  let room = 0; for (let g = 0; g < m; g++) room += rowptr[first[g]! + 1]! - rowptr[first[g]!]!;
  const xadj = new Int32Array(m + 1), adj = new Int32Array(room), mark = new Int32Array(m).fill(-1); let q = 0;
  for (let g = 0; g < m; g++) {
    const i = first[g]!; mark[g] = g;
    for (let p = rowptr[i]!; p < rowptr[i + 1]!; p++) { const c = of[colidx[p]!]!; if (mark[c] !== g) { mark[c] = g; adj[q++] = c; } }
    xadj[g + 1] = q;
  }
  return { G: { n: m, xadj, adj: adj.slice(0, q), vw, ew: new Int32Array(q).fill(1) }, of, start, list };
}

// ---- size of the factor of an order, children sorted -------------------------------------------------------------------

/** order: new -> vertex. Gives the sizes and the same elimination with its children in the order of the smallest stack. */
function treeOrder(G: Graph, order: Int32Array): OrderSize & { order: Int32Array } {
  const { n, xadj, adj, vw } = G, inv = new Int32Array(n), up = new Int32Array(n).fill(-1), anc = new Int32Array(n).fill(-1);
  for (let k = 0; k < n; k++) inv[order[k]!] = k;
  for (let k = 0; k < n; k++) {
    const v = order[k]!;
    for (let p = xadj[v]!; p < xadj[v + 1]!; p++) for (let i = inv[adj[p]!]!; i !== -1 && i < k;) { const t = anc[i]!; anc[i] = k; if (t === -1) up[i] = k; i = t; }
  }
  // postorder; from here on everything is numbered by it
  const head = new Int32Array(n).fill(-1), next = new Int32Array(n).fill(-1), stack = new Int32Array(n), post = new Int32Array(n);
  for (let j = n - 1; j >= 0; j--) if (up[j] !== -1) { next[j] = head[up[j]!]!; head[up[j]!] = j; }
  let k = 0;
  for (let r = 0; r < n; r++) {
    if (up[r] !== -1) continue;
    let top = 0; stack[0] = r;
    while (top >= 0) { const v = stack[top]!, c = head[v]!; if (c === -1) { post[k++] = v; top--; } else { head[v] = next[c]!; stack[++top] = c; } }
  }
  const back = anc, parent = new Int32Array(n), w = new Int32Array(n);
  for (let j = 0; j < n; j++) back[post[j]!] = j;
  for (let j = 0; j < n; j++) { const q = up[post[j]!]!; parent[j] = q === -1 ? -1 : back[q]!; post[j] = order[post[j]!]!; }
  for (let j = 0; j < n; j++) { inv[post[j]!] = j; w[j] = vw[post[j]!]!; }
  // rows of every column with their weights
  const count = new Float64Array(n), leaf = new Int32Array(n).fill(-1), most = new Int32Array(n).fill(-1), prev = new Int32Array(n).fill(-1), root = new Int32Array(n);
  for (let j = 0; j < n; j++) { if (leaf[j] === -1) count[j] = w[j]!; for (let i = j; i !== -1 && leaf[i] === -1; i = parent[i]!) leaf[i] = j; root[j] = j; }
  for (let j = 0; j < n; j++) {
    const q = parent[j]!, v = post[j]!; if (q !== -1) count[q]! -= w[j]!;
    for (let p = xadj[v]!; p < xadj[v + 1]!; p++) {
      const i = inv[adj[p]!]!; if (i <= j || leaf[j]! <= most[i]!) continue;
      most[i] = leaf[j]!; const last = prev[i]!; prev[i] = j; count[j]! += w[i]!;
      if (last === -1) continue;
      let c = last; while (c !== root[c]) c = root[c]!;
      for (let s = last; s !== c;) { const t = root[s]!; root[s] = c; s = t; }
      count[c]! -= w[i]!;
    }
    if (q !== -1) root[j] = q;
  }
  let nnzL = 0, flops = 0; const kids = new Int32Array(n);
  for (let j = 0; j < n; j++) {
    const c = count[j]!, m = w[j]!, q = parent[j]!; if (q !== -1) { count[q]! += c; kids[q]!++; }
    nnzL += m * c - (m * (m - 1)) / 2; flops += m * c * c - c * m * (m - 1) + ((m - 1) * m * (2 * m - 1)) / 6;
  }
  // chains of columns that one front eliminates; its update matrix is that of the last one
  const lead = new Int32Array(n), rest = new Float64Array(n), need = new Float64Array(n), sorted: number[] = [];
  for (let j = 0; j < n; j++) lead[j] = j > 0 && parent[j - 1] === j && kids[j] === 1 && count[j - 1] === count[j]! + w[j - 1]! ? lead[j - 1]! : j;
  head.fill(-1); next.fill(-1); let stackSize = 0;
  // head[first column of a chain]: its children (last columns of their chains), in falling order of need - rest
  for (let j = 0; j < n; j++) {
    if (j + 1 < n && lead[j + 1] === lead[j]) continue;
    const f = lead[j]!; sorted.length = 0;
    for (let c = head[f]!; c !== -1; c = next[c]!) sorted.push(c);
    sorted.sort((a, b) => need[b]! - rest[b]! - (need[a]! - rest[a]!) || a - b);
    let top = 0, high = 0;
    for (const c of sorted) { high = Math.max(high, top + need[c]!); top += rest[c]!; }
    rest[j] = (count[j]! - w[j]!) ** 2; need[j] = Math.max(high, rest[j]!);
    head[f] = -1; for (let i = sorted.length - 1; i >= 0; i--) { next[sorted[i]!] = head[f]!; head[f] = sorted[i]!; }
    const q = parent[j]!; if (q === -1) stackSize = Math.max(stackSize, need[j]!); else { next[j] = head[q]!; head[q] = j; }
  }
  const out = new Int32Array(n); k = 0;
  for (let r = 0; r < n; r++) {
    if (parent[r] !== -1) continue;
    let top = 0; stack[0] = r;
    while (top >= 0) {
      const j = stack[top]!, f = lead[j]!, c = head[f]!;
      if (c !== -1) { head[f] = next[c]!; stack[++top] = c; } else { for (let i = f; i <= j; i++) out[k++] = post[i]!; top--; }
    }
  }
  return { order: out, nnzL, flops, stack: stackSize };
}

// ---- vertex separators ------------------------------------------------------------------------------------------------

/** Binary heap of vertices, largest key first. */
class Heap {
  n = 0; readonly key: Int32Array; private h: Int32Array; private at: Int32Array;
  constructor(size: number) { this.key = new Int32Array(size); this.h = new Int32Array(size); this.at = new Int32Array(size).fill(-1); }
  get top(): number { return this.h[0]!; }
  clear(): void { for (let i = 0; i < this.n; i++) this.at[this.h[i]!] = -1; this.n = 0; }
  /** adds v or changes its key */
  put(v: number, k: number): void {
    const i = this.at[v]!;
    if (i < 0) { this.key[v] = k; this.up(this.n++, v, k); return; }
    const old = this.key[v]!; if (k === old) return;
    this.key[v] = k; if (k > old) this.up(i, v, k); else this.down(i, v, k);
  }
  remove(v: number): void {
    const i = this.at[v]!; if (i < 0) return;
    this.at[v] = -1; const u = this.h[--this.n]!; if (u === v) return;
    const k = this.key[u]!; if (k > this.key[v]!) this.up(i, u, k); else this.down(i, u, k);
  }
  private up(i: number, v: number, k: number): void {
    const { h, at, key } = this;
    while (i > 0) { const p = (i - 1) >> 1, u = h[p]!; if (key[u]! >= k) break; h[i] = u; at[u] = i; i = p; }
    h[i] = v; at[v] = i;
  }
  private down(i: number, v: number, k: number): void {
    const { h, at, key, n } = this;
    for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && key[h[c + 1]!]! > key[h[c]!]!) c++; const u = h[c]!; if (key[u]! <= k) break; h[i] = u; at[u] = i; i = c; }
    h[i] = v; at[v] = i;
  }
}

/** Dissection of one graph; the work arrays are made once and shared by all its parts. */
class Dissection {
  private seed = 1;
  private a: Int32Array; private b: Int32Array; private queue: Int32Array; private log: Int32Array; private lock: Uint8Array;
  private deg: [Int32Array, Int32Array]; private heaps: [Heap, Heap]; private w = new Float64Array(3);
  /** vertex -> number of its part; parts are numbered in the order of elimination */
  readonly part: Int32Array; parts = 0;
  private leaf: number; private searches: number; private all = 0; private large = true; /** cost of the separator found last */ private last = 0;
  constructor(G: Graph, leaf: number, searches: number) {
    const n = G.n; this.leaf = leaf; this.searches = searches; for (const x of G.vw) this.all += x; this.part = new Int32Array(n);
    this.a = new Int32Array(n); this.b = new Int32Array(n); this.queue = new Int32Array(n); this.log = new Int32Array(3 * n); this.lock = new Uint8Array(n);
    this.deg = [new Int32Array(n), new Int32Array(n)]; this.heaps = [new Heap(n), new Heap(n)];
    this.split(G, Int32Array.from({ length: n }, (_, i) => i));
  }
  private rnd(n: number): number { this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0; return Math.floor((this.seed / 4294967296) * n); }

  /** ids: vertices of the whole graph */
  private split(G: Graph, ids: Int32Array): void {
    let size = 0; for (let v = 0; v < G.n; v++) size += G.vw[v]!;
    if (size > this.leaf && G.n >= 8) {
      const where = this.separator(G, size, (this.large = size * LARGE >= this.all) ? this.searches : 1), count = [0, 0, 0]; for (let v = 0; v < G.n; v++) count[where[v]!]!++;
      if (count[0] && count[1]) {
        const A = this.cut(G, ids, where, 0, count[0]!), B = this.cut(G, ids, where, 1, count[1]!), sep = new Int32Array(count[2]!); let k = 0;
        for (let v = 0; v < G.n; v++) if (where[v] === 2) sep[k++] = ids[v]!;
        this.split(A.G, A.ids); this.split(B.G, B.ids);
        if (k) { for (const v of sep) this.part[v] = this.parts; this.parts++; }
        return;
      }
    }
    for (const v of ids) this.part[v] = this.parts;
    this.parts++;
  }

  private cut(G: Graph, ids: Int32Array, where: Uint8Array, s: number, m: number): { G: Graph; ids: Int32Array } {
    const { n, xadj, adj, vw, ew } = G, to = this.a, own = new Int32Array(m), x = new Int32Array(m + 1), w = new Int32Array(m); let k = 0, room = 0;
    for (let v = 0; v < n; v++) if (where[v] === s) { to[v] = k; own[k] = ids[v]!; w[k++] = vw[v]!; room += xadj[v + 1]! - xadj[v]!; }
    const a = new Int32Array(room), e = new Int32Array(room); let q = 0; k = 0;
    for (let v = 0; v < n; v++) {
      if (where[v] !== s) continue;
      for (let p = xadj[v]!; p < xadj[v + 1]!; p++) { const u = adj[p]!; if (where[u] === s) { a[q] = to[u]!; e[q++] = ew[p]!; } }
      x[++k] = q;
    }
    return { G: { n: m, xadj: x, adj: a.subarray(0, q), vw: w, ew: e.subarray(0, q) }, ids: own };
  }

  /** side 0 or 1 of every vertex, 2: separator. tries: searches on the graph coarsened to MIDDLE vertices, the best one is refined */
  private separator(G: Graph, total: number, tries: number): Uint8Array {
    if (G.n > MIDDLE || tries === 1) {
      const c = G.n > COARSEST ? this.coarsen(G, total) : null;
      if (!c || c.G.n > 0.92 * G.n) return this.start(G, total);
      const half = this.separator(c.G, total, tries), fine = new Uint8Array(G.n);
      for (let v = 0; v < G.n; v++) fine[v] = half[c.map[v]!]!;
      this.last = this.refine(G, fine, total); return fine;
    }
    let best = this.separator(G, total, 1), cost = this.last;
    for (let t = 1; t < tries; t++) { const other = this.separator(G, total, 1); if (this.last < cost) { cost = this.last; best = other; } }
    this.last = cost; return best;
  }

  /** joins pairs of neighbours, those with the heaviest edge for their weight first */
  private coarsen(G: Graph, total: number): { G: Graph; map: Int32Array } {
    const { n, xadj, adj, vw, ew } = G, mate = this.a, order = this.b, map = new Int32Array(n), most = Math.max(4, 0.015 * total);
    for (let i = 0; i < n; i++) { const j = this.rnd(i + 1); order[i] = order[j]!; order[j] = i; mate[i] = -1; }
    let nc = 0, single = -1;
    for (let k = 0; k < n; k++) {
      const v = order[k]!; if (mate[v]! >= 0) continue;
      let best = -1, bw = -1; const own = vw[v]!, end = xadj[v + 1]!;
      for (let p = xadj[v]!; p < end; p++) { const u = adj[p]!; if (mate[u]! >= 0) continue; const m = vw[u]!; if (m + own > most) continue; const r = ew[p]! / m; if (r > bw) { bw = r; best = u; } }
      if (best < 0 && xadj[v] === end) { if (single >= 0 && vw[single]! + own <= most) { mate[v] = single; mate[single] = v; map[v] = map[single]!; single = -1; continue; } single = v; }
      if (best < 0) best = v;
      mate[v] = best; mate[best] = v; map[v] = map[best] = nc++;
    }
    const x = new Int32Array(nc + 1), w = new Int32Array(nc), a = new Int32Array(adj.length), e = new Int32Array(adj.length), at = this.queue, lead = order; let q = 0;
    at.fill(-1, 0, nc); for (let v = n - 1; v >= 0; v--) lead[map[v]!] = v;
    for (let c = 0; c < nc; c++) {
      const begin = q, v0 = lead[c]!, v1 = mate[v0]!;
      for (let v = v0; ; v = v1) {
        w[c]! += vw[v]!;
        for (let p = xadj[v]!; p < xadj[v + 1]!; p++) { const u = map[adj[p]!]!; if (u === c) continue; const z = at[u]!; if (z >= begin) e[z]! += ew[p]!; else { at[u] = q; a[q] = u; e[q++] = ew[p]!; } }
        if (v === v1) break;
      }
      x[c + 1] = q;
    }
    return { map, G: { n: nc, xadj: x, adj: a.slice(0, q), vw: w, ew: e.slice(0, q) } };
  }

  /** half of the graph grown from a random vertex, several times; the best after moves is kept */
  private start(G: Graph, total: number): Uint8Array {
    const { n, xadj, adj, vw } = G, q = this.queue; let best: Uint8Array | null = null, cost = Infinity;
    for (let t = 0; t < (this.large ? TRIES : FEW_TRIES); t++) {
      const where = new Uint8Array(n).fill(1), seen = this.lock; seen.fill(0, 0, n); let have = 0, end = 1, v0 = 0;
      q[0] = this.rnd(n); seen[q[0]!] = 1;
      for (let i = 0; have < total / 2; i++) {
        if (i >= end) { while (v0 < n && seen[v0]) v0++; if (v0 === n) break; seen[v0] = 1; q[end++] = v0; }
        const v = q[i]!; where[v] = 0; have += vw[v]!;
        for (let p = xadj[v]!; p < xadj[v + 1]!; p++) { const u = adj[p]!; if (!seen[u]) { seen[u] = 1; q[end++] = u; } }
      }
      for (let v = 0; v < n; v++) if (where[v] === 0) for (let p = xadj[v]!; p < xadj[v + 1]!; p++) if (where[adj[p]!] === 1) { where[v] = 2; break; }
      const c = this.refine(G, where, total); if (c < cost) { cost = c; best = where; }
    }
    this.last = cost; return best!;
  }

  private cost(total: number): number { const w = this.w; return w[2]! * (1 + (IMBALANCE * Math.abs(w[0]! - w[1]!)) / total) + (w[0] === 0 || w[1] === 0 ? total : 0); }

  /** moves vertices of the separator to a side, their neighbours on the other side take their place; the best state is kept */
  private refine(G: Graph, where: Uint8Array, total: number): number {
    const { n, xadj, adj, vw } = G, { w, log, lock, deg, heaps } = this, [d0, d1] = deg, [h0, h1] = heaps;
    const limit = Math.max(LEAN * total, total / 2 + 1), patience = Math.min(this.large ? PATIENCE : FEW_PATIENCE, Math.max(LEAST_PATIENCE, n >> 3)); let cost = 0;
    w.fill(0); for (let v = 0; v < n; v++) w[where[v]!]! += vw[v]!;
    const enter = (v: number): void => {
      let a = 0, b = 0; for (let p = xadj[v]!; p < xadj[v + 1]!; p++) { const u = adj[p]!, s = where[u]!; if (s === 0) a += vw[u]!; else if (s === 1) b += vw[u]!; }
      d0[v] = a; d1[v] = b; if (!lock[v]) { h0.put(v, vw[v]! - b); h1.put(v, vw[v]! - a); }
    };
    for (let pass = 0; pass < (this.large ? PASSES : FEW_PASSES); pass++) {
      h0.clear(); h1.clear(); lock.fill(0, 0, n);
      for (let v = 0; v < n; v++) if (where[v] === 2) enter(v);
      const begin = this.cost(total); cost = begin; let since = 0, len = 0, keep = 0;
      while (since < patience) {
        while (h0.n && w[0]! + vw[h0.top]! > limit) h0.remove(h0.top);
        while (h1.n && w[1]! + vw[h1.top]! > limit) h1.remove(h1.top);
        if (!h0.n && !h1.n) break;
        const g0 = h0.n ? h0.key[h0.top]! : -Infinity, g1 = h1.n ? h1.key[h1.top]! : -Infinity, s = g0 > g1 || (g0 === g1 && w[0]! <= w[1]!) ? 0 : 1, o = 1 - s;
        const v = heaps[s]!.top, mine = deg[s]!, other = deg[o]!, to = heaps[o]!, same = heaps[s]!;
        h0.remove(v); h1.remove(v); where[v] = s; lock[v] = 1; w[2]! -= vw[v]!; w[s]! += vw[v]!; log[len++] = 4 * v + 2;
        for (let p = xadj[v]!; p < xadj[v + 1]!; p++) {
          const u = adj[p]!, side = where[u]!;
          if (side === 2) { mine[u]! += vw[v]!; if (!lock[u]) to.put(u, vw[u]! - mine[u]!); }
          else if (side === o) {
            where[u] = 2; w[o]! -= vw[u]!; w[2]! += vw[u]!; log[len++] = 4 * u + o; enter(u);
            for (let q = xadj[u]!; q < xadj[u + 1]!; q++) { const x = adj[q]!; if (where[x] === 2 && x !== u) { other[x]! -= vw[u]!; if (!lock[x]) same.put(x, vw[x]! - other[x]!); } }
          }
        }
        const c = this.cost(total); if (c < cost) { cost = c; keep = len; since = 0; } else since++;
      }
      while (len > keep) { const e = log[--len]!, v = e >> 2, old = e & 3; w[where[v]!]! -= vw[v]!; where[v] = old; w[old]! += vw[v]!; }
      if (!(cost < begin)) break;
    }
    return cost;
  }
}

/** Dissection order of the joined graph (new -> vertex). Vertices with very many neighbours come last, as in amdOrder. */
function dissect(G: Graph, leaf: number, unknowns: number, searches: number): Int32Array {
  const { n, xadj, adj, vw } = G, dense = Math.max(16, 10 * Math.sqrt(unknowns)), side = new Uint8Array(n); let many = 0;
  for (let v = 0; v < n; v++) { if (xadj[v + 1]! - xadj[v]! <= dense / 4) continue; let d = vw[v]! - 1; for (let p = xadj[v]!; p < xadj[v + 1]!; p++) d += vw[adj[p]!]!; if (d > dense) { side[v] = 1; many++; } }
  let H = G, ids: Int32Array | null = null;
  if (many) {
    const to = new Int32Array(n), own = new Int32Array(n - many), x = new Int32Array(n - many + 1), a = new Int32Array(adj.length); let k = 0, q = 0;
    for (let v = 0; v < n; v++) if (!side[v]) { to[v] = k; own[k++] = v; }
    for (let i = 0; i < k; i++) { const v = own[i]!; for (let p = xadj[v]!; p < xadj[v + 1]!; p++) if (!side[adj[p]!]) a[q++] = to[adj[p]!]!; x[i + 1] = q; }
    H = { n: k, xadj: x, adj: a.slice(0, q), vw: Int32Array.from(own, (v) => vw[v]!), ew: new Int32Array(q).fill(1) }; ids = own;
  }
  const out = new Int32Array(n); let k = 0;
  if (H.n) {
    const { part, parts } = new Dissection(H, leaf, searches);
    // every part alone, by minimum degree: one call for the graph without the edges between parts
    const x = new Int32Array(H.n + 1), a = new Int32Array(H.adj.length); let q = 0;
    for (let v = 0; v < H.n; v++) { for (let p = H.xadj[v]!; p < H.xadj[v + 1]!; p++) if (part[H.adj[p]!] === part[v]) a[q++] = H.adj[p]!; x[v + 1] = q; }
    const inner = amdOrder({ n: H.n, rowptr: x, colidx: a.subarray(0, q), nnz: q }), at = new Int32Array(parts + 1);
    for (let v = 0; v < H.n; v++) at[part[v]! + 1]!++;
    for (let i = 0; i < parts; i++) at[i + 1]! += at[i]!;
    for (const v of inner) out[at[part[v]!]!++] = ids ? ids[v]! : v;
    k = H.n;
  }
  for (let v = 0; v < n; v++) if (side[v]) out[k++] = v;
  return out;
}

// ---- entries ------------------------------------------------------------------------------------------------------------

const expand = (J: Joined, order: Int32Array): Int32Array => { const out = new Int32Array(J.list.length); let k = 0; for (const g of order) for (let p = J.start[g]!; p < J.start[g + 1]!; p++) out[k++] = J.list[p]!; return out; };
/** order of the unknowns -> order of the vertices, each at the place of its first unknown (never more fill: the others then cost nothing) */
const shrink = (J: Joined, perm: Int32Array): Int32Array => { const n = J.G.n, out = new Int32Array(n), seen = new Uint8Array(n); let k = 0; for (const i of perm) { const g = J.of[i]!; if (!seen[g]) { seen[g] = 1; out[k++] = g; } } return out; };

/** Nested dissection on the graph of the matrix; perm new -> old. */
export function graphDissection(pat: Pattern, { leaf = LEAF, searches = 4 }: { leaf?: number; searches?: number } = {}): Int32Array {
  const J = join(pat, rowHashes(pat).rows);
  return expand(J, treeOrder(J.G, dissect(J.G, leaf, pat.n, searches)).order);
}

/** The same elimination with the children of its tree sorted for the smallest stack, and the sizes of its factor. */
export function smallStack(pat: Pattern, perm: Int32Array): OrderSize & { perm: Int32Array } {
  const J = join(pat, rowHashes(pat).rows), { order, ...size } = treeOrder(J.G, shrink(J, perm));
  return { ...size, perm: expand(J, order) };
}

const kept = new Map<string, Int32Array>();
/** Patterns whose order is kept, and unknowns of all of them together (4 bytes each). */
const KEEP = 8, KEEP_UNKNOWNS = 2e6;

/** Order with the fewest operations that is worth its time: minimum degree, or dissection for large factors. perm new -> old. */
export function eliminationOrder(pat: Pattern, { small = SMALL, tryAbove = TRY_FLOPS_PER_EDGE }: { small?: number; tryAbove?: number } = {}): Int32Array {
  if (pat.rowptr[pat.n]! < small || !pat.n) return amdOrder(pat as Parameters<typeof amdOrder>[0]);
  const { rows, all } = rowHashes(pat), key = `${all}:${tryAbove}`, old = kept.get(key);
  if (old) { kept.delete(key); kept.set(key, old); return old; }
  const J = join(pat, rows), edges = J.G.adj.length;
  let best = treeOrder(J.G, shrink(J, amdOrder(pat as Parameters<typeof amdOrder>[0])));
  if (best.flops > tryAbove * edges) {
    const searches = Math.min(8, Math.max(2, Math.round(best.flops / (SEARCH_FLOPS * edges)))), d = treeOrder(J.G, dissect(J.G, LEAF, pat.n, searches));
    if (d.flops < best.flops) best = d;
  }
  const perm = expand(J, best.order);
  kept.set(key, perm);
  let sum = 0; for (const p of kept.values()) sum += p.length;
  for (const [k, p] of kept) { if (kept.size <= KEEP && sum <= KEEP_UNKNOWNS) break; if (k === key) break; kept.delete(k); sum -= p.length; }
  return perm;
}
