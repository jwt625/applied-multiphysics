// SPDX-License-Identifier: GPL-3.0-or-later
// Ports with the modes of a section for solids, also piezoelectric (lane wave8-d, 2026-12-28): the waves of a plate against partial
// waves, a straight guide, a step, a source between ports and between absorbing layers, a strip in 3D against the modes of a cell.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { boxMesh, nCells, rectTriMesh } from '../src/common/mesh.ts';
import type { Mesh } from '@amp/spec/types';
import { assemblePiezo, solvePiezo } from '../src/coupled/piezo.ts';
import { solvePiezoDriven } from '../src/coupled/piezo-driven.ts';
import { sectionModes, sectionOf, type SolidPort } from '../src/coupled/section-modes.ts';
import { ceramic, plateWaves } from './piezo-waves-common.ts';
import { prepareRun, runStudy, studyReadiness } from '../src/index.ts';

const h = 5e-4, m0 = ceramic(0.4), w0 = 2 * Math.PI, crystal = [m0];
const body = (mesh: Mesh, solid = new Uint8Array(nCells(mesh)).fill(1)) => ({ mesh, model: mesh.dim === 3 ? '3d' as const : 'plane-strain' as const, solid, dielectric: solid, matOf: new Int32Array(nCells(mesh)), mats: crystal, solidBcs: [], ground: [] as string[], potentials: [] });
const plate = (x: [number, number], ny = 12, nx = Math.round(((x[1] - x[0]) / h) * ny)) => rectTriMesh({ x, y: [-h, 0], nx, ny, order: 2 });
const val = (s: { scalars: Record<string, { value: number } | undefined> }, k: string): number => { const v = s.scalars[k]?.value; assert.ok(v !== undefined, `no result ${k}`); return v; };
const side = (id: string, at: string, mode?: number): SolidPort => ({ id, select: [`bnd:rect.${at}`], ...(mode ? { incident: { mode, P: 1 } } : {}) });

test('waves of a piezoelectric plate from its end face: every one on the closed form, list complete, energy against the phase sorted by its energy', () => {
  for (const [f, n] of [[2e5, 2], [1e6, 2], [4e6, 5], [8e6, 6]] as const) {
    const p = { ...body(plate([0, h])), floating: [], study: { kind: 'frequency' as const } }, S = sectionOf(p, assemblePiezo(p), 'r', ['bnd:rect.right']), r = sectionModes(S, w0 * f, 8);
    assert.equal(r.travelling, n); assert.ok(r.proved);
    for (const m of r.modes.slice(0, n)) { const k = Math.abs(m.beta[0]), c = (w0 * f) / k; assert.ok(plateWaves(m0, h, k, false, 0.9 * c, 1.1 * c).some((v) => Math.abs(c / v - 1) < 6e-4), `${f} ${m.beta}`); }
    assert.equal(r.modes.filter((m) => m.travelling && m.beta[0] < 0).length, f === 4e6 ? 1 : 0);
    for (const m of r.modes.slice(n)) assert.ok(m.beta[1] < 0);
    // orthogonal in the pair of displacement and load, not in the displacement
    const dot = (a: { re: Float64Array; im: Float64Array }, b: { re: Float64Array; im: Float64Array }): [number, number] => { let u = 0, v = 0; for (let i = 0; i < a.re.length; i++) { u += a.re[i]! * b.re[i]! - a.im[i]! * b.im[i]!; v += a.re[i]! * b.im[i]! + a.im[i]! * b.re[i]!; } return [u, v]; };
    r.modes.forEach((a, i) => r.modes.forEach((b, j) => { const u = dot(a.q0, b.f), v = dot(a.f0, b.q), z = (w0 * f * Math.hypot(u[0] - v[0], u[1] - v[1])) / 4; if (i !== j) assert.ok(z < 1e-5, `${i} ${j} ${z}`); else if (i < n) assert.ok(Math.abs(z - 1) < 1e-9); }));
  }
});

