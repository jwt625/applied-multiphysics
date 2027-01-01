// SPDX-License-Identifier: GPL-3.0-or-later
// Prototype of nested dissection on the graph of a matrix, without coordinates (DevLog-100, job 0C): unknowns with equal
// neighbours are joined, the graph is halved by a multilevel vertex separator (heavy-edge matching, growing from several
// starts on the coarsest graph, node moves after Fiduccia and Mattheyses on every level; G. Karypis and V. Kumar, SIAM J.
// Sci. Comput. 20, 359 (1998); C. Ashcraft and J. W. H. Liu, SIAM J. Matrix Anal. Appl. 19, 816 (1998)), small parts are
// ordered by minimum degree. Written from the published descriptions. Same input, same answer (own random numbers).
import { amdOrder, analyze } from '../../src/la/sparse.mjs';

let seed = 1;
const rnd = (n) => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return Math.floor((seed / 4294967296) * n); };

/** graph without loops: {n, xadj, adj, vw, ew} */
function compress(pat) {
  const { n, rowptr, colidx } = pat, h = new Float64Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let p = rowptr[i]; p < rowptr[i + 1]; p++) s += (colidx[p] * 2654435.761) % 1048573; h[i] = s; }
  const first = new Map(), group = new Int32Array(n).fill(-1), members = []; let m = 0;
  for (let i = 0; i < n; i++) {
    const k = `${rowptr[i + 1] - rowptr[i]}:${h[i]}`, cand = first.get(k) ?? []; let g = -1;
    for (const c of cand) { let same = true; const o = rowptr[members[c][0]] - rowptr[i]; for (let p = rowptr[i]; p < rowptr[i + 1]; p++) if (colidx[p] !== colidx[p + o]) { same = false; break; } if (same) { g = c; break; } }
    if (g < 0) { g = m++; members.push([]); cand.push(g); first.set(k, cand); }
    group[i] = g; members[g].push(i);
  }
  const mark = new Int32Array(m).fill(-1), xadj = new Int32Array(m + 1), adj = [];
  for (let g = 0; g < m; g++) { const i = members[g][0]; mark[g] = g; for (let p = rowptr[i]; p < rowptr[i + 1]; p++) { const c = group[colidx[p]]; if (mark[c] !== g) { mark[c] = g; adj.push(c); } } xadj[g + 1] = adj.length; }
  return { members, G: { n: m, xadj, adj: Int32Array.from(adj), vw: Int32Array.from(members, (v) => v.length), ew: new Int32Array(adj.length).fill(1) } };
}

