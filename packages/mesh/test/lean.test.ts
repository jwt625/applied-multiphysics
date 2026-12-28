// SPDX-License-Identifier: GPL-3.0-or-later
// Leaning walls of a layer stack: volumes and wall areas against closed forms, walls of a neighbour that stay, partners on
// periodic sides, refinement onto the cone, angle 0 as before, and what is refused.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStack, type Feature, type Mesh, type StackSlope } from '@amp/geom';
import { meshFromSpec } from '../src/spec.ts';
import { meshStack, pairPeriodicFaces, refineUniform, stackProjector, stackQuality } from '../src/index.ts';

const DEG = Math.PI / 180, um = 1e-6;
/** Volumes per domain and areas per boundary, straight or curved cells (quadrature of the second-order map). */
function measure(m: Mesh): { V: Record<string, number>; A: Record<string, number> } {
  const X = m.nodes, V: Record<string, number> = {}, A: Record<string, number> = {}, npe = m.cells.type === 'tet10' ? 10 : 4, npf = npe === 10 ? 6 : 3;
  const shape = (L: number[], E: number[][]) => { const n = L.length, out: number[][] = []; for (let i = 0; i < n; i++) out.push(L.map((_, k) => (k === i ? 4 * L[i]! - 1 : 0))); for (const [i, j] of E) out.push(L.map((_, k) => 4 * ((k === i ? L[j!]! : 0) + (k === j ? L[i!]! : 0)))); return out; };
  const g = [0.1127016653792583, 0.5, 0.8872983346207417], w = [5 / 18, 8 / 18, 5 / 18];
  const col = (c: ArrayLike<number>, o: number, G: number[][], k: number) => { const r = [0, 0, 0]; G.forEach((d, a) => { for (let i = 0; i < 3; i++) r[i]! += X[3 * c[o + a]! + i]! * (d[k]! - d[0]!); }); return r as [number, number, number]; };
  const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
  const P1 = (n: number) => Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, k) => (i === k ? 1 : 0)));
  for (let c = 0; c < m.cells.domain.length; c++) {
    let v = 0;
    g.forEach((a, i) => g.forEach((b, j) => g.forEach((d, l) => {
      const L1 = a, L2 = b * (1 - a), L3 = d * (1 - a) * (1 - b), L = [1 - L1 - L2 - L3, L1, L2, L3], G = npe === 10 ? shape(L, [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]]) : P1(4);
      const [p, q, r] = [1, 2, 3].map((k) => col(m.cells.conn, npe * c, G, k)) as unknown as [number[], number[], number[]], n = cross(p, q), det = n[0]! * r[0]! + n[1]! * r[1]! + n[2]! * r[2]!;
      assert.ok(det > 0, `cell ${c} turned over`);
      v += w[i]! * w[j]! * w[l]! * (1 - a) ** 2 * (1 - b) * det;
    })));
    const id = m.entities.domains[m.cells.domain[c]!]!.id; V[id] = (V[id] ?? 0) + v;
  }
  for (let f = 0; f < m.facets.boundary.length; f++) {
    let s = 0;
    g.forEach((a, i) => g.forEach((b, j) => {
      const L = [1 - a - b * (1 - a), a, b * (1 - a)], G = npf === 6 ? shape(L, [[0, 1], [1, 2], [2, 0]]) : P1(3), n = cross(col(m.facets.conn, npf * f, G, 1), col(m.facets.conn, npf * f, G, 2));
      s += w[i]! * w[j]! * (1 - a) * Math.hypot(...n);
    }));
    const id = m.entities.boundaries[m.facets.boundary[f]!]!.id; A[id] = (A[id] ?? 0) + s;
  }
  return { V, A };
}
const rel = (a: number, b: number): number => Math.abs(a / b - 1);
const rect = (id: string, x: number, y: number): Feature => ({ id, type: 'rect', x: [-x / 2, x / 2], y: [-y / 2, y / 2] });
const cellOf = (slopes: StackSlope[], more: { drawn?: 'top' | 'bottom' } = {}) => buildStack({ id: 's', layers: [
  { id: 'low', thickness: 0.3 * um, features: [rect('cell', um, um)], nz: 2 },
  { id: 'film', thickness: 0.3 * um, features: [rect('cell', um, um), rect('part', 0.6 * um, 0.5 * um), { id: 'air', type: 'difference', target: 'cell', tools: ['part'], keepTools: true }], nz: 3, slopes, ...more },
  { id: 'high', thickness: 0.2 * um, features: [rect('cell', um, um)], nz: 1 },
] });