test('straight guide: each wave passes whole, with the phase beta L', async () => {
  const L = 2.3 * h;
  for (const [f, n] of [[1e6, 2], [4e6, 5]] as const) for (let mode = 1; mode <= n; mode++) {
    const s = await solvePiezoDriven({ ...body(plate([0, L])), terminals: [], freqs: [f], ports: [side('a', 'left', mode), side('b', 'right')] });
    assert.ok(Math.abs(val(s, `P_b_${mode}`) - 1) < 2e-4); assert.ok(Math.abs(val(s, 'P_ports') - 1) < 2e-4);
    for (let i = 1; i <= n; i++) { assert.ok(val(s, `P_a_${i}`) < 1e-6); if (i !== mode) assert.ok(val(s, `P_b_${i}`) < 1e-6); }
    const turn = val(s, `S_b_${mode}_phase`) + val(s, `beta_b_${mode}`) * L;
    assert.ok(Math.abs(turn - w0 * Math.round(turn / w0)) < 6e-3, `${f} ${mode} ${turn}`);
  }
});

/** plate whose lower third is a softer crystal from x = 0 on */
const stepped = (a: number, b: number, ny = 12) => {
  const c = body(rectTriMesh({ x: [-a, b], y: [-h, 0], nx: Math.round(((a + b) / h) * ny), ny, order: 2 })), { mesh, matOf } = c;
  for (let e = 0; e < matOf.length; e++) { let x = 0, y = 0; for (let i = 0; i < 3; i++) { x += mesh.nodes[2 * mesh.cells.conn[6 * e + i]!]! / 3; y += mesh.nodes[2 * mesh.cells.conn[6 * e + i]! + 1]! / 3; } if (x > 0 && y < (-2 * h) / 3) matOf[e] = 1; }
  const m1 = ceramic(-1);
  return { ...c, mats: [m0, { ...m1, C: m1.C.map((r) => r.map((v) => 0.15 * v)) }] };
};

test('step between two guides: powers add up, S is symmetric, and the place of the ports does not matter', async () => {
  const f = 3.2e6, run = async (a: number, b: number, l: number, r: number) => solvePiezoDriven({ ...stepped(a, b), terminals: [], freqs: [f], ports: [side('l', 'left', l), side('r', 'right', r)] });
  const tol = 2e-3, one = await run(h, h, 1, 0), nl = val(one, 'modes_l'), nr = val(one, 'modes_r');
  assert.ok(nl >= 2 && nr >= 2 && nl !== nr, `${nl} ${nr}`);
  const amp = (s: typeof one, k: string): [number, number] => [val(s, `${k}_re`), val(s, `${k}_im`)];
  const from: Array<Array<[number, number]>> = [];
  for (let i = 1; i <= nl + nr; i++) {
    const s = i <= nl ? await run(h, h, i, 0) : await run(h, h, 0, i - nl);
    assert.ok(Math.abs(val(s, 'P_ports') - 1) < tol, `${i} ${val(s, 'P_ports')}`);
    from.push([...Array.from({ length: nl }, (_, j) => amp(s, `S_l_${j + 1}`)), ...Array.from({ length: nr }, (_, j) => amp(s, `S_r_${j + 1}`))]);
  }
  let off = 0; from.forEach((r, i) => r.forEach((v, j) => { off = Math.max(off, Math.hypot(v[0] - from[j]![i]![0], v[1] - from[j]![i]![1])); }));
  assert.ok(off < 5 * tol, `symmetry ${off}`);
  // more than one wave takes part on both sides
  assert.ok(from[0]!.filter((v) => Math.hypot(...v) > 0.05).length >= 3, JSON.stringify(from[0]));
  const long = await run(1.5 * h, 2 * h, 1, 0);
  for (let j = 0; j < nl + nr; j++) assert.ok(Math.abs(val(long, `P_${j < nl ? 'l' : 'r'}_${j < nl ? j + 1 : j - nl + 1}`) - Math.hypot(...from[0]![j]!) ** 2) < 2 * tol);
});

