// SPDX-License-Identifier: GPL-3.0-or-later
// Half a body that a half turn about z maps onto itself (lane ln-beam-cavity, 2026-12-28), light and piezoelectric vibrations
// of a small beam of lithium niobate in air whose two halves are no mirror images. The mesh of the half and its turned copy make
// the mesh of the whole, so the two classes of modes together must be the modes of the whole to rounding.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Mesh, Solution } from '@amp/spec/types';
import { pairTurnedFaces, turnedSides } from '@amp/mesh';
import { NPC, facetsOn } from '../src/common/mesh.ts';
import { prepareRun, runStudy } from '../src/index.ts';

type Any = any;
const um = (v: number) => `${v} um`, cut = ['bnd:cell.e0', 'bnd:cell.e1', 'bnd:out.e0'];
interface Opt { m?: number; light?: Any; piezo?: Any; n: number; study: 'light' | 'motion'; sides?: string[]; settings?: Any; extra?: Any }
/** The half y > 0 of a beam in a box of air; without m the cut is left without a condition (for the whole, made from this mesh). */
function model(o: Opt): Any {
  const turn = o.m === undefined ? [] : [{ id: 'half', type: 'periodic', select: o.sides ?? cut, settings: { m: o.m, ...o.extra } }], free = ['bnd:cell.e2', 'bnd:cell.e3', 'bnd:cell.e4', 'bnd:s.top', 'bnd:s.bottom'];
  return { schema: 'amp-spec/0', id: 't', title: 't',
    geometry: { dim: 3, features: [
      { id: 'cell', type: 'polygon', settings: { points: [[-0.9, 0], [0, 0], [0.9, 0], [0.9, 0.7], [-0.9, 0.7]].map((p) => p.map(um)) } },
      { id: 'out', type: 'polygon', settings: { points: [[-0.6, 0], [0.6, 0], [0.6, 0.2], [0.1, 0.4], [-0.6, 0.35]].map((p) => p.map(um)) } },
      { id: 'hole', type: 'rect', settings: { size: ['0.2 um', '0.15 um'], center: ['0.25 um', '0.15 um'] } },
      { id: 'beam', type: 'difference', settings: { base: 'out', tools: ['hole'] } }, { id: 'gap', type: 'difference', settings: { base: 'cell', tools: ['beam'], keepTools: true } },
      { id: 's', type: 'extrude', settings: { z0: um(-0.5), layers: [{ id: 'a', thickness: um(0.4), sketch: ['cell'], nz: 1 }, { id: 'b', thickness: um(0.25), sketch: ['beam', 'gap'], nz: 1 }, { id: 'c', thickness: um(0.4), sketch: ['cell'], nz: 1 }] } }] },
    materials: [{ id: 'LN', ref: 'materials/linbo3-congruent', T: '300 K', override: { mu_r: 1 }, select: ['dom:beam'] }, { id: 'air', override: { eps_r: 1, mu_r: 1 }, select: ['dom:gap', 'dom:cell'] }],
    physics: o.study === 'light' ? [
      { id: 'em', type: 'emw', select: ['dom:s'], settings: { crystals: [{ material: 'LN', x: [0, -1, -1], z: [1, 0, 0] }], ...o.light }, bcs: [...turn, { id: 'box', type: 'pec', select: free }] }] : [
      { id: 'solid', type: 'elastic', select: ['dom:beam'], settings: { model: '3d' }, bcs: turn }, { id: 'es', type: 'electrostatics', select: ['dom:s'], bcs: [{ id: 'g', type: 'ground', select: free }] }],
    couplings: o.study === 'light' ? [] : [{ id: 'pz', type: 'piezoelectric', from: 'solid', to: 'es', settings: { euler: ['-45 deg', '90 deg', '90 deg'], ...o.piezo } }],
    mesh: { size: { hmax: um(0.5) } },
    studies: [o.study === 'light' ? { id: 'st', type: 'eigen', physics: ['em'], settings: { nModes: o.n, shift: '150 THz', ...o.settings } } : { id: 'st', type: 'eigen', physics: ['solid', 'es'], settings: { nModes: o.n, ...o.settings } }] };
}
const names = (m: Mesh, ids: string[]) => ids.flatMap((i) => m.entities.boundaries.filter((b) => b.id === i || b.id.startsWith(`${i}#`)).map((b) => b.id));
/** The half and its copy turned about z through (0, 0), joined along the cut. */
function whole(h: Mesh): Mesh {
  const sel = new Set(facetsOn(h, cut)), kf = NPC[h.facets.type], nn = h.nodes.length / 3, to = new Int32Array(nn).fill(-1), P = pairTurnedFaces(h, [...sel]), X = Array.from(h.nodes);
  P.a.forEach((a, i) => { to[a] = P.b[i]!; to[P.b[i]!] = a; }); for (const v of P.axis) to[v] = v;
  for (let v = 0; v < nn; v++) if (to[v]! < 0) { to[v] = X.length / 3; X.push(-h.nodes[3 * v]!, -h.nodes[3 * v + 1]!, h.nodes[3 * v + 2]!); }
  const F: number[] = [], B: number[] = [];
  for (let f = 0; f < h.facets.boundary.length; f++) if (!sel.has(f)) for (const turned of [false, true]) { for (let i = 0; i < kf; i++) { const v = h.facets.conn[kf * f + i]!; F.push(turned ? to[v]! : v); } B.push(h.facets.boundary[f]!); }
  return { ...h, nodes: Float64Array.from(X), hash: [...h.hash].reverse().join(''), cells: { ...h.cells, conn: Int32Array.from([...h.cells.conn, ...Array.from(h.cells.conn, (v) => to[v]!)]), domain: Int32Array.from([...h.cells.domain, ...h.cells.domain]) }, facets: { ...h.facets, conn: Int32Array.from(F), boundary: Int32Array.from(B) } };
}
const f = (s: Solution): number[] => Array.from(s.steps!.values);
async function compare(study: 'light' | 'motion', n: number, o: Partial<Opt> = {}) {
  const half = [] as Solution[], ps = [] as Any[];
  for (const m of [0, 1]) { const p = await prepareRun(model({ ...o, study, n, m })); ps.push(p); half.push(await runStudy(p)); }
  const p = await prepareRun(model({ ...o, study, n: n + 4 })), full = await runStudy({ ...p, mesh: whole(ps[0].mesh) } as Any);
  return { half, full: f(full), all: half.flatMap(f).sort((a, b) => a - b), ps };
}

