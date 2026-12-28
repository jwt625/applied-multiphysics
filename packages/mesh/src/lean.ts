// SPDX-License-Identifier: GPL-3.0-or-later
// Leaning walls of a layer stack (lane solids-a, 2026-12-28; Stack.lean of @amp/geom). The stack keeps its one 2D mesh;
// every plane between two layers gets its own places of the nodes: a wall that leans has moved along its normal by
// (height from the plane where its sketch is drawn) x tan(angle), a corner lies where the moved walls cross, and the
// nodes between the walls follow (see `follow`). Inside a layer the places go linearly from one
// plane to the next, so a straight wall stays plane and a wall on a circle is a cone. An upright wall of a layer that
// meets the plane holds its place; where nothing holds a line of the overlay it moves along, also into the next layer.

import { type Curve, type Mesh, type Stack, deriv, detmath } from '@amp/geom';

const mm = (x: number): string => `${Number(x.toPrecision(6))}`;

/** Movement of every 2D node (vertices and mid nodes, 2 numbers each) at the lower plane of layer j; null: nothing moves. */
export type PlaneShift = Float64Array | null;

/** The movement at all planes between layers (0 = bottom of the first layer ... nL = top of the last). */
export function leanShifts(st: Stack, m2: Mesh, N: number): PlaneShift[] {
  const ov = st.overlay, nL = st.layers.length, lean = st.lean!, X = m2.nodes, scale = detmath.hyp2(ov.bbox[2] - ov.bbox[0], ov.bbox[3] - ov.bbox[1]);
  const dom = (f: number, k: number): number => (f >= 0 ? st.dom3[f * nL + k]! : -1);
  const V = ov.vertices, tol = 1e-9 * scale;
  // segments of the 2D mesh per boundary, and the straight or curved piece each lies on
  const p2 = m2.cells.type === 'tri6', fn = p2 ? 3 : 2, F = m2.facets.conn, byB = new Map<number, number[]>();
  ov.edges.forEach((e, i) => { const l = byB.get(e.boundary); if (l) l.push(i); else byB.set(e.boundary, [i]); });
  const onEdge: Array<Array<{ v: number; mid: boolean }>> = ov.edges.map(() => []);
  m2.facets.boundary.forEach((b, s) => {
    const list = byB.get(b)!, a = F[fn * s]!, c = F[fn * s + 1]!, x = 0.5 * (X[2 * a]! + X[2 * c]!), y = 0.5 * (X[2 * a + 1]! + X[2 * c + 1]!);
    let e = list[0]!;
    if (list.length > 1) { let best = Infinity; for (const i of list) { const d = Math.max(away(ov.edges[i]!.curve, X[2 * a]!, X[2 * a + 1]!), away(ov.edges[i]!.curve, X[2 * c]!, X[2 * c + 1]!)) + 1e-6 * away(ov.edges[i]!.curve, x, y); if (d < best) { best = d; e = i; } } }
    onEdge[e]!.push({ v: a, mid: false }, { v: c, mid: false });
    if (p2) onEdge[e]!.push({ v: F[fn * s + 2]!, mid: true });
  });
  const fill = follow(m2, N);
  const out: PlaneShift[] = [], offs: Float64Array[] = [];
  for (let j = 0; j <= nL; j++) {
    // place of the wall on every line of the overlay, to the left of the line; NaN where no wall holds it
    const off = new Float64Array(ov.edges.length).fill(NaN);
    let moves = false;
    ov.edges.forEach((e, i) => {
      for (const k of [j - 1, j]) {
        if (k < 0 || k >= nL || dom(e.left, k) === dom(e.right, k)) continue;
        const L = st.layers[k]!, t = lean[i * nL + k]!, atDrawn = (L.drawn ?? 'top') === 'top' ? j === k + 1 : j === k;
        const o = t === 0 || atDrawn ? 0 : t * (L.z[1] - L.z[0]);
        if (!Number.isNaN(off[i]!) && Math.abs(off[i]! - o) > tol) {
          const p = V[2 * e.v0]!, q = V[2 * e.v0 + 1]!;
          throw new Error(`mesh: stack ${st.id}: the layers '${st.layers[j - 1]!.id}' and '${st.layers[j]!.id}' share the wall '${ov.entities.boundaries[e.boundary]!.id.replace(/^bnd:/, '')}' near (${mm(p)}, ${mm(q)}) m, but where they meet a slope puts it ${mm(Math.abs(off[i]! - o))} m away from the other. Draw the two layers so that their outlines meet, or slope them alike`);
        }
        off[i] = o;
        if (o !== 0) moves = true;
      }
    });
    offs.push(off);
    if (!moves) { out.push(null); continue; }
    const d = new Float64Array(X.length), held = new Uint8Array(N);
    // corners: where the moved walls cross
    const at = new Map<number, Array<{ n: [number, number]; o: number; arc: boolean }>>();
    ov.edges.forEach((e, i) => {
      if (Number.isNaN(off[i]!)) return;
      for (const [v, t] of [[e.v0, 0], [e.v1, 1]] as const) {
        const g = deriv(e.curve, t), h = detmath.hyp2(g[0], g[1]), l = at.get(v) ?? [];
        l.push({ n: [-g[1] / h, g[0] / h], o: off[i]!, arc: e.curve.kind !== 'line' });
        at.set(v, l);
      }
    });
    const corner = new Map<number, [number, number]>();
    for (const [v, l] of at) {
      let a = 0, b = 0, best = 0;
      for (let i = 0; i < l.length; i++) for (let k = i + 1; k < l.length; k++) { const c = Math.abs(l[i]!.n[0] * l[k]!.n[1] - l[i]!.n[1] * l[k]!.n[0]); if (c > best) { best = c; a = i; b = k; } }
      const p = l[a]!, q = l[b]!, det = p.n[0] * q.n[1] - p.n[1] * q.n[0];
      const s: [number, number] = best > 1e-6 ? [(p.o * q.n[1] - q.o * p.n[1]) / det, (q.o * p.n[0] - p.o * q.n[0]) / det] : [p.o * p.n[0], p.o * p.n[1]];
      const where = `mesh: stack ${st.id}: at the corner (${mm(V[2 * v]!)}, ${mm(V[2 * v + 1]!)}) m`;
      for (const w of l) {
        if (Math.abs(s[0] * w.n[0] + s[1] * w.n[1] - w.o) > tol) throw new Error(`${where} the walls lean so that they no longer meet in one corner; give walls in one line the same slope`);
        if (w.arc && detmath.hyp2(s[0] - w.o * w.n[0], s[1] - w.o * w.n[1]) > tol) throw new Error(`${where} a round wall meets a wall of another slope; there the round wall would end at another angle. Let the round wall run on smoothly into its neighbours, with the same slope`);
      }
      corner.set(v, s);
    }
    ov.edges.forEach((e, i) => {
      if (Number.isNaN(off[i]!)) return;
      const c = e.curve, s0 = corner.get(e.v0)!, s1 = corner.get(e.v1)!;
      if (c.kind === 'arc' && off[i] !== 0 && !(c.r - Math.sign(c.a1 - c.a0) * off[i]! > 1e-3 * c.r)) throw new Error(`mesh: stack ${st.id}: the slope closes the round wall of radius ${mm(c.r)} m within its layer`);
      for (const { v, mid } of onEdge[i]!) {
        const x = X[2 * v]!, y = X[2 * v + 1]!;
        if (c.kind === 'line') {
          const ux = c.b[0] - c.a[0], uy = c.b[1] - c.a[1], t = ((x - c.a[0]) * ux + (y - c.a[1]) * uy) / (ux * ux + uy * uy);
          d[2 * v] = (1 - t) * s0[0] + t * s1[0]; d[2 * v + 1] = (1 - t) * s0[1] + t * s1[1];
        } else if (c.kind === 'arc') {
          const h = detmath.hyp2(x - c.c[0], y - c.c[1]), w = -Math.sign(c.a1 - c.a0) * off[i]! / h;
          d[2 * v] = w * (x - c.c[0]); d[2 * v + 1] = w * (y - c.c[1]);
        }
        if (!mid) held[v] = 1;
      }
    });
    fill(d, held);
    // mid nodes that no wall holds: with the ends of their side
    if (p2) {
      const wall = new Uint8Array(X.length / 2), T = m2.cells.conn;
      ov.edges.forEach((_, i) => { if (!Number.isNaN(off[i]!)) for (const q of onEdge[i]!) if (q.mid) wall[q.v] = 1; });
      for (let t = 0; t < T.length; t += 6) for (const [a, b, c] of [[0, 1, 3], [1, 2, 4], [2, 0, 5]] as const) {
        const v = T[t + c]!;
        if (!wall[v]) for (const k of [0, 1]) d[2 * v + k] = 0.5 * (d[2 * T[t + a]! + k]! + d[2 * T[t + b]! + k]!);
      }
    }
    out.push(d);
  }
  // a plane whose own walls stay where they are lets the nodes between them follow the plane next to it, so that the cells of
  // the layer stand upright
  const takes = (j: number, i: number): boolean => !out[j] && !!out[i] && offs[j]!.every((o, e) => Number.isNaN(o) || o === offs[i]![e]);
  for (let j = 1; j <= nL; j++) if (takes(j, j - 1)) out[j] = out[j - 1]!;
  for (let j = nL - 1; j >= 0; j--) if (takes(j, j + 1)) out[j] = out[j + 1]!;
  return out;
}