test('truncated pyramid in a cell: volume, walls and cap exact, the rest fills the cell, layers above and below keep theirs', () => {
  for (const order of [1, 2] as const) for (const drawn of ['top', 'bottom'] as const) {
    const m = meshStack(cellOf([{ of: 'part', angle: 15 * DEG }], { drawn }), { mesh2d: { hmax: 0.15 * um }, order }), { V, A } = measure(m);
    const a = 0.6 * um, b = 0.5 * um, h = 0.3 * um, d = 2 * h * Math.tan(15 * DEG), vol = h * (a * b + (a + b) * d / 2 + d * d / 3);
    assert.ok(rel(V['dom:part.film']!, vol) < 1e-12, `volume ${V['dom:part.film']} ${vol}`);
    assert.ok(rel(V['dom:air.film']!, h * um * um - vol) < 1e-12);
    assert.ok(rel(V['dom:cell.low']!, 0.3 * um ** 3) < 1e-12 && rel(V['dom:cell.high']!, 0.2 * um ** 3) < 1e-12);
    const wall = (2 * a + d) / 2 * h / Math.cos(15 * DEG);
    assert.ok(rel(A['bnd:part.top.film'] ?? A['bnd:part.bottom.film']!, wall) < 1e-12, `${Object.keys(A)}`);
    const wide = (a + d) * (b + d), cap = Object.entries(A).filter(([k]) => k.includes('part.low') || k.includes('part.film.bottom') || k.includes('cell.low.top'));
    assert.ok(cap.some(([, v]) => rel(v, drawn === 'top' ? wide : a * b) < 1e-12), JSON.stringify(cap));
  }
});

test('walls with angles of their own, and a wall that stays', () => {
  const m = meshStack(cellOf([{ of: 'part', angle: 10 * DEG, walls: ['part.left'] }, { of: 'part', angle: -8 * DEG, walls: ['bnd:part.top'] }]), { mesh2d: { hmax: 0.2 * um }, order: 1 }), { V } = measure(m);
  const h = 0.3 * um, p = Math.tan(10 * DEG), q = -Math.tan(8 * DEG), a = 0.6 * um, b = 0.5 * um;
  assert.ok(rel(V['dom:part.film']!, a * b * h + (a * q + b * p) * h * h / 2 + p * q * h ** 3 / 3) < 1e-12);
});

test('cone: volume and side of the curved mesh, also after refinement, and a hole that opens', () => {
  const r = 0.3 * um, h = 0.4 * um, t = Math.tan(20 * DEG), R = r + h * t, vol = Math.PI * h * (r * r + r * R + R * R) / 3, side = Math.PI * (r + R) * Math.hypot(h, R - r);
  const st = (hole: boolean) => buildStack({ id: 's', layers: [{ id: 'film', thickness: h, nz: 2, slopes: [{ of: 'disc', angle: (hole ? -20 : 20) * DEG }],
    features: [{ id: 'cell', type: 'rect', x: [-um, um], y: [-um, um] }, { id: 'disc', type: 'circle', c: [0, 0], r: hole ? R : r }, { id: 'rest', type: 'difference', target: 'cell', tools: ['disc'], keepTools: true }] }] });
  const q = measure(meshStack(st(false), { mesh2d: { hmax: 0.3 * um }, order: 2 })), e = rel(q.V['dom:disc.film']!, vol), a = rel(q.A['bnd:disc.edge.film']!, side);
  assert.ok(e < 1e-5 && a < 1e-4, `${e} ${a}`);
  const m = meshStack(st(false), { mesh2d: { hmax: 0.5 * um }, order: 1 }), f = refineUniform(m, { project: stackProjector(m)!, quality: stackQuality }), e0 = rel(measure(m).V['dom:disc.film']!, vol), e1 = rel(measure(f).V['dom:disc.film']!, vol);
  assert.ok(e1 < e0 / 3.5, `${e0} -> ${e1}`);
  assert.ok(rel(measure(meshStack(st(true), { mesh2d: { hmax: 0.15 * um }, order: 2 })).V['dom:disc.film']!, vol) < 5e-4);
});

