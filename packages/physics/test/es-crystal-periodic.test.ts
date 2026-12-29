// SPDX-License-Identifier: GPL-3.0-or-later
// Electrostatics with a permittivity that depends on the direction in 3D, and with sides on which the potential repeats.
//   tilted crystal between plates, all sides periodic: E = V / d everywhere, C = eps0 eps_zz A / d with
//     eps_zz = perp + (par - perp) cos^2(tilt); with charge-free sides the sideways D has nowhere to go and C is smaller
//   stretched axis: a crystal with its axis along z is an isotropic body of sqrt(perp par) and height h sqrt(perp / par);
//     the matrices of the two are the same, so C is, to rounding, for any electrodes
//   tensor against the 2D solver: a bar that is even along x, y or z has the potential of its section, sign included
//   force: on a metal bar inside a turned crystal, against the change of the capacitance with a small shift; on a bar that
//     crosses a repeating side, against another place of the cell, two periods, and mirror planes in place of the condition
//   strips that repeat: the place of the cell and the number of periods in it do not matter
// The permittivities are numbers of the tests.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy, EPS0 } from '../src/index.ts';
import { evaluateField } from '../../post/src/index.ts';

const PERP = 40, PAR = 10, crystal = { eps_r: { symmetry: 'uniaxial', components: { perp: PERP, par: PAR } } };
const DEG = Math.PI / 180, um = (v: number): string => `${v} um`;
const run = async (spec: Record<string, unknown>) => { const prep = await prepareRun(spec); return { sol: await runStudy(prep), mesh: prep.mesh }; };
const cap = (x: { sol: { scalars: Record<string, { value: number }> } }): number => x.sol.scalars.C_top_top!.value;
const at = (x: Awaited<ReturnType<typeof run>>, p: number[]): number => evaluateField(x.mesh, x.sol.fields[0]!, p).values[0]!;
const near = (a: number, b: number, tol: number, what: string): void => assert.ok(Math.abs(a / b - 1) < tol, `${what}: ${a} against ${b}`);
const model = (dim: number, features: unknown[], override: unknown, dom: string, bcs: unknown[], h: number, crystals?: unknown, refine?: unknown[]): Record<string, unknown> => ({
  schema: 'amp-spec/0', id: 'es-test', title: 'electrostatics test', geometry: { dim, features }, materials: [{ id: 'M', override, select: [dom] }],
  physics: [{ id: 'es', type: 'electrostatics', select: [dom], ...(crystals ? { settings: { crystals } } : {}), bcs }],
  mesh: { size: { hmax: um(h) }, ...(refine ? { refine } : {}) }, studies: [{ id: 's', type: 'stationary', physics: ['es'] }],
});

/** Slab 3 x 2 x 1 um between plates, crystal axis tilted in a plane that is itself turned about z. */
const slab = (tilt: number, turn: number, periodic: boolean) => {
  const [c, s, k, t] = [Math.cos(tilt * DEG), Math.sin(tilt * DEG), Math.cos(turn * DEG), Math.sin(turn * DEG)];
  // crystal directions along model z and along the model direction in the plane that is perpendicular to the tilt
  const A = [s * k, s * t, c], P = [-t, k, 0], X = [P[1]! * A[2]! - P[2]! * A[1]!, P[2]! * A[0]! - P[0]! * A[2]!, P[0]! * A[1]! - P[1]! * A[0]!];   // crystal z, y, x in the model
  const along = (i: number) => [X[i]!, P[i]!, A[i]!];
  return model(3, [{ id: 'b', type: 'rect', settings: { size: [um(3), um(2)], center: [um(0), um(0)] } }, { id: 'st', type: 'extrude', settings: { layers: [{ id: 'l', thickness: um(1), sketch: ['b'], nz: 2 }] } }], crystal, 'dom:b', [
    { id: 'top', type: 'terminal', select: ['bnd:st.top'] }, { id: 'g', type: 'ground', select: ['bnd:st.bottom'] },
    ...(periodic ? [{ id: 'px', type: 'periodic', select: ['bnd:b.left', 'bnd:b.right'] }, { id: 'py', type: 'periodic', select: ['bnd:b.bottom', 'bnd:b.top'] }] : []),
  ], 0.7, [{ material: 'M', x: along(0), z: along(2) }]);
};