test('light: the two classes of half a beam are the modes of the whole beam', async () => {
  const { half, full, all } = await compare('light', 8);
  const lo = Math.max(...half.map((s) => f(s)[0]!), full[0]!), hi = Math.min(...half.map((s) => f(s).at(-1)!), full.at(-1)!), inside = (l: number[]) => l.filter((v) => v > lo * (1 - 1e-9) && v < hi * (1 + 1e-9));
  const a = inside(all), b = inside(full);
  assert.ok(a.length >= 6 && a.length === b.length, `${all}\n${full}`);
  a.forEach((v, i) => assert.ok(Math.abs(v / b[i]! - 1) < 1e-8, `${a}\n${b}`));
  for (const s of half) assert.ok(!(s as Any).notes?.some((x: string) => /may be missing/.test(x)), `${(s as Any).notes}`);
});

test('vibrations: the same with the potential, whose sign follows the crystal, and the motions without strain', async () => {
  const { half, full, all, ps } = await compare('motion', 10), hi = Math.min(...half.map((s) => f(s).at(-1)!), full.at(-1)!), a = all.filter((v) => v < hi * (1 + 1e-9)), b = full.filter((v) => v < hi * (1 + 1e-9));
  assert.deepEqual(half.map((s) => f(s).filter((v) => v === 0).length), [2, 4]);
  assert.ok(a.length >= 12 && a.length === b.length, `${all}\n${full}`);
  a.forEach((v, i) => assert.ok(v === b[i] || Math.abs(v / b[i]! - 1) < 1e-7, `${a}\n${b}`));
  // the fields follow the turn: u(R x) = (-1)^m R u(x), V(R x) = -(-1)^m V(x) with the crystal axis X along z
  half.forEach((s, m) => {
    const M = ps[m].mesh as Mesh, P = pairTurnedFaces(M, facetsOn(M, cut)), g = m ? -1 : 1, k = f(s).findIndex((v) => v > 0), u = s.fields.find((x) => x.name === 'u' && x.step === k)!.data, V = s.fields.find((x) => x.name === 'V' && x.step === k)!.data, um = Math.max(...Array.from(u, Math.abs)), Vm = Math.max(...Array.from(V, Math.abs).filter((v) => v === v));
    assert.ok(Vm > 0);
    P.a.forEach((p, i) => { const q = P.b[i]!; [-g, -g, g].forEach((c, d) => assert.ok(Math.abs(u[3 * q + d]! - c * u[3 * p + d]!) < 1e-9 * um)); if (V[p] === V[p]) assert.ok(Math.abs(V[q]! + g * V[p]!) < 1e-9 * Vm); });
  });
});

test('vibrations of a plain solid: the two classes are the modes of the whole, also with the axis inside the body', async () => {
  const plain = (m?: number, n = 10): Any => { const s = model({ study: 'motion', n, ...(m === undefined ? {} : { m }) }); s.couplings = []; s.physics = [s.physics[0]]; s.materials[0] = { id: 'LN', override: { E: '170 GPa', nu: 0.28, rho: '2330 kg/m^3' }, select: ['dom:beam'] }; s.materials[1] = { id: 'air', override: { eps_r: 1 }, select: ['dom:gap', 'dom:cell'] }; s.studies[0].physics = ['solid']; return s; };
  const ps = await Promise.all([0, 1].map((m) => prepareRun(plain(m)))), half = [f(await runStudy(ps[0]!)), f(await runStudy(ps[1]!))], full = f(await runStudy({ ...(await prepareRun(plain(undefined, 14))), mesh: whole(ps[0]!.mesh) } as Any));
  const hi = Math.min(half[0]!.at(-1)!, half[1]!.at(-1)!, full.at(-1)!) * (1 + 1e-9), a = half.flat().filter((v) => v < hi).sort((x, y) => x - y), b = full.filter((v) => v < hi);
  assert.deepEqual(half.map((l) => l.filter((v) => v === 0).length), [2, 4]);
  assert.ok(a.length >= 12 && a.length === b.length, `${a}\n${b}`);
  a.forEach((v, i) => assert.ok(v === b[i] || Math.abs(v / b[i]! - 1) < 1e-7, `${a}\n${b}`));
});