test('cross in a periodic cell: the ends on the cell sides lean too, partners stay a translation apart', () => {
  const spec = { schema: 'amp-spec/0', id: 't', geometry: { dim: 3, features: [
    { id: 'cell', type: 'rect', settings: { size: ['1 um', '1 um'], center: ['0 um', '0 um'] } }, { id: 'sq', type: 'rect', settings: { size: ['0.6 um', '0.6 um'], center: ['0 um', '0 um'] } },
    { id: 'tx', type: 'rect', settings: { size: ['1 um', '0.1 um'], center: ['0 um', '0 um'] } }, { id: 'ty', type: 'rect', settings: { size: ['0.1 um', '1 um'], center: ['0 um', '0 um'] } },
    { id: 'film', type: 'union', settings: { inputs: ['sq', 'tx', 'ty'] } },
    { id: 's', type: 'extrude', settings: { layers: [{ id: 'f', thickness: '0.3 um', sketch: ['film'], nz: 2, slopes: [{ of: 'film', angle: '15 deg', walls: ['bnd:sq.left', 'bnd:sq.right', 'bnd:sq.top', 'bnd:sq.bottom', 'bnd:tx.top', 'bnd:tx.bottom', 'bnd:ty.left', 'bnd:ty.right'] }] }] } },
  ] }, physics: [{ id: 'e', type: 'elastic', select: ['dom:film'], bcs: [{ id: 'px', type: 'periodic', select: ['bnd:tx.left', 'bnd:tx.right'] }, { id: 'py', type: 'periodic', select: ['bnd:ty.top', 'bnd:ty.bottom'] }] }], mesh: { size: { hmax: '0.15 um' } } };
  const m = meshFromSpec(spec, { order: 2 }), { V } = measure(m), t = Math.tan(15 * DEG), w = (z: number) => 0.6 + 2 * z * t, n = (z: number) => 0.1 + 2 * z * t;
  // area of the cross at depth z: square and four arms; Simpson is exact for a quadratic
  const S = (z: number) => w(z) ** 2 + 2 * (1 - w(z)) * n(z);
  assert.ok(rel(V['dom:film.f']!, 1e-18 * 0.3 * (S(0) + 4 * S(0.15) + S(0.3)) / 6) < 1e-12);
  for (const c of [0, 1]) {
    const side = (x: number) => { const l: Array<[number, number]> = []; for (let v = 0; v < m.nodes.length / 3; v++) if (Math.abs(m.nodes[3 * v + c]! - x) < 1e-15) l.push([m.nodes[3 * v + 1 - c]!, m.nodes[3 * v + 2]!]); return l.sort((a, b) => Math.round((a[1] - b[1]) * 1e13) || a[0] - b[0]); };
    const a = side(-0.5 * um), b = side(0.5 * um);
    assert.ok(a.length > 20 && a.length === b.length);
    a.forEach((q, i) => assert.ok(Math.abs(q[0] - b[i]![0]) < 1e-15 && Math.abs(q[1] - b[i]![1]) < 1e-15));
  }
});

test('angle 0 and no slope give the same mesh, bit for bit', () => {
  const o = { mesh2d: { hmax: 0.15 * um }, order: 2 as const }, a = meshStack(cellOf([]), o), b = meshStack(cellOf([{ of: 'part', angle: 0 }], { drawn: 'bottom' }), o);
  assert.equal(a.hash, b.hash); assert.equal(a.tagHash, b.tagHash);
});

test('refused: walls that cross, a layer above with the same wall, unknown names, two slopes on one wall', () => {
  const mesh = (s: StackSlope[]) => meshStack(cellOf(s), { mesh2d: { hmax: 0.2 * um } });
  assert.throws(() => mesh([{ of: 'part', angle: 45 * DEG }]), /cross each other or another wall/);
  assert.throws(() => mesh([{ of: 'hole', angle: 0.1 }]), /hole/);
  assert.throws(() => mesh([{ of: 'part', angle: 0.1, walls: ['cell.left'] }]), /no wall of this part/);
  assert.throws(() => mesh([{ of: 'part', angle: 0.1 }, { of: 'part', angle: 0.2, walls: ['part.left'] }]), /named by the slopes/);
  assert.throws(() => mesh([{ of: 'part', angle: 1.5 }]), /between -80 and 80/);
  // metal on top with the outline of the part: fits where the part is drawn at its top, not where it is drawn at its bottom
  const two = (drawn: 'top' | 'bottom') => buildStack({ id: 's', layers: [{ id: 'film', thickness: 0.2 * um, features: [rect('part', um, um)], slopes: [{ of: 'part', angle: 10 * DEG }], drawn }, { id: 'metal', thickness: 0.1 * um, features: [rect('part', um, um)] }] });
  const ok = measure(meshStack(two('top'), { mesh2d: { hmax: 0.3 * um } }));
  assert.ok(rel(ok.V['dom:part.metal']!, 0.1 * um ** 3) < 1e-12);
  assert.throws(() => meshStack(two('bottom'), { mesh2d: { hmax: 0.3 * um } }), /share the wall/);
});

