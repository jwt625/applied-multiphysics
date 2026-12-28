// SPDX-License-Identifier: GPL-3.0-or-later
// Electrostatics with a permittivity that depends on the direction in 3D, and with sides on which the potential repeats.
//   tilted crystal between plates, all sides periodic: E = V / d everywhere, C = eps0 eps_zz A / d with
//     eps_zz = perp + (par - perp) cos^2(tilt); with charge-free sides the sideways D has nowhere to go and C is smaller
//   stretched axis: a crystal with its axis along z is an isotropic body of sqrt(perp par) and height h sqrt(perp / par);
//     the matrices of the two are the same, so C is, to rounding, for any electrodes
//   tensor against the 2D solver: a bar that is even along x, y or z has the potential of its section, sign included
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