test('a tilted crystal between plates with periodic sides has C = eps0 eps_zz A / d', async () => {
  for (const [tilt, turn] of [[0, 0], [90, 20], [35, 25]] as const) {
    const C = cap(await run(slab(tilt, turn, true))), ezz = PERP + (PAR - PERP) * Math.cos(tilt * DEG) ** 2;
    near(C, (EPS0 * ezz * 6e-12) / 1e-6, 1e-9, `tilt ${tilt}`);
  }
  const shut = cap(await run(slab(35, 25, false))), open = cap(await run(slab(35, 25, true)));
  assert.ok(shut < 0.97 * open, `charge-free sides ${shut} against periodic ${open}`);
});

test('the same cell with its layers stacked along x or y: same capacitance', async () => {
  const C = cap(await run(slab(35, 25, true)));
  for (const axis of ['x', 'y'] as const) {
    // x and z give the crystal directions along the axes of the model, which stand elsewhere on the turned cell
    const s = slab(35, 25, true) as any, c = s.physics[0].settings.crystals[0], { x, z } = c, y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    s.geometry.features.at(-1).settings.axis = axis; [c.x, c.z] = axis === 'x' ? [z, y] : [y, x];
    near(cap(await run(s)), C, 1e-9, `stack along ${axis}`);
  }
});

test('a crystal with its axis along z is an isotropic body of another height', async () => {
  const s = Math.sqrt(PAR / PERP), body = (h: number, override: unknown, crystals?: unknown) => model(3, [
    { id: 'pad', type: 'rect', settings: { size: [um(1), um(0.6)], center: [um(-0.4), um(0.1)] } }, { id: 'all', type: 'rect', settings: { size: [um(3), um(2)], center: [um(0), um(0)] } }, { id: 'rest', type: 'difference', settings: { base: 'all', tools: ['pad'], keepTools: true } },
    { id: 'st', type: 'extrude', settings: { layers: [{ id: 'l', thickness: um(h), sketch: ['pad', 'rest'], nz: 3 }] } }], override, 'dom:st',
  [{ id: 'top', type: 'terminal', select: ['bnd:pad.l.top'] }, { id: 'g', type: 'ground', select: ['bnd:st.bottom'] }], 0.5, crystals);
  const C = cap(await run(body(1, crystal, [{ material: 'M', x: [1, 0, 0], z: [0, 0, 1] }])));
  near(C, cap(await run(body(1 / s, { eps_r: Math.sqrt(PAR * PERP) }))), 1e-9, 'stretched axis');
  assert.ok(Math.abs(C / cap(await run(body(1, { eps_r: Math.sqrt(PAR * PERP) }))) - 1) > 0.05);
});

test('a crystal bar along x, y or z has the potential of its 2D section', async () => {
  // section (a, b) with the crystal axis at 30 degrees from a; electrodes on part of the lower and upper side
  const sketch = [{ id: 'q', type: 'polygon', settings: { points: [[0, 0], [1.2, 0], [2, 0], [2, 1], [0.8, 1], [0, 1]].map((p) => p.map(um)) } }], ends = (l: string) => [{ id: 'top', type: 'terminal', select: [`bnd:q.e3${l}`] }, { id: 'g', type: 'ground', select: [`bnd:q.e0${l}`] }];
  const refine = [{ select: ['bnd:q.e0', 'bnd:q.e3'], h: um(0.06) }], c = Math.cos(30 * DEG), s = Math.sin(30 * DEG);
  const flat = await run(model(2, sketch, crystal, 'dom:q', ends(''), 0.12, [{ material: 'M', cut: 'x', propagation: 'y', rotation: '-30 deg' }], refine));
  const P = [0.3, 0.45], V = at(flat, P.map((v) => v * 1e-6));
  const mirrored = at(flat, [(2 - P[0]!) * 1e-6, (1 - P[1]!) * 1e-6]);
  assert.ok(Math.abs(V + mirrored - 1) < 1e-3, 'half turn of the section exchanges the electrodes');
  for (const axis of ['x', 'y', 'z'] as const) {
    // the crystal axis z lies in the section (a, b) = (y, z), (z, x), (x, y): components along the model axes
    const [a, b, n] = { x: [1, 2, 0], y: [2, 0, 1], z: [0, 1, 2] }[axis] as [number, number, number], Z = [0, 0, 0], Y = [0, 0, 0], X = [0, 0, 0];
    Z[a] = c; Z[b] = s; X[n] = -1; Y[a] = -s; Y[b] = c;   // right-handed: X = Y x Z
    const dir = (i: number) => [X[i]!, Y[i]!, Z[i]!];
    const bar = await run(model(3, [...sketch, { id: 'st', type: 'extrude', settings: { axis, layers: [{ id: 'l', thickness: um(0.5), sketch: ['q'], nz: 1 }] } }], crystal, 'dom:q', ends('.l'), 0.12, [{ material: 'M', x: dir(0), z: dir(2) }], refine));
    near(cap(bar), cap(flat) * 0.5e-6, 1e-3, `capacitance, bar along ${axis}`);
    const p = [0, 0, 0]; p[a] = P[0]! * 1e-6; p[b] = P[1]! * 1e-6; p[n] = 0.25e-6;
    assert.ok(Math.abs(at(bar, p) - V) < 1e-3, `potential, bar along ${axis}: ${at(bar, p)} against ${V}`);
  }
});