test('a stack along y with leaning walls: same body turned, also after refinement; with level maps refused', () => {
  const r = 0.3 * um, h = 0.4 * um, cone = (axis?: 'x' | 'y') => { const st = buildStack({ id: 's', layers: [{ id: 'film', thickness: h, nz: 2, slopes: [{ of: 'disc', angle: 20 * DEG }], features: [{ id: 'disc', type: 'circle', c: [0, 0], r }] }] }); if (axis) st.axis = axis; return st; };
  const fine = (axis?: 'x' | 'y') => { const m = meshStack(cone(axis), { mesh2d: { hmax: 0.3 * um }, order: 1 }); return measure(refineUniform(m, { project: stackProjector(m)!, quality: stackQuality })).V['dom:disc.film']!; };
  const z = fine();
  for (const axis of ['x', 'y'] as const) assert.ok(rel(fine(axis), z) < 1e-12, axis);
  const st = cone(); st.maps = [{ plane: 1, label: 'film.top', x: [[0, 0.1 * um]] }];
  assert.throws(() => meshStack(st, { mesh2d: { hmax: 0.3 * um } }), /cannot be combined/);
});

test('elliptical hole in a beam with a wavy edge, periodic along the beam: volume of the parallel curves, wall places, partners, refinement', () => {
  // half width w0 - A cos(2 pi x), hole of half axes a, b (um); every wall moves outwards by z tan(angle) below the upper face
  const w0 = 0.45, A = 0.1, a = 0.3, b = 0.2, H = 0.3, t = Math.tan(11 * DEG), n = 32, last = 2 * n + 1, u = (v: number) => `${v} um`;
  const top = Array.from({ length: n + 1 }, (_, i) => [u(-0.5 + i / n), u(w0 - A * Math.cos(2 * Math.PI * (-0.5 + i / n)))]), low = [...top].reverse().map(([x, y]) => [x, `-${y}`]);
  const spec = (half: number[], rot = 0) => ({ schema: 'amp-spec/0', id: 't', geometry: { dim: 3, features: [
    { id: 'cell', type: 'rect', settings: { size: [u(1), u(2)], center: [u(0), u(0)] } }, { id: 'out', type: 'polygon', settings: { points: [...top, ...low] } },
    { id: 'hole', type: 'ellipse', settings: { center: [u(0), u(0)], semiAxes: half.map(u), rotation: `${rot} deg` } }, { id: 'beam', type: 'difference', settings: { base: 'out', tools: ['hole'] } },
    { id: 'gap', type: 'difference', settings: { base: 'cell', tools: ['beam'], keepTools: true } },
    { id: 's', type: 'extrude', settings: { layers: [{ id: 'low', thickness: u(0.2), sketch: ['cell'], nz: 1 }, { id: 'f', thickness: u(H), sketch: ['beam', 'gap'], nz: 2, slopes: [{ of: 'beam', angle: '11 deg', walls: ['bnd:hole.edge', ...Array.from({ length: last + 1 }, (_, i) => i).filter((i) => i !== n && i !== last).map((i) => `bnd:out.e${i}`)] }] }, { id: 'high', thickness: u(0.2), sketch: ['cell'], nz: 1 }] } },
  ] }, physics: [{ id: 'e', type: 'elastic', select: ['dom:beam'], bcs: [{ id: 'px', type: 'periodic', select: [`bnd:out.e${n}`, `bnd:out.e${last}`, 'bnd:cell.left', 'bnd:cell.right'] }] }], mesh: { size: { hmax: u(0.2) } } });
  // Steiner: a parallel curve at distance d adds (length) d + (total turning) d^2 / 2; the wavy edge turns by 0, the hole by -2 pi
  let P = 0, L = 0; const N = 20000;
  for (let i = 0; i < N; i++) { const f = (2 * Math.PI * (i + 0.5)) / N; P += (Math.hypot(a * Math.sin(f), b * Math.cos(f)) * 2 * Math.PI) / N; L += Math.hypot(1, 2 * Math.PI * A * Math.sin(f)) / N; }
  const area = (d: number) => 2 * w0 + 2 * L * d - (Math.PI * a * b - P * d + Math.PI * d * d), vol = (1e-18 * H * (area(0) + 4 * area((H * t) / 2) + area(H * t))) / 6;
  /** largest distance of the nodes of the hole's wall from where the slope puts them */
  const miss = (m: Mesh, mids: boolean): number => {
    let worst = 0; const nf = m.cells.type === 'tet10' ? 6 : 3;
    m.facets.boundary.forEach((q, f) => { if (!m.entities.boundaries[q]!.id.startsWith('bnd:hole.edge')) return; for (let i = 0; i < (mids ? nf : 3); i++) {
      const [x, y, z] = [0, 1, 2].map((d) => m.nodes[3 * m.facets.conn[nf * f + i]! + d]! / um) as [number, number, number];
      let g = Math.atan2(y / b, x / a); // foot on the ellipse: (x - q) along the curve = 0
      for (let k = 0; k < 40; k++) { const [s, c] = [Math.sin(g), Math.cos(g)], X = x - a * c, Y = y - b * s, F = -X * a * s + Y * b * c, D = -a * a * s * s - b * b * c * c - X * a * c - Y * b * s; g -= F / D; }
      worst = Math.max(worst, Math.abs(Math.hypot(x - a * Math.cos(g), y - b * Math.sin(g)) - (0.2 + H - z) * t));
    } });
    return worst;
  };
  const m = meshFromSpec(spec([a, b]), { order: 2 }), { V } = measure(m);
  assert.ok(rel(V['dom:beam.f']!, vol) < 5e-5, `volume ${rel(V['dom:beam.f']!, vol)}`);
  assert.ok(miss(m, false) < 1e-9, `corners ${miss(m, false)} um`);
  assert.ok(miss(m, true) < 1e-3, `middle nodes ${miss(m, true)} um`);
  const side = (x: number) => { const l: number[][] = []; for (let v = 0; v < m.nodes.length / 3; v++) if (Math.abs(m.nodes[3 * v]! / um - x) < 1e-9) l.push([m.nodes[3 * v + 1]! / um, m.nodes[3 * v + 2]! / um]); return l.sort((p, q) => Math.round((p[1]! - q[1]!) * 1e7) || p[0]! - q[0]!); }, l = side(-0.5), r = side(0.5);
  assert.ok(l.length > 20 && l.length === r.length); l.forEach((p, i) => assert.ok(Math.hypot(p[0]! - r[i]![0]!, p[1]! - r[i]![1]!) < 1e-9));
  const one = meshFromSpec(spec([a, b]), { order: 1 }), fine = refineUniform(one, { project: stackProjector(one)!, quality: stackQuality });
  assert.ok(miss(fine, false) < 1e-9, `refined ${miss(fine, false)} um`);
  // turned by 90 degrees with the half axes exchanged: the same body
  assert.ok(rel(measure(meshFromSpec(spec([b, a], 90), { order: 2 })).V['dom:beam.f']!, vol) < 5e-5);
  assert.throws(() => meshFromSpec(spec([0.3, 0.1]), { order: 2 }), /smallest radius of curvature/);
});

