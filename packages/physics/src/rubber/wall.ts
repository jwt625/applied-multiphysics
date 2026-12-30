// SPDX-License-Identifier: GPL-3.0-or-later
// Rigid wall in the plane: chains of straight pieces and arcs. For a point in the frame of the wall: distance g (below 0
// inside the wall), arc length s along the chain, and the first and second derivatives of both. The pieces come from
// the line facets of the mesh: three nodes on an arc give the arc itself, so nothing is lost by the mesh of the wall.
import type { Mesh } from '@amp/spec/types';
import { NPC, facetsOn, nCells } from '../common/mesh.ts';

export interface Piece {
  a: [number, number]; b: [number, number];
  /** arc: centre and radius; the wall stands on the side of the centre (convex) or around it (hollow) */
  c?: [number, number]; r?: number; hollow?: boolean;
  /** arc length at a, and chain number */
  s0: number; chain: number;
}
export interface Wall { pieces: Piece[]; box: [number, number, number, number] }
export interface Near { g: number; s: number; chain: number; gx: number; gy: number; sx: number; sy: number; /** second derivatives xx, xy, yy */ hg: [number, number, number]; hs: [number, number, number] }

const len = (x: number, y: number): number => Math.hypot(x, y);

/** A straight line of pieces through points, the wall on the right of the way a -> b (so its free side is on the left). */
export function polylineWall(points: ReadonlyArray<readonly [number, number]>): Wall {
  const pieces: Piece[] = [];
  let s0 = 0;
  for (let i = 0; i + 1 < points.length; i++) { const a = points[i]!, b = points[i + 1]!; pieces.push({ a: [a[0], a[1]], b: [b[0], b[1]], s0, chain: 0 }); s0 += len(b[0] - a[0], b[1] - a[1]); }
  return finish(pieces);
}

function finish(pieces: Piece[]): Wall {
  const box: Wall['box'] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const p of pieces) for (const q of [p.a, p.b]) { box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[1]); }
  return { pieces, box };
}

/**
 * Wall from boundaries of a rigid body. The body is the cell next to each facet that is not in `solid` (cells of the
 * deformable physics); every facet must have one.
 */
export function wallFromMesh(m: Mesh, select: readonly string[], solid: Uint8Array, what: string): { wall: Wall; bodies: Set<number> } {
  const kf = NPC[m.facets.type], k = NPC[m.cells.type], fs = facetsOn(m, select), X = m.nodes, bodies = new Set<number>();
  const own = new Map<string, number>(), key = (a: number, b: number): string => (a < b ? `${a},${b}` : `${b},${a}`);
  for (const f of fs) own.set(key(m.facets.conn[kf * f]!, m.facets.conn[kf * f + 1]!), -1);
  for (let c = 0; c < nCells(m); c++) if (!solid[c]) for (let e = 0; e < 3; e++) { const q = key(m.cells.conn[k * c + e]!, m.cells.conn[k * c + (e + 1) % 3]!); if (own.has(q)) own.set(q, c); }
  // each facet with its body on the right
  const next = new Map<number, Array<{ a: number; b: number; mid: number }>>(), into = new Set<number>(), all: Array<{ a: number; b: number; mid: number }> = [];
  for (const f of fs) {
    let a = m.facets.conn[kf * f]!, b = m.facets.conn[kf * f + 1]!;
    const c = own.get(key(a, b))!;
    if (c < 0) throw new Error(`${what}: the wall has a piece without a body behind it. Draw the wall as a body that is not part of the physics, and select its boundaries`);
    bodies.add(m.cells.domain[c]!);
    let x = 0, y = 0;
    for (let i = 0; i < 3; i++) { const v = m.cells.conn[k * c + i]!; x += X[2 * v]! / 3; y += X[2 * v + 1]! / 3; }
    if ((X[2 * b]! - X[2 * a]!) * (y - X[2 * a + 1]!) - (X[2 * b + 1]! - X[2 * a + 1]!) * (x - X[2 * a]!) > 0) [a, b] = [b, a];
    const e = { a, b, mid: kf === 3 ? m.facets.conn[kf * f + 2]! : -1 }, l = next.get(a);
    all.push(e); into.add(b);
    if (l) l.push(e); else next.set(a, [e]);
  }
  const pieces: Piece[] = [], used = new Set<object>(), pt = (v: number): [number, number] => [X[2 * v]!, X[2 * v + 1]!];
  let chain = 0;
  for (const first of [...all.filter((e) => !into.has(e.a)), ...all]) {
    if (used.has(first)) continue;
    let s0 = 0;
    for (let e: (typeof all)[number] | undefined = first; e && !used.has(e); e = next.get(e.b)?.find((q) => !used.has(q))) {
      used.add(e);
      const p: Piece = { a: pt(e.a), b: pt(e.b), s0, chain }, arc = e.mid >= 0 ? circle(p.a, pt(e.mid), p.b) : null;
      if (arc) Object.assign(p, arc);
      pieces.push(p); s0 += size(p);
    }
    chain++;
  }
  return { wall: finish(pieces), bodies };
}