test('source between two ports and between two absorbing layers: the same admittance, and all electric power leaves in the modes', async () => {
  const f = 1e6, lam = 4 * h, make = (b: number) => ({ ...body(rectTriMesh({ x: [-b, b], y: [-h, 0], nx: Math.round((2 * b * 8) / h), ny: 8, order: 2 })), ground: ['bnd:rect.bottom'], freqs: [f] });
  // the upper face is a boundary of its own near the middle
  const cut = (c: ReturnType<typeof make>) => { const m = c.mesh, top = m.entities.boundaries.findIndex((b) => b.id === 'bnd:rect.top'), k = m.entities.boundaries.length; m.entities.boundaries.push({ id: 'bnd:pad' }); for (let e = 0; e < m.facets.boundary.length; e++) if (m.facets.boundary[e] === top && Math.abs(m.nodes[2 * m.facets.conn[3 * e + 2]!]!) < h / 2) m.facets.boundary[e] = k; return { ...c, terminals: [{ id: 't', select: ['bnd:pad'], V: 1 }] }; };
  const A = cut(make(1.5 * h)), a = await solvePiezoDriven({ ...A, ports: [side('l', 'left'), side('r', 'right')] });
  const P = val(a, 'Y_t_re') / 2;
  assert.ok(P > 0 && Math.abs(val(a, 'P_ports') / P - 1) < 1e-4, `${val(a, 'P_ports')} ${P}`);
  const x0 = 1.5 * h, B = cut(make(x0 + 2 * lam)), of = Int32Array.from({ length: nCells(B.mesh) }, (_, e) => { let x = 0; for (let i = 0; i < 3; i++) x += B.mesh.nodes[2 * B.mesh.cells.conn[6 * e + i]!]! / 3; return x < -x0 ? 0 : x > x0 ? 1 : -1; });
  const b = await solvePiezoDriven({ ...B, layers: { ids: ['l', 'r'], of, R0: 1e-6, order: 2 } });
  for (const k of ['Y_t_re', 'Y_t_im']) assert.ok(Math.abs(val(a, k) / val(b, k) - 1) < 2e-3, `${k} ${val(a, k)} ${val(b, k)}`);
});

test('strip in 3D: beta of the section gives the frequency back in a cell at that wavevector; all power passes; a normal along -y', async () => {
  const b = 0.7e-3, t = 0.3e-3, f = 1.2e6, n = 4;
  const strip = (L: number, nl: number, by = 1) => body(boxMesh({ x: [0, b], y: [0, L], z: [0, t], nx: 4 * by, ny: nl, nz: 2 * by, cell: 'tet10' }));
  const p = { ...strip(b / 4, 2, 2), floating: [], study: { kind: 'frequency' as const } }, S = sectionOf(p, assemblePiezo(p), 'e', ['bnd:box.ymin']), r = sectionModes(S, w0 * f, 4);
  assert.deepEqual(S.normal.map((v) => Math.round(v) + 0), [0, -1, 0]); assert.ok(r.proved); assert.equal(r.travelling, n);
  const L = b / 4;
  for (const m of r.modes.slice(0, n)) {
    const s = await solvePiezo({ ...p, periodic: [{ id: 'y', select: ['bnd:box.ymin', 'bnd:box.ymax'], k: (Math.abs(m.beta[0]) * L) / w0 }], study: { kind: 'eigen', nModes: 5 } });
    assert.ok([...s.steps!.values].some((v) => Math.abs(v / f - 1) < 1e-3), `${m.beta} ${s.steps!.values}`);
  }
  for (let mode = 1; mode <= n; mode++) {
    const g = await solvePiezoDriven({ ...strip(1.5 * b, 9), terminals: [], freqs: [f], ports: [{ id: 'a', select: ['bnd:box.ymin'], incident: { mode, P: 1 } }, { id: 'b', select: ['bnd:box.ymax'] }] });
    assert.ok(val(g, `P_b_${mode}`) > 0.997 && Math.abs(val(g, 'P_ports') - 1) < 3e-3, `${mode} ${val(g, `P_b_${mode}`)} ${val(g, 'P_ports')}`);
  }
});