test('walls between an outline and the same in proportion: volumes, straight lines between equal points, a round body from layers, refinement, refusals', () => {
  // hole from half axes a, b above to p a, q b below; around it a cell whose sides follow a cylinder about x in four layers
  const u = (v: number) => `${v} um`, a = 0.25, b = 0.4, p = 0.5, q = 0.7, H = 0.3, Y = 1, f = [1, 0.8, 0.45], z = [0.15, 0.6, 0.9], side = ['bnd:cell.top', 'bnd:cell.bottom'];
  const spec = (o: { far?: number[]; layer?: object; slope?: object } = {}) => { const up = [0, 1].map((i) => ({ id: `u${i}`, thickness: u(z[i + 1]! - z[i]!), sketch: ['cell'], nz: 1, drawn: 'bottom', slopes: [{ of: 'cell', walls: side, scale: [1, f[i + 1]], drawnScale: [1, f[i]], ...(i ? o.layer : {}) }] }));
    return { schema: 'amp-spec/0', id: 't', geometry: { dim: 3, features: [
      { id: 'cell', type: 'rect', settings: { size: [u(1), u(2 * Y)], center: [u(0), u(0)] } }, { id: 'hole', type: 'ellipse', settings: { center: [u(0), u(0)], semiAxes: [u(a), u(b)] } }, { id: 'film', type: 'difference', settings: { base: 'cell', tools: ['hole'], keepTools: true } },
      { id: 's', type: 'extrude', settings: { z0: u(-0.9), layers: [...up.map((L, i) => ({ ...L, id: `d${i}`, drawn: 'top' })).reverse(), { id: 'f', thickness: u(H), sketch: ['film', 'hole'], nz: 2, slopes: [{ of: 'film', walls: ['bnd:hole.edge'], scale: o.far ?? [p, q], ...o.slope }] }, ...up] } },
    ] }, physics: [{ id: 'e', type: 'elastic', select: ['dom:s'], bcs: [{ id: 'px', type: 'periodic', select: ['bnd:cell.left', 'bnd:cell.right'] }] }], mesh: { size: { hmax: u(0.25) } } }; };
  const m = meshFromSpec(spec(), { order: 2 }), { V } = measure(m), exact = 1e-18 * Math.PI * a * b * H * (1 / 3 + (p + q) / 6 + (p * q) / 3);
  assert.ok(rel(V['dom:hole.f']!, exact) < 2e-4, `hole ${rel(V['dom:hole.f']!, exact)}`);
  for (const i of [0, 1]) for (const s of ['u', 'd']) { const want = 1e-18 * (z[i + 1]! - z[i]!) * Y * (f[i]! + f[i + 1]!); assert.ok(rel(V[`dom:cell.${s}${i}`]!, want) < 1e-9, `${s}${i} ${V[`dom:cell.${s}${i}`]} ${want}`); }
  /** corners of the wall: distance of ((x / (a s)), (y / (b t))) from the unit circle, s and t linear in the depth */
  const miss = (g: Mesh): number => { let w = 0; const nf = g.cells.type === 'tet10' ? 6 : 3; g.facets.boundary.forEach((e, k) => { if (!g.entities.boundaries[e]!.id.startsWith('bnd:hole.edge')) return; for (let i = 0; i < 3; i++) { const [x, y, h] = [0, 1, 2].map((d) => g.nodes[3 * g.facets.conn[nf * k + i]! + d]! / um) as [number, number, number], r = (0.15 - h) / H; w = Math.max(w, Math.abs(Math.hypot(x / (a * (1 + r * (p - 1))), y / (b * (1 + r * (q - 1)))) - 1)); } }); return w; };
  assert.ok(miss(m) < 1e-9, `${miss(m)}`);
  const one = meshFromSpec(spec(), { order: 1 });
  assert.ok(miss(refineUniform(one, { project: stackProjector(one)!, quality: stackQuality })) < 1e-9);
  assert.throws(() => meshFromSpec(spec({ layer: { drawnScale: [1, 0.7] } }), { order: 2 }), /hold it at different places/);
  assert.throws(() => meshFromSpec(spec({ slope: { angle: '10 deg' } }), { order: 2 }), /either angle or scale|either an angle or a scale/);
  assert.throws(() => meshFromSpec(spec({ far: [0, 1] }), { order: 2 }), /above 0/);
});