/** Distance of a point from the line or circle under a curve and from its ends' range; for the choice between pieces. */
function away(c: Curve, x: number, y: number): number {
  if (c.kind === 'line') {
    const ux = c.b[0] - c.a[0], uy = c.b[1] - c.a[1], t = Math.min(1, Math.max(0, ((x - c.a[0]) * ux + (y - c.a[1]) * uy) / (ux * ux + uy * uy)));
    return detmath.hyp2(x - c.a[0] - t * ux, y - c.a[1] - t * uy);
  }
  if (c.kind === 'arc') {
    const lo = Math.min(c.a0, c.a1), hi = Math.max(c.a0, c.a1), turn = 2 * Math.PI;
    let a = detmath.atan2(y - c.c[1], x - c.c[0]);
    while (a < lo - 1e-9) a += turn;
    while (a - turn >= lo - 1e-9) a -= turn;
    return Math.abs(detmath.hyp2(x - c.c[0], y - c.c[1]) - c.r) + (a > hi + 1e-9 ? Math.min(a - hi, lo + turn - a) * c.r : 0);
  }
  return 0;
}

/**
 * Fills the movement of the nodes that are not held, on the straight triangles. The held ones go their way in small steps,
 * and every step solves a Laplace equation on the triangles as they are then: the nodes follow a flow, which does not turn
 * a triangle over, where one large step does at a corner that points into the domain. Small triangles and those already
 * pressed together resist more, so that the large ones give way.
 */