/** crystal with its x axis across the plate (upwards): the middle plane is a mirror plane, also for the piezoelectric tensor */
const LN = { rho: '4700 kg/m^3', C: { symmetry: 'trigonal-3m', unit: 'GPa', components: { C11: 203, C12: 53, C13: 75, C14: 9, C33: 243, C44: 60 } }, e_piezo: { symmetry: 'trigonal-3m', unit: 'C/m^2', components: { e15: 3.7, e22: 2.5, e31: 0.2, e33: 1.3 } }, eps_r: { symmetry: 'uniaxial', unit: '1', components: { perp: 44, par: 29 } } };
type Box = [string, number, number, number, number];
/** boxes [id, x0, x1, y0, y1] in um; `dry`: they carry the potential alone */
const guide = (boxes: Box[], ports: unknown[], o: { more?: unknown[]; es?: unknown[]; euler?: string[]; dry?: string[]; f?: string; pz?: object } = {}): any => {
  const all = boxes.map((b) => `dom:${b[0]}`), dry = (o.dry ?? []).map((d) => `dom:${d}`), solid = all.filter((d) => !dry.includes(d));
  return { schema: 'amp-spec/0', id: 'x', title: 'x', geometry: { dim: 2, features: boxes.map(([id, a, b, c, d]) => ({ id, type: 'rect', settings: { size: [`${b - a} um`, `${d - c} um`], center: [`${(a + b) / 2} um`, `${(c + d) / 2} um`] } })) }, mesh: { size: { hmax: '0.08 um' } },
    materials: [{ id: 'm', override: LN, select: solid }, ...(dry.length ? [{ id: 'air', override: { eps_r: 1 }, select: dry }] : [])], couplings: [{ id: 'pz', type: 'piezoelectric', from: 'u', to: 'v', settings: { euler: o.euler ?? ['0 deg', '0 deg', '90 deg'], ...o.pz } }],
    physics: [{ id: 'u', type: 'elastic', select: solid, settings: { model: 'plane-strain' }, bcs: [...ports, ...(o.more ?? [])] }, { id: 'v', type: 'electrostatics', select: all, bcs: o.es ?? [] }], studies: [{ id: 's', type: 'frequency', physics: ['u', 'v'], settings: { values: [o.f ?? '7 GHz'] } }] };
};
type Out = { scalars: Record<string, { value: number }>; notes?: string[] };
const solved = async (m: any): Promise<Out> => await runStudy(await prepareRun(m, { studyId: 's' }) as never) as Out;
const ends = (mode?: number, P?: string) => [{ id: 'l', type: 'port', select: ['bnd:r.left'], ...(mode ? { settings: { mode, ...(P ? { P } : {}) } } : {}) }, { id: 'k', type: 'port', select: ['bnd:r.right'] }];

test('mirror plane along the guide: half of it with a port gives the waves and powers of the whole, for both kinds of symmetry', async () => {
  const whole: Box[] = [['r', -1.5, 1.5, -0.2, 0.2], ['b', -0.2, 0.4, 0.2, 0.4], ['c', -0.2, 0.4, -0.4, -0.2]], half: Box[] = [['r', -1.5, 1.5, 0, 0.2], ['b', -0.2, 0.4, 0.2, 0.4]];
  const one = await solved(guide(whole, ends(1))), two = await solved(guide(whole, ends(2)));
  assert.equal(val(one, 'modes_l'), 3);
  const plane = (normal: number[], es: unknown[]) => guide(half, ends(1, '0.5 W/m'), { more: [{ id: 'mid', type: 'roller', select: ['bnd:r.bottom'], settings: { normal } }], es });
  // the potential is even about the plane with the stretching wave, and odd (0 V on the plane) with the bending ones
  const even = await solved(plane([0, 1], [])), odd = await solved(plane([1, 0], [{ id: 'g', type: 'ground', select: ['bnd:r.bottom'] }]));
  assert.equal(val(even, 'modes_l'), 1); assert.equal(val(odd, 'modes_l'), 2);
  const like = (h: Out, w: Out, n: Array<[number, number]>): void => { for (const [i, j] of n) for (const p of ['l', 'k']) { assert.ok(Math.abs(val(h, `beta_${p}_${i}`) / val(w, `beta_${p}_${j}`) - 1) < 1e-3); assert.ok(Math.abs(2 * val(h, `P_${p}_${i}`) - val(w, `P_${p}_${j}`)) < 5e-3, `${p} ${i}: ${2 * val(h, `P_${p}_${i}`)} ${val(w, `P_${p}_${j}`)}`); } };
  like(even, two, [[1, 2]]); like(odd, one, [[1, 1], [2, 3]]);
});