test('a hole that closes to a narrow slit: cells turned over by its curve get straight sides, and the run is told', () => {
  const um1 = (v: number) => `${v} um`, m = meshFromSpec({ schema: 'amp-spec/0', id: 't', geometry: { dim: 3, features: [
    { id: 'cell', type: 'rect', settings: { size: [um1(1), um1(1.6)], center: [um1(0), um1(0)] } }, { id: 'hole', type: 'ellipse', settings: { center: [um1(0), um1(0)], semiAxes: [um1(0.22), um1(0.5)] } }, { id: 'film', type: 'difference', settings: { base: 'cell', tools: ['hole'], keepTools: true } },
    { id: 's', type: 'extrude', settings: { layers: [{ id: 'low', thickness: um1(0.3), sketch: ['cell'], nz: 1 }, { id: 'f', thickness: um1(0.3), sketch: ['film', 'hole'], nz: 1, slopes: [{ of: 'film', walls: ['bnd:hole.edge'], scale: [0.2, 0.6] }] }] } },
  ] }, physics: [{ id: 'e', type: 'elastic', select: ['dom:s'] }], mesh: { size: { hmax: um1(0.4) } } }, { order: 2 });
  measure(m);   // asserts that no cell is turned over
  assert.ok(m.warnings?.some((w) => w.includes('turned over by its curve')), `${m.warnings}`);
  assert.ok(rel(measure(m).V['dom:hole.f']!, 1e-18 * Math.PI * 0.22 * 0.5 * 0.3 * (1 / 3 + 0.8 / 6 + 0.12 / 3)) < 2e-2);
});