function follow(m: Mesh, N: number): (d: Float64Array, held: Uint8Array) => void {
  const n = m.cells.type === 'tri6' ? 6 : 3, C = m.cells.conn, nT = C.length / n, X = m.nodes, T = new Int32Array(3 * nT);
  for (let t = 0; t < nT; t++) for (let i = 0; i < 3; i++) T[3 * t + i] = C[n * t + i]!;
  const area = (P: Float64Array, t: number): number => { const a = 2 * T[3 * t]!, b = 2 * T[3 * t + 1]!, c = 2 * T[3 * t + 2]!; return (P[b]! - P[a]!) * (P[c + 1]! - P[a + 1]!) - (P[c]! - P[a]!) * (P[b + 1]! - P[a + 1]!); };
  const A0 = Float64Array.from({ length: nT }, (_, t) => area(X, t)), W = new Float64Array(3 * nT);
  let edge = Infinity;
  for (let t = 0; t < nT; t++) for (let i = 0; i < 3; i++) { const a = T[3 * t + i]!, b = T[3 * t + ((i + 1) % 3)]!; edge = Math.min(edge, detmath.hyp2(X[2 * a]! - X[2 * b]!, X[2 * a + 1]! - X[2 * b + 1]!)); }
  return (d, held) => {
    let far = 0;
    for (let v = 0; v < N; v++) if (held[v]) far = Math.max(far, Math.abs(d[2 * v]!), Math.abs(d[2 * v + 1]!));
    const steps = Math.min(40, Math.max(1, Math.ceil((4 * far) / edge))), P = Float64Array.from(X), diag = new Float64Array(N);
    const mul = (x: Float64Array, y: Float64Array): void => {
      y.fill(0);
      for (let t = 0; t < nT; t++) for (let i = 0; i < 3; i++) { const a = T[3 * t + ((i + 1) % 3)]!, b = T[3 * t + ((i + 2) % 3)]!, s = W[3 * t + i]! * (x[a]! - x[b]!); y[a]! += s; y[b]! -= s; }
      for (let v = 0; v < N; v++) if (held[v]) y[v] = 0;
    };
    for (let step = 1; step <= steps; step++) {
      diag.fill(0);
      for (let t = 0; t < nT; t++) {
        const D = Math.max(area(P, t), 1e-3 * A0[t]!), g = A0[t]! / (D * D * D);
        for (let i = 0; i < 3; i++) {
          // the side opposite of corner c, with the cotangent there
          const c = T[3 * t + i]!, a = T[3 * t + ((i + 1) % 3)]!, b = T[3 * t + ((i + 2) % 3)]!;
          const w = g * ((P[2 * a]! - P[2 * c]!) * (P[2 * b]! - P[2 * c]!) + (P[2 * a + 1]! - P[2 * c + 1]!) * (P[2 * b + 1]! - P[2 * c + 1]!));
          W[3 * t + i] = w; diag[a]! += w; diag[b]! += w;
        }
      }
      for (const k of [0, 1]) {
        const x = new Float64Array(N), r = new Float64Array(N), p = new Float64Array(N), q = new Float64Array(N), z = (v: number) => r[v]! / (diag[v]! > 0 ? diag[v]! : 1);
        for (let v = 0; v < N; v++) if (held[v]) x[v] = d[2 * v + k]! / steps;
        mul(x, r);
        let rz = 0;
        for (let v = 0; v < N; v++) { r[v] = -r[v]!; p[v] = z(v); rz += r[v]! * p[v]!; }
        const stop = 1e-20 * rz;
        for (let it = 0; it < 10 * N && rz > stop; it++) {
          mul(p, q);
          let pq = 0;
          for (let v = 0; v < N; v++) pq += p[v]! * q[v]!;
          if (!(pq > 0)) break;
          const al = rz / pq;
          let next = 0;
          for (let v = 0; v < N; v++) { x[v]! += al * p[v]!; r[v]! -= al * q[v]!; next += r[v]! * z(v); }
          for (let v = 0; v < N; v++) p[v] = z(v) + (next / rz) * p[v]!;
          rz = next;
        }
        for (let v = 0; v < N; v++) P[2 * v + k]! += x[v]!;
      }
    }
    for (let v = 0; v < N; v++) if (!held[v]) for (const k of [0, 1]) d[2 * v + k] = P[2 * v + k]! - X[2 * v + k]!;
  };
}