const size = (p: Piece): number => { const l = len(p.b[0] - p.a[0], p.b[1] - p.a[1]); return p.r ? 2 * p.r * Math.asin(Math.min(1, l / (2 * p.r))) : l; };

/** Circle through three points; null when they lie on a line (sagitta below 1e-7 of the chord). */
function circle(a: [number, number], m: [number, number], b: [number, number]): Pick<Piece, 'c' | 'r' | 'hollow'> | null {
  const bx = b[0] - a[0], by = b[1] - a[1], mx = m[0] - a[0], my = m[1] - a[1], cr = bx * my - by * mx, l2 = bx * bx + by * by;
  if (Math.abs(cr) < 1e-7 * l2) return null;
  const d = 2 * cr, m2 = mx * mx + my * my, ux = (my * l2 - by * m2) / d, uy = (bx * m2 - mx * l2) / d;
  // cr > 0: the arc bulges to the left, away from the wall on the right: convex
  return { c: [a[0] + ux, a[1] + uy], r: len(ux, uy), hollow: cr < 0 };
}

/** Nearest place of the wall for the point (x, y), given in the frame of the wall. */
export function nearest(w: Wall, x: number, y: number, out: Near): Near {
  let best = Infinity, at = -1, t = 0;
  for (let i = 0; i < w.pieces.length; i++) {
    const p = w.pieces[i]!, ex = p.b[0] - p.a[0], ey = p.b[1] - p.a[1];
    let d: number, u: number;
    if (p.r) {
      const [cx, cy] = p.c!, rho = len(x - cx, y - cy), sg = p.hollow ? 1 : -1;   // sg: way round the centre from a to b
      const ax = p.a[0] - cx, ay = p.a[1] - cy, qx = x - cx, qy = y - cy, th = Math.atan2(sg * (ax * qy - ay * qx), ax * qx + ay * qy), full = size(p) / p.r;
      u = th;
      if (th >= 0 && th <= full) d = Math.abs(rho - p.r);
      else { const da = len(x - p.a[0], y - p.a[1]), db = len(x - p.b[0], y - p.b[1]); d = Math.min(da, db); u = da < db ? 0 : full; }
    } else {
      const l2 = ex * ex + ey * ey;
      u = Math.max(0, Math.min(1, ((x - p.a[0]) * ex + (y - p.a[1]) * ey) / l2));
      d = len(x - p.a[0] - u * ex, y - p.a[1] - u * ey);
    }
    if (at < 0 || d < best * (1 - 1e-12)) { best = d; at = i; t = u; }
  }
  const p = w.pieces[at]!;
  out.chain = p.chain;
  if (p.r) {
    const [cx, cy] = p.c!, rho = len(x - cx, y - cy) || 1e-300, sg = p.hollow ? 1 : -1, rx = (x - cx) / rho, ry = (y - cy) / rho, tx = -sg * ry, ty = sg * rx, o = p.hollow ? -1 : 1;
    out.g = o * (rho - p.r); out.s = p.s0 + p.r * t; out.gx = o * rx; out.gy = o * ry; out.sx = (p.r / rho) * tx; out.sy = (p.r / rho) * ty;
    out.hg[0] = (o / rho) * tx * tx; out.hg[1] = (o / rho) * tx * ty; out.hg[2] = (o / rho) * ty * ty;
    const k = -p.r / (rho * rho);
    out.hs[0] = 2 * k * rx * tx; out.hs[1] = k * (rx * ty + ry * tx); out.hs[2] = 2 * k * ry * ty;
    return out;
  }
  const l = len(p.b[0] - p.a[0], p.b[1] - p.a[1]), tx = (p.b[0] - p.a[0]) / l, ty = (p.b[1] - p.a[1]) / l;
  // the free side is on the left of a -> b
  out.g = -ty * (x - p.a[0]) + tx * (y - p.a[1]); out.s = p.s0 + t * l; out.gx = -ty; out.gy = tx; out.sx = tx; out.sy = ty; out.hg.fill(0); out.hs.fill(0);
  const past = t <= 0 ? tx * (x - p.a[0]) + ty * (y - p.a[1]) < -1e-12 * l : t >= 1 && tx * (x - p.b[0]) + ty * (y - p.b[1]) > 1e-12 * l;
  if (past && out.g > 0) {
    // beside an end or an outer corner: distance to that point
    const q = t <= 0 ? p.a : p.b, d = len(x - q[0], y - q[1]) || 1e-300, rx = (x - q[0]) / d, ry = (y - q[1]) / d;
    out.g = d; out.gx = rx; out.gy = ry; out.sx = 0; out.sy = 0;
    out.hg[0] = (ry * ry) / d; out.hg[1] = (-rx * ry) / d; out.hg[2] = (rx * rx) / d;
  } else if (past) out.g = Math.max(out.g, 0);   // past the end of an open wall: nothing holds the point there
  return out;
}