test('turned cells that touch a periodic side: the sides still pair node by node, and a side node that moves alone is refused', () => {
  // the tip of the slit ends 0.012 um before the sides that repeat
  const u = (v: number) => `${v} um`, sel = ['bnd:cell.bottom', 'bnd:cell.top'], m = meshFromSpec({ schema: 'amp-spec/0', id: 't', geometry: { dim: 3, features: [
    { id: 'cell', type: 'rect', settings: { size: [u(1), u(1.024)], center: [u(0), u(0)] } }, { id: 'hole', type: 'ellipse', settings: { center: [u(0), u(0)], semiAxes: [u(0.22), u(0.5)] } }, { id: 'film', type: 'difference', settings: { base: 'cell', tools: ['hole'], keepTools: true } },
    { id: 's', type: 'extrude', settings: { layers: [{ id: 'low', thickness: u(0.3), sketch: ['cell'], nz: 1 }, { id: 'f', thickness: u(0.3), sketch: ['film', 'hole'], nz: 1, slopes: [{ of: 'film', walls: ['bnd:hole.edge'], scale: [0.2, 0.98] }] }] } },
  ] }, physics: [{ id: 'e', type: 'elastic', select: ['dom:s'], bcs: [{ id: 'p', type: 'periodic', select: sel }] }], mesh: { size: { hmax: u(0.4) } } }, { order: 2 });
  const C = m.cells.conn, X = m.nodes, on = (v: number) => Math.abs(Math.abs(X[3 * v + 1]! / um) - 0.512) < 1e-9;
  assert.ok(m.warnings?.some((w) => w.includes('turned over by its curve')), `${m.warnings}`);
  const facets = Array.from(m.facets.boundary, (b, f) => (sel.some((s) => m.entities.boundaries[b]!.id.startsWith(s)) ? f : -1)).filter((f) => f >= 0);
  const pairs = pairPeriodicFaces(m, facets);
  assert.ok(pairs.a.length > 20);
  // a straightened cell does touch a side: it holds an edge of the curved wall, between nodes of one height, that is straight
  const wall = new Set<number>(); m.facets.boundary.forEach((b, f) => { if (m.entities.boundaries[b]!.id.startsWith('bnd:hole.edge')) for (let i = 0; i < 6; i++) wall.add(m.facets.conn[6 * f + i]!); });
  const at = (n: number) => [X[3 * n]!, X[3 * n + 1]!, X[3 * n + 2]!], flat = (p: number, q: number, k: number) => Math.hypot(...at(k).map((x, d) => x - 0.5 * (at(p)[d]! + at(q)[d]!))) < 1e-9 * um;
  const E = [[0, 1], [1, 2], [0, 2], [0, 3], [1, 3], [2, 3]], hits = Array.from({ length: C.length / 10 }, (_, c) => Array.from(C.subarray(10 * c, 10 * c + 10))).filter((c) => c.slice(0, 4).some(on) && E.some(([i, j], e) => wall.has(c[4 + e]!) && Math.abs(at(c[i!]!)[2]! - at(c[j!]!)[2]!) < 1e-9 * um && Math.abs(at(c[i!]!)[1]! - at(c[j!]!)[1]!) > 1e-4 * um && flat(c[i!]!, c[j!]!, c[4 + e]!)));
  assert.ok(hits.length > 0);
  // sides are flat and their edges straight, so no straightened edge lies in one; a middle node moved by hand is refused
  const v = Array.from(pairs.a).find((n) => !m.facets.conn.some((k, i) => k === n && i % 6 < 3))!;
  X[3 * v]! += 1e-3 * um;
  assert.throws(() => pairPeriodicFaces(m, facets), /periodic/);
});