/** Strips on a dielectric, period 3 um: a wide one at 1 V, a narrow one grounded, nearer to it on one side. */
const strips = (from: number, periods: number, sides: 'periodic' | 'charge-free' = 'periodic'): Record<string, unknown> => {
  const L = 3 * periods, on = (x0: number, w: number, id: string) => Array.from({ length: periods + 2 }, (_, i) => [x0 + 3 * (i - 1), x0 + 3 * (i - 1) + w] as const).map(([a, b]) => [Math.max(a, from), Math.min(b, from + L)] as const).filter(([a, b]) => b - a > 1e-9)
    .map(([a, b], i) => ({ id: `${id}${i}`, type: 'polyline', settings: { points: [[um(a), um(0)], [um(b), um(0)]] } }));
  const hot = on(0, 1, 'hot'), cold = on(1.4, 0.5, 'cold');
  return { ...model(2, [{ id: 'box', type: 'rect', settings: { size: [um(L), um(6)], center: [um(from + L / 2), um(0)] } }, ...hot, ...cold], { eps_r: 4 }, 'dom:box', [
    { id: 'top', type: 'terminal', select: hot.map((f) => `bnd:${f.id}.e0`) }, { id: 'g', type: 'ground', select: cold.map((f) => `bnd:${f.id}.e0`) },
    ...(sides === 'periodic' ? [{ id: 'p', type: 'periodic', select: ['bnd:box.left', 'bnd:box.right'] }] : []),
  ], 0.3, undefined, [{ select: [...hot, ...cold].map((f) => `bnd:${f.id}.e0`), h: um(0.03) }]) };
};

test('strips that repeat: neither the place of the cell nor the number of periods changes the capacitance', async () => {
  const C = cap(await run(strips(-0.8, 1)));
  near(cap(await run(strips(0.35, 1))), C, 2e-3, 'cell that cuts through the wide strip');
  near(cap(await run(strips(-0.8, 2))), 2 * C, 2e-3, 'two periods');
  assert.ok(cap(await run(strips(-0.8, 1, 'charge-free'))) < 0.99 * C, 'charge-free sides are another problem');
});

const force = (x: Awaited<ReturnType<typeof run>>, id: string, axis: number, of = '_top'): number => { const n = `F_${id}_${'xyz'[axis]}${of}`, v = x.sol.scalars[n]; assert.ok(v, `no ${n}; have ${Object.keys(x.sol.scalars).join(', ')}`); return v.value; };