test('without an electrode: the potential is held only where a constant is free, with the signs of the cut', async () => {
  // material on the axis; a hole there, both sides joined around it; two pieces that the cut ties to each other
  const holes = [['0.25 um', '0.15 um', '0.2 um', '0.15 um'], ['0 um', '0 um', '0.3 um', '0.3 um'], ['0 um', '0.1 um', '0.3 um', '1 um']], free = [[1, 0], [1, 0], [1, 1]]; let tops = 0;
  for (const [c, [x, y, w, h]] of holes.entries()) {
    const bare = (m?: number, n = 14): Any => { const s = model({ study: 'motion', n, ...(m === undefined ? {} : { m }) }); s.physics[1].bcs = []; s.physics[1].select = ['dom:beam']; s.geometry.features[2].settings = { size: [w, h], center: [x, y] }; return s; };
    const ps = await Promise.all([0, 1].map((m) => prepareRun(bare(m)))), half = [await runStudy(ps[0]!), await runStudy(ps[1]!)], full = await runStudy({ ...(await prepareRun(bare(undefined, 22))), mesh: whole(ps[0]!.mesh) } as Any);
    const hi = Math.min(...half.map((s) => f(s).at(-1)!), f(full).at(-1)!) * (1 + 1e-9), a = half.flatMap(f).filter((v) => v < hi).sort((p, q) => p - q), b = f(full).filter((v) => v < hi);
    assert.ok(a.filter((v) => v > 0).length >= 6 && a.length === b.length, `case ${c}\n${a}\n${b}`);
    a.forEach((v, i) => assert.ok(v === b[i] || Math.abs(v / b[i]! - 1) < 1e-7, `case ${c}\n${a}\n${b}`));
    // m = 0 gives a potential that changes sign, m = 1 one that repeats: only that one is free in one body, both are in two
    assert.deepEqual(half.map((s) => ((s as Any).notes ?? []).some((q: string) => /no electrode holds the potential/.test(q)) ? 1 : 0), free[c]!.slice().reverse(), `case ${c}`);
    // the largest potential of a mode is the same in the half and in the whole
    const top = (s: Solution, i: number) => Math.max(...Array.from(s.fields.find((q) => q.name === 'V' && q.step === i)!.data, Math.abs).filter((v) => v === v));
    half.forEach((s) => f(s).forEach((v, i) => { const j = f(full).findIndex((q) => Math.abs(q / v - 1) < 1e-7), alone = f(full).every((q, l) => l === j || Math.abs(q / v - 1) > 1e-4); if (v > 0 && v < hi && alone && ++tops) assert.ok(Math.abs(top(s, i) / (Math.SQRT2 * top(full, j)) - 1) < 1e-5, `case ${c}, ${v} Hz: ${top(s, i)} ${top(full, j)}`); }));
  }
  assert.ok(tops >= 12, `${tops}`);
});

test('what a half turn does not leave alone is refused', async () => {
  const run = async (o: Partial<Opt>) => runStudy(await prepareRun(model({ n: 2, m: 0, study: 'light', ...o })));
  await assert.rejects(run({ light: { crystals: [{ material: 'LN', x: [1, 0, 0], z: [0, 1, 1] }] } }), /half turn about z changes a crystal/);
  await assert.rejects(run({ study: 'motion', piezo: { euler: ['0 deg', '30 deg', '0 deg'] } }), /half turn about z changes a crystal/);
  // crystal Z along the turn: three-fold about z, so a half turn makes another crystal of it
  await assert.rejects(run({ study: 'motion', piezo: { euler: ['0 deg', '0 deg', '0 deg'] } }), /half turn about z changes a crystal/);
  for (const study of ['light', 'motion'] as const) {
    await assert.rejects(run({ study, m: 2 }), /m is 0 .* or 1|whole number/);
    await assert.rejects(run({ study, sides: ['bnd:cell.e0', 'bnd:cell.e1'] }), /select all|no partner|walls differ|outside|do not match|lies on a side/);
  }
});

test('two sides on one line: the middle is the axis and needs a corner', () => {
  const t = turnedSides([1, 1, 0, 0, 2, 2, 1, 1], 'x').turn!;
  assert.deepEqual([t.sectors, t.cos, t.sin, ...t.centre], [2, -1, 0, 1, 1]);
  assert.throws(() => turnedSides([-1, 0, 1, 0, 1, 0, 2, 0, -2, 0, -1, 0], 'x'), /corner of the drawing/);
});