test('transducer on a guide with both ends open: sent power, received current and power in a resistor agree; the power check covers sources', async () => {
  const guideOf = (V: object, mode?: number, pz = {}) => guide([['r', -1.5, 1.5, -0.2, 0.2], ['p', -0.5, -0.25, 0.2, 0.25], ['q', 0.25, 0.5, 0.2, 0.25]], ends(mode), { euler: ['0 deg', '90 deg', '90 deg'], f: '3 GHz', pz, es: [{ id: 't', type: 'terminal', select: ['bnd:p.bottom'], settings: V }, { id: 'e', type: 'ground', select: ['bnd:q.bottom'] }] });
  const send = await solved(guideOf({ V: '1 V' }));
  assert.ok(Math.abs(val(send, 'P_ports') / (val(send, 'Y_t_re') / 2) - 1) < 1e-4);
  for (const mode of [1, 2]) {
    // reciprocity: current into a short circuit from a wave of 1 W, against the power sent into that wave by 1 V
    const get = await solved(guideOf({ V: '0 V' }, mode));
    assert.ok(Math.abs((val(get, 'I_t_abs') ** 2) / (16 * val(send, `P_l_${mode}`)) - 1) < 1e-3, `${val(get, 'I_t_abs') ** 2 / 16} ${val(send, `P_l_${mode}`)}`);
  }
  const load = await solved(guideOf({ V: '0 V', series: { R: '4 ohm' } }, 1, { length: '1 m' }));
  assert.ok(2 * val(load, 'I_t_abs') ** 2 > 3e-3 && Math.abs(val(load, 'P_ports') + 2 * val(load, 'I_t_abs') ** 2 - 1) < 1e-4);
  for (const s of [send, load]) assert.ok(!(s.notes ?? []).some((n) => /power that leaves through the ports/.test(n)));
});

test('what lies beside or behind a port is said', async () => {
  const boxes: Box[] = [['r', -0.6, 0.6, -0.2, 0.2], ['a', -0.6, 0.6, 0.2, 0.5]], notes = async (m: any): Promise<string> => ((await solved(m)).notes ?? []).join(' ');
  const both = [{ id: 'l', type: 'port', select: ['bnd:r.left', 'bnd:a.left'], settings: { mode: 1 } }, { id: 'k', type: 'port', select: ['bnd:r.right', 'bnd:a.right'] }];
  assert.match(await notes(guide(boxes, ends(1), { dry: ['a'] })), /beside port 'l' the electric field reaches the end of a space that the port leaves out/);
  assert.doesNotMatch(await notes(guide(boxes, both, { dry: ['a'] })), /port 'l'/);
  await assert.rejects(solved(guide(boxes, [{ ...ends(1)[0], select: ['bnd:a.left'] }, ends()[1]], { dry: ['a'] })), /covers no solid/);
  await assert.rejects(solved(guide(boxes, [ends(1)[0], { ...ends()[1], select: ['bnd:r.left'] }])), /ports 'l' and 'k' cover the same face/);
  await assert.rejects(solved(guide(boxes, [ends(1)[0], { ...ends()[1], select: ['bnd:a.bottom'] }])), /lies between two bodies/);
  await assert.rejects(solved(guide(boxes, ends(1), { more: [{ id: 'h', type: 'fixed', select: ['bnd:r.bottom', 'bnd:a.top'] }], f: '1 GHz' })), /no mode travels/);
});

test('power of the wave that comes in is asked in the unit of the results; a port beside periodic sides, a damped density, a layer or a fluid is refused with the reason', async () => {
  const boxes: Box[] = [['r', -0.5, 0.5, -0.2, 0.2], ['x', 0.5, 1, -0.2, 0.2]], P = (v: string, pz = {}) => solved(guide([boxes[0]!], ends(1, v), { pz }));
  const two = await P('2 W/m'); assert.equal(two.scalars.P_ports!.value > 1.99 && two.scalars.P_ports!.value < 2.01, true); assert.equal((two.scalars.P_ports as { unit?: string }).unit, 'W/m');
  await assert.rejects(P('2 W'), /P must be given in W\/m: a 2D model stands for one metre of depth/);
  const long = await P('2 W', { length: '10 um' }); assert.ok(Math.abs(val(long, 'P_ports') - 2) < 0.01); assert.equal((long.scalars.P_ports as { unit?: string }).unit, 'W');
  await assert.rejects(P('2 W/m', { length: '10 um' }), /P must be given in W: the piezoelectric coupling gives the length/);
  const at = [ends(1)[0], { id: 'k', type: 'port', select: ['bnd:x.right'] }], but = (more: object) => solved(guide(boxes, at, { more: [more] }));
  await assert.rejects(but({ id: 'side', type: 'periodic', select: ['bnd:r.top', 'bnd:r.bottom', 'bnd:x.top', 'bnd:x.bottom'], settings: { k: 0.1 } }), /port 'l' and the periodic condition 'side' cannot be used together/);
  await assert.rejects(but({ id: 'soak', type: 'damped-density', select: ['dom:x'], settings: { strength: '0.1' } }), /port 'l' and the damped density 'soak' cannot be used together/);
  await assert.rejects(but({ id: 'lay', type: 'pml', select: ['dom:x'] }), /port 'k' ends an absorbing layer/);
  const wet = guide([boxes[0]!], ends(1)); wet.geometry.features.push({ id: 'w', type: 'rect', settings: { size: ['1 um', '0.4 um'], center: ['0 um', '0.4 um'] } });
  wet.materials.push({ id: 'water', override: { rho: '1000 kg/m^3', c: '1480 m/s' }, select: ['dom:w'] }); wet.physics.push({ id: 'p', type: 'acoustics', select: ['dom:w'] }); wet.couplings.push({ id: 'touch', type: 'acoustic-structure', from: 'u', to: 'p' }); wet.studies[0].physics.push('p');
  await assert.rejects(solved(wet), /cannot be used while a fluid touches it/);
});