test('metal bar inside a turned crystal: force against the change of the capacitance with its place', async () => {
  // round bar off the middle of a grounded square, crystal axis at 30 degrees: the force has two components, and the crystal turns its direction
  const c = Math.cos(30 * DEG), s = Math.sin(30 * DEG);
  const sketch = (a0: number, b0: number) => [{ id: 'wall', type: 'rect', settings: { size: [um(2), um(2)], center: [um(0), um(0)] } }, { id: 'metal', type: 'circle', settings: { center: [um(a0), um(b0)], radius: um(0.35) } }, { id: 'q', type: 'difference', settings: { base: 'wall', tools: ['metal'] } }];
  const on = (id: string, l: string) => (id === 'metal' ? ['bnd:metal.edge'] : ['left', 'right', 'top', 'bottom'].map((e) => `bnd:wall.${e}${l}`)), bcs = (l: string) => [{ id: 'top', type: 'terminal', select: on('metal', l) }, { id: 'g', type: 'ground', select: on('wall', l) }, { id: 'f', type: 'force-calculation', select: on('metal', l) }];
  const flat = (a: number, b: number) => run(model(2, sketch(a, b), crystal, 'dom:q', bcs(''), 0.1, [{ material: 'M', cut: 'x', propagation: 'y', rotation: '-30 deg' }], [{ select: on('metal', ''), h: um(0.02) }]));
  const A = 0.25, B = 0.1, d = 0.02, slope = async (i: number) => (cap(await flat(A + (i ? 0 : d), B + (i ? d : 0))) - cap(await flat(A - (i ? 0 : d), B - (i ? d : 0)))) / (4 * d * 1e-6);   // half of dC/dx
  const ref = [await slope(0), await slope(1)], sec = await flat(A, B);
  assert.ok(Math.min(...ref.map(Math.abs)) > 0.05 * Math.max(...ref.map(Math.abs)), `both components count: ${ref}`);
  for (const i of [0, 1]) near(force(sec, 'f', i), ref[i]!, 0.01, `section, component ${i}`);
  for (const axis of ['x', 'y', 'z'] as const) {
    const [a, b, n] = { x: [1, 2, 0], y: [2, 0, 1], z: [0, 1, 2] }[axis] as [number, number, number], X = [0, 0, 0], Y = [0, 0, 0], Z = [0, 0, 0], dir = (i: number) => [X[i]!, Y[i]!, Z[i]!];
    Z[a] = c; Z[b] = s; Y[a] = -s; Y[b] = c; X[n] = -1;
    const bar = await run(model(3, [...sketch(A, B), { id: 'st', type: 'extrude', settings: { axis, layers: [{ id: 'l', thickness: um(0.2), sketch: ['q'], nz: 1 }] } }], crystal, 'dom:q', [...bcs('.l'), ...(axis === 'z' ? [{ id: 'ends', type: 'periodic', select: ['bnd:st.bottom', 'bnd:st.top'] }] : [])], 0.2, [{ material: 'M', x: dir(0), z: dir(2) }], [{ select: on('metal', '.l'), h: um(0.05) }]));
    for (const [i, k] of [[0, a], [1, b]] as const) near(force(bar, 'f', k), ref[i]! * 0.2e-6, 0.02, `bar along ${axis}, component ${i}`);
    // free ends cut the bar, so nothing is given along it; repeating ends do not
    if (axis === 'z') assert.ok(Math.abs(force(bar, 'f', n)) < 1e-3 * Math.abs(ref[0]! * 0.2e-6)); else assert.ok(!(`F_f_${axis}_top` in bar.sol.scalars));
  }
});

/** Dielectric bars that repeat every 3 um above strips at 1 V and 0 V; `mirror`: a strip and its bar centred, so that the sides may be mirror planes too. */
const bars = (from: number, periods: number, mirror: boolean, sides: 'periodic' | 'charge-free' = 'periodic'): { spec: Record<string, unknown>; pieces: string[][] } => {
  const L = 3 * periods, cut = (x0: number, w: number) => Array.from({ length: periods + 2 }, (_, i) => x0 + 3 * (i - 1)).map((a, i) => ({ i, a: Math.max(a, from), b: Math.min(a + w, from + L) })).filter(({ a, b }) => b - a > 1e-9);
  const line = (id: string, l: ReturnType<typeof cut>, y: number) => l.map(({ a, b }, i) => ({ id: `${id}${i}`, type: 'polyline', settings: { points: [[um(a), um(y)], [um(b), um(y)]] } }));
  const bar = cut(0, 1), hot = line('hot', cut(mirror ? 0.1 : 0.5, 0.8), 0.6), cold = line('cold', cut(mirror ? 1.7 : 1.9, 0.6), 0);
  const features = [{ id: 'box', type: 'rect', settings: { size: [um(L), um(4)], center: [um(from + L / 2), um(0)] } }, ...hot, ...cold,
    ...bar.map(({ a, b }, i) => ({ id: `bar${i}`, type: 'rect', settings: { size: [um(b - a), um(0.4)], center: [um((a + b) / 2), um(0.1)] } })), { id: 'air', type: 'difference', settings: { base: 'box', tools: bar.map((_, i) => `bar${i}`), keepTools: true } }];
  const all = ['dom:air', ...bar.map((_, i) => `dom:bar${i}`)], own = [...new Set(bar.map((q) => (((q.i - 1) % periods) + periods) % periods))].map((k) => bar.flatMap((q, i) => ((((q.i - 1) % periods) + periods) % periods === k ? [`dom:bar${i}`] : [])));
  const at = (x: number, y: number): boolean => Math.abs(x - y) < 1e-9, sel = [...['left', 'right'].map((e) => `bnd:box.${e}`), ...bar.flatMap(({ a, b }, i) => [...(at(a, from) ? [`bnd:bar${i}.left`] : []), ...(at(b, from + L) ? [`bnd:bar${i}.right`] : [])])];
  const spec = model(2, features, { eps_r: 1 }, 'dom:air', [
    { id: 'top', type: 'terminal', select: hot.map((f) => `bnd:${f.id}.e0`) }, { id: 'g', type: 'ground', select: cold.map((f) => `bnd:${f.id}.e0`) },
    ...own.map((select, i) => ({ id: `f${i}`, type: 'force-calculation', select })), ...(sides === 'periodic' ? [{ id: 'p', type: 'periodic', select: sel }] : []),
  ], 0.15, undefined, [{ select: [...hot, ...cold].map((f) => `bnd:${f.id}.e0`), h: um(0.03) }, { select: own.flat(), h: um(0.05) }]) as any;
  spec.materials.push({ id: 'Bar', override: { eps_r: 8 }, select: own.flat() }); spec.physics[0].select = all;
  return { pieces: own, spec };
};