function coarsen(G) {
  const { n, xadj, adj, vw, ew } = G, match = new Int32Array(n).fill(-1), order = new Int32Array(n), map = new Int32Array(n); let total = 0;
  for (let i = 0; i < n; i++) { total += vw[i]; const j = rnd(i + 1); order[i] = order[j]; order[j] = i; }
  const most = Math.max(4, (1.5 * total) / 100); let nc = 0;
  for (let k = 0; k < n; k++) {
    const v = order[k]; if (match[v] >= 0) continue;
    let best = -1, bw = -1;
    for (let p = xadj[v]; p < xadj[v + 1]; p++) { const u = adj[p]; if (match[u] >= 0 || vw[u] + vw[v] > most) continue; const w = ew[p] / vw[u]; if (w > bw) { bw = w; best = u; } }
    if (best < 0) best = v;
    match[v] = best; match[best] = v; map[v] = map[best] = nc++;
  }
  const cx = new Int32Array(nc + 1), cv = new Int32Array(nc), ca = new Int32Array(adj.length), ce = new Int32Array(adj.length), at = new Int32Array(nc).fill(-1), done = new Uint8Array(n); let q = 0, c = 0;
  const head = new Int32Array(nc).fill(-1); for (let v = 0; v < n; v++) if (head[map[v]] < 0) head[map[v]] = v;
  for (c = 0; c < nc; c++) {
    const start = q, v0 = head[c];
    for (const v of match[v0] === v0 ? [v0] : [v0, match[v0]]) { cv[c] += vw[v]; done[v] = 1; for (let p = xadj[v]; p < xadj[v + 1]; p++) { const u = map[adj[p]]; if (u === c) continue; if (at[u] >= start) ce[at[u]] += ew[p]; else { at[u] = q; ca[q] = u; ce[q++] = ew[p]; } } }
    cx[c + 1] = q;
  }
  return { map, C: { n: nc, xadj: cx, adj: ca.slice(0, q), vw: cv, ew: ce.slice(0, q) } };
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  push(k, v) { const { k: K, v: V } = this; let i = K.length; K.push(k); V.push(v); while (i > 0) { const p = (i - 1) >> 1; if (K[p] >= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() { const { k: K, v: V } = this, k = K.pop(), v = V.pop(), n = K.length; if (!n) return; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] > K[c]) c++; if (K[c] <= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; }
}
const cost = (w, total) => w[2] * (1 + 0.5 * Math.abs(w[0] - w[1]) / total) + (w[0] === 0 || w[1] === 0 ? total : 0);

/** moves separator vertices into a part, their neighbours on the other side take their place; the best state is kept */
function refine(G, where, lean = 0.6, passes = 6) {
  const { n, xadj, adj, vw } = G, w = [0, 0, 0], deg = [new Int32Array(n), new Int32Array(n)], lock = new Uint8Array(n);
  for (let v = 0; v < n; v++) w[where[v]] += vw[v];
  const total = w[0] + w[1] + w[2], limit = Math.max(lean * total, total / 2 + 1), patience = Math.min(400, Math.max(40, n >> 3));
  const degrees = (v) => { let a = 0, b = 0; for (let p = xadj[v]; p < xadj[v + 1]; p++) { const u = adj[p]; if (where[u] === 0) a += vw[u]; else if (where[u] === 1) b += vw[u]; } deg[0][v] = a; deg[1][v] = b; };
  for (let pass = 0; pass < passes; pass++) {
    const H = [new Heap(), new Heap()]; lock.fill(0);
    const put = (v) => { H[0].push(vw[v] - deg[1][v], v); H[1].push(vw[v] - deg[0][v], v); };
    for (let v = 0; v < n; v++) if (where[v] === 2) { degrees(v); put(v); }
    const start = cost(w, total); let best = start, since = 0; const log = []; let keep = 0;
    while (since < patience) {
      const top = [0, 1].map((s) => { const h = H[s]; while (h.k.length) { const v = h.v[0], g = vw[v] - deg[1 - s][v]; if (where[v] !== 2 || lock[v] || g !== h.k[0] || w[s] + vw[v] > limit) h.pop(); else return g; } return -Infinity; });
      if (top[0] === -Infinity && top[1] === -Infinity) break;
      const s = top[0] > top[1] || (top[0] === top[1] && w[0] <= w[1]) ? 0 : 1, v = H[s].v[0]; H[s].pop();
      where[v] = s; lock[v] = 1; w[2] -= vw[v]; w[s] += vw[v]; log.push(v, 2);
      for (let p = xadj[v]; p < xadj[v + 1]; p++) {
        const u = adj[p];
        if (where[u] === 2) { deg[s][u] += vw[v]; if (!lock[u]) put(u); }
        else if (where[u] === 1 - s) {
          where[u] = 2; w[1 - s] -= vw[u]; w[2] += vw[u]; log.push(u, 1 - s); degrees(u); if (!lock[u]) put(u);
          for (let q = xadj[u]; q < xadj[u + 1]; q++) { const x = adj[q]; if (where[x] === 2 && x !== u) { deg[1 - s][x] -= vw[u]; if (!lock[x]) put(x); } }
        }
      }
      const c = cost(w, total); if (c < best) { best = c; keep = log.length; since = 0; } else since++;
    }
    while (log.length > keep) { const old = log.pop(), v = log.pop(); w[where[v]] -= vw[v]; where[v] = old; w[old] += vw[v]; }
    if (!(best < start)) break;
  }
  return cost(w, total);
}

function grow(G, tries) {
  const { n, xadj, adj, vw } = G; let total = 0; for (const x of vw) total += x; let best = null, bc = Infinity;
  for (let k = 0; k < tries; k++) {
    const where = new Uint8Array(n).fill(1), queue = [rnd(n)], seen = new Uint8Array(n); seen[queue[0]] = 1; let have = 0;
    for (let q = 0; have < total / 2; q++) { if (q >= queue.length) { let v = 0; while (v < n && seen[v]) v++; if (v === n) break; seen[v] = 1; queue.push(v); } const v = queue[q]; where[v] = 0; have += vw[v]; for (let p = xadj[v]; p < xadj[v + 1]; p++) if (!seen[adj[p]]) { seen[adj[p]] = 1; queue.push(adj[p]); } }
    for (let v = 0; v < n; v++) if (where[v] === 0) for (let p = xadj[v]; p < xadj[v + 1]; p++) if (where[adj[p]] === 1) { where[v] = 2; break; }
    const c = refine(G, where); if (c < bc) { bc = c; best = where; }
  }
  return best;
}

function separator(G, tries) {
  const levels = []; let H = G;
  while (H.n > 120) { const { map, C } = coarsen(H); if (C.n > 0.92 * H.n) break; levels.push({ H, map }); H = C; }
  let where = grow(H, tries);
  while (levels.length) { const { H: up, map } = levels.pop(), fine = new Uint8Array(up.n); for (let v = 0; v < up.n; v++) fine[v] = where[map[v]]; refine(up, fine); where = fine; }
  return where;
}

function part(G, where, s) {
  const { n, xadj, adj, vw, ew, ids } = G, loc = new Int32Array(n).fill(-1), id = []; let m = 0, k = 0;
  for (let v = 0; v < n; v++) if (where[v] === s) { loc[v] = m++; id.push(ids[v]); k += xadj[v + 1] - xadj[v]; }
  const x = new Int32Array(m + 1), a = new Int32Array(k), e = new Int32Array(k), w = new Int32Array(m); let q = 0;
  for (let v = 0; v < n; v++) { const i = loc[v]; if (i < 0) continue; w[i] = vw[v]; for (let p = xadj[v]; p < xadj[v + 1]; p++) { const j = loc[adj[p]]; if (j >= 0) { a[q] = j; e[q++] = ew[p]; } } x[i + 1] = q; }
  return { n: m, xadj: x, adj: a.slice(0, q), vw: w, ew: e.slice(0, q), ids: id };
}

/** minimum degree of a small graph with weights, as groups of unknowns */
function smallOrder(G, members, out) {
  const start = new Int32Array(G.n + 1); for (let i = 0; i < G.n; i++) start[i + 1] = start[i] + G.vw[i];
  const n = start[G.n], own = new Int32Array(n), rowptr = new Int32Array(n + 1), cols = [];
  for (let i = 0; i < G.n; i++) members[G.ids[i]].forEach((v, k) => { own[start[i] + k] = v; });
  for (let i = 0; i < G.n; i++) for (let k = start[i]; k < start[i + 1]; k++) { for (let j = start[i]; j < start[i + 1]; j++) cols.push(j); for (let p = G.xadj[i]; p < G.xadj[i + 1]; p++) for (let j = start[G.adj[p]]; j < start[G.adj[p] + 1]; j++) cols.push(j); rowptr[k + 1] = cols.length; }
  for (const i of n < 3 ? Array.from({ length: n }, (_, k) => k) : amdOrder({ n, rowptr, colidx: Int32Array.from(cols), nnz: cols.length })) out.push(own[i]);
}

/**
 * perm (new -> old). leaf: unknowns of a part that is no longer halved. sort(list of unknowns): order inside a separator,
 * default by minimum degree. tries: starts on the coarsest graph.
 */
export function graphDissection(pat, { leaf = 400, tries = 8, sort = null } = {}) {
  seed = 1; const { members, G } = compress(pat), out = []; G.ids = Array.from({ length: G.n }, (_, i) => i);
  const rec = (g) => {
    let size = 0; for (const x of g.vw) size += x;
    if (size <= leaf || g.n < 8) return smallOrder(g, members, out);
    const where = separator(g, tries), a = part(g, where, 0), b = part(g, where, 1);
    if (!a.n || !b.n) return smallOrder(g, members, out);
    const s = part(g, where, 2); g = null; rec(a); rec(b);
    if (sort) { const l = []; for (const v of s.ids) l.push(...members[v]); for (const v of sort(l)) out.push(v); } else smallOrder(s, members, out);
  };
  rec(G);
  if (out.length !== pat.n) throw new Error(`graphDissection: ${out.length} of ${pat.n}`);
  return Int32Array.from(out);
}

/** halves a list by the median along its longest side, down to `small`: neighbours in space stay neighbours in the order */
export function byPlace(xyz, small = 64) {
  const rec = (l) => {
    if (l.length <= small) return l; let ax = 0, size = -1;
    for (let d = 0; d < 3; d++) { let a = Infinity, b = -Infinity; for (const v of l) { const x = xyz[3 * v + d]; if (x < a) a = x; if (x > b) b = x; } if (b - a > size) { size = b - a; ax = d; } }
    const s = [...l].sort((p, q) => xyz[3 * p + ax] - xyz[3 * q + ax] || p - q), h = Math.max(1, Math.round(s.length / 2 / small)) * small;
    return [...rec(s.slice(0, h)), ...rec(s.slice(h))];
  };
  return rec;
}

/** the same elimination, children visited so that the stack of update matrices stays smallest (J. W. H. Liu, ACM TOMS 12, 249 (1986)) */
export function smallStack(pat, sym) {
  const { nsuper, superStart, Sp, childHead, childNext, superParent, perm } = sym, need = new Float64Array(nsuper), kids = Array.from({ length: nsuper }, () => []);
  const mu2 = (s) => (Sp[s + 1] - Sp[s] - (superStart[s + 1] - superStart[s])) ** 2;
  for (let s = 0; s < nsuper; s++) {
    for (let c = childHead[s]; c !== -1; c = childNext[c]) kids[s].push(c);
    kids[s].sort((a, b) => need[b] - mu2(b) - (need[a] - mu2(a)) || a - b); let top = 0, most = 0; for (const c of kids[s]) { most = Math.max(most, top + need[c]); top += mu2(c); } need[s] = Math.max(most, top, mu2(s));
  }
  const out = [], go = [], roots = []; for (let s = 0; s < nsuper; s++) if (superParent[s] === -1) roots.push(s);
  for (const r of roots) { go.push([r, 0]); while (go.length) { const t = go.at(-1); if (t[1] < kids[t[0]].length) go.push([kids[t[0]][t[1]++], 0]); else { go.pop(); for (let j = superStart[t[0]]; j < superStart[t[0] + 1]; j++) out.push(perm[j]); } } }
  return analyze(pat, { perm: Int32Array.from(out) });
}