test('refused in plain words', async () => {
  const c = { ...body(plate([0, h], 4)), terminals: [], freqs: [1e6] };
  await assert.rejects(solvePiezoDriven({ ...c, ports: [side('a', 'left', 7)] }), /mode 7 is to come in, but only 2 modes travel at 1 MHz/);
  await assert.rejects(solvePiezoDriven({ ...c, ports: [{ id: 'a', select: ['bnd:rect.left', 'bnd:rect.top'] }] }), /one flat end face/);
  await assert.rejects(solvePiezoDriven({ ...c, mats: [ceramic(0.4, 0.01)], ports: [side('a', 'left')] }), /losses/);
  await assert.rejects(solvePiezoDriven({ ...c, terminals: [{ id: 't', select: ['bnd:rect.top'], V: 1 }], ground: ['bnd:rect.bottom'], ports: [side('a', 'left')] }), /touches the terminal 't'/);
});

test('from a model file: a plain solid between ports, a wave of 3 mW with a phase, two frequencies; what is refused', async () => {
  const model = (bcs: unknown[], study: object): any => ({
    schema: 'amp-spec/0', id: 'x', title: 'x', geometry: { dim: 2, features: [{ id: 'r', type: 'rect', settings: { size: ['4 mm', '1 mm'], center: ['2 mm', '0 mm'] } }] }, mesh: { size: { hmax: '0.2 mm' } },
    materials: [{ id: 'm', override: { E: '100 GPa', nu: 0.3, rho: '5000 kg/m^3' }, select: ['dom:r'] }], physics: [{ id: 'u', type: 'elastic', select: ['dom:r'], settings: { model: 'plane-strain' }, bcs }], studies: [{ id: 's', physics: ['u'], ...study }],
  });
  const ends = [{ id: 'in', type: 'port', select: ['bnd:r.left'], settings: { mode: 2, P: '3 mW/m', phase: '30 deg' } }, { id: 'out', type: 'port', select: ['bnd:r.right'], settings: { decaying: 6 } }], freq = { type: 'frequency', settings: { values: ['0.4 MHz', '0.8 MHz'] } };
  const s = await runStudy(await prepareRun(model(ends, freq), { studyId: 's' }) as never) as { scalars: Record<string, { value: number }>; notes?: string[] };
  for (const i of [0, 1]) {
    assert.equal(val(s, `modes_out_${i}`), 2);
    assert.ok(Math.abs(val(s, `P_out_2_${i}`) / 3e-3 - 1) < 1e-3, `${val(s, `P_out_2_${i}`)}`);
    const turn = val(s, `S_out_2_phase_${i}`) + val(s, `beta_out_2_${i}`) * 4e-3; assert.ok(Math.abs(turn - w0 * Math.round(turn / w0)) < 5e-3, `${turn}`);
  }
  assert.ok(!(s.notes ?? []).some((n) => /no bound|port/.test(n)), `${s.notes}`);
  const why = (m: any): string => { const x = studyReadiness(m, 's') as unknown; return JSON.stringify(x); };
  assert.match(why(model(ends, { type: 'eigen', settings: { nModes: 2 } })), /belongs to frequency studies, not to an eigen study/);
  assert.match(why(model([{ ...ends[1], settings: {} }], freq)), /nothing drives the solid/);
  assert.match(why(model([...ends, { id: 'p', type: 'periodic', select: ['bnd:r.top', 'bnd:r.bottom'] }], freq)), /port 'in' and the periodic condition 'p' cannot be used together/);
});