test('force on bars that repeat: a bar that crosses the side of the cell has the force of a whole one', async () => {
  const inside = await run(bars(-0.9, 1, false).spec), F = [0, 1].map((k) => force(inside, 'f0', k));
  assert.ok(Math.abs(F[0]!) > 0.05 * Math.abs(F[1]!) && Math.abs(F[1]!) > 0.05 * Math.abs(F[0]!), `both components count: ${F}`);
  const cut = bars(0.3, 1, false); assert.equal(cut.pieces[0]!.length, 2, 'the side cuts the bar in two');
  const crossing = await run(cut.spec), two = bars(0.3, 2, false), pair = await run(two.spec);
  assert.equal(two.pieces.length, 2);
  for (const k of [0, 1]) {
    near(force(crossing, 'f0', k), F[k]!, 0.01, `bar across the side, component ${k}`);
    for (const id of ['f0', 'f1']) near(force(pair, id, k), F[k]!, 0.01, `two periods, bar ${id}, component ${k}`);
  }
  // even cell: mirror planes through the middle of the bar and between the bars do the same without the condition
  const open = await run(bars(0.5, 1, true).spec), shut = await run(bars(0.5, 2, true, 'charge-free').spec), whole = shut.sol.scalars.F_f1_y_top ? force(shut, 'f1', 1) : NaN;
  near(force(open, 'f0', 1), whole, 0.01, 'whole bar of two periods without the condition');
  assert.ok(Math.abs(force(open, 'f0', 0)) < 0.01 * Math.abs(whole), 'no force across in an even cell');
});

test('what does not fit is refused in plain words', async () => {
  const no = (spec: Record<string, unknown>, re: RegExp) => assert.rejects(async () => run(spec), re), S = (f: (x: any) => void) => { const s = structuredClone(slab(35, 25, true)) as any; f(s); return s as Record<string, unknown>; };
  await no(S((s) => { delete s.physics[0].settings; }), /two permittivities .* but no orientation/);
  await no(S((s) => { s.physics[0].settings.crystals[0].material = 'N'; }), /names the material 'N', which the model does not have/);
  await no(S((s) => { s.physics[0].bcs.push({ id: 'a', type: 'potential', select: ['bnd:b.left'], settings: { V: '0.2 V' } }, { id: 'c', type: 'potential', select: ['bnd:b.right'], settings: { V: '0.3 V' } }); s.physics[0].bcs = s.physics[0].bcs.filter((b: { id: string }) => b.id !== 'py'); }), /the potential cannot repeat/);
  await no(S((s) => { s.physics[0].bcs[2].select = ['bnd:b.left']; }), /one plane|opposite/);
  await no({ ...model(2, [{ id: 'q', type: 'rect', settings: { size: [um(1), um(1)], center: [um(1), um(0)] } }], crystal, 'dom:q', [{ id: 'top', type: 'terminal', select: ['bnd:q.top'] }, { id: 'g', type: 'ground', select: ['bnd:q.bottom'] }], 0.3, [{ material: 'M', x: [1, 0, 0], z: [0, 0, 1] }]) }, /a 2D section takes cut/);
  const round = model(2, [{ id: 'q', type: 'rect', settings: { size: [um(1), um(1)], center: [um(1), um(0)] } }], crystal, 'dom:q', [{ id: 'top', type: 'terminal', select: ['bnd:q.top'] }, { id: 'g', type: 'ground', select: ['bnd:q.bottom'] }], 0.3, [{ material: 'M', cut: 'x', propagation: 'y' }]);
  (round.geometry as { axisym?: boolean }).axisym = true;
  await no(round, /not in axisymmetric models/);
});
