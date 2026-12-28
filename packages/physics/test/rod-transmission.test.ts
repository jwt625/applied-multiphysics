// SPDX-License-Identifier: GPL-3.0-or-later
// Waves along thin rods with absorbing ends, against rod and beam theory (DevLog/lanes/2026-12-28-solids-b.md): the power
// that a force sends along a uniform rod, the share that passes a step of the cross-section, and the share of a bending wave
// that passes a rigid weight. A bending wave is much slower than the longitudinal one that R0 of the layer refers to: with
// wave numbers k and kL it comes back with R0^(k / kL), so R0 is taken near 1 here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareRun, runStudy } from '../src/index.ts';
import type { Spec } from '@amp/spec/types';

type C = [number, number];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const div = (a: C, b: C): C => { const d = b[0] ** 2 + b[1] ** 2; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
function solve(A: C[][], b: C[]): C[] {
  const n = b.length, M = A.map((r, i) => [...r, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let i = c + 1; i < n; i++) if (Math.hypot(...M[i]![c]!) > Math.hypot(...M[p]![c]!)) p = i;
    [M[c], M[p]] = [M[p]!, M[c]!];
    for (let i = 0; i < n; i++) if (i !== c) { const f = div(M[i]![c]!, M[c]![c]!); for (let j = c; j <= n; j++) M[i]![j] = sub(M[i]![j]!, mul(f, M[c]![j]!)); }
  }
  return M.map((r, i) => div(r[n]!, r[i]!));
}

const E = 73e9, rho = 2200, MM = (v: number) => ({ value: v, unit: 'mm' });
interface Layer { id: string; L: number; sketch: string; nz: number }
/** Rod along z (mm): a force of 1 N spread over the lower face of `push`; the first and the last layer absorb. */
async function rod(o: { sketches: object[]; layers: Layer[]; push: string; area: number; dir: number; nu: number; R0: number; freqs: number[]; h: number; heavy?: { sel: string[]; E: number; rho: number } }) {
  const ends = [o.layers[0]!, o.layers.at(-1)!], all = o.layers.map((l) => `dom:s.${l.id}`), heavy = o.heavy?.sel ?? [], light = all.filter((d) => !heavy.includes(d));
  const mat = (id: string, select: string[], e: number, r: number) => ({ id, select, override: { E: { value: e, unit: 'Pa' }, nu: { value: o.nu, unit: '1' }, rho: { value: r, unit: 'kg/m^3' } } });
  const spec = {
    schema: 'amp-spec/0', id: 'rod', title: 'rod',
    geometry: { dim: 3, features: [...o.sketches, { id: 's', type: 'extrude', settings: { layers: o.layers.map((l) => ({ id: l.id, thickness: MM(l.L), sketch: [l.sketch], nz: l.nz })) } }] },
    materials: [mat('glass', light, E, rho), ...(o.heavy ? [mat('weight', heavy, o.heavy.E, o.heavy.rho)] : [])],
    physics: [{ id: 'solid', type: 'elastic', select: all, settings: { model: '3d' }, bcs: [
      ...ends.map((l, i) => ({ id: i ? 'far' : 'near', type: 'pml', select: [`dom:s.${l.id}`], settings: { R0: o.R0 } })),
      { id: 'force', type: 'boundary-load', select: [`bnd:${o.layers.find((l) => l.id === o.push)!.sketch}.${o.push}.bottom`], settings: { traction: { value: [0, 1, 2].map((d) => (d === o.dir ? 1 / o.area : 0)), unit: 'Pa' } } }] }],
    mesh: { size: { hmax: MM(o.h) } },
    studies: [{ id: 'st', type: 'frequency', physics: ['solid'], settings: { values: o.freqs.map((f) => ({ value: f, unit: 'Hz' })) } }],
  } as unknown as Spec;
  const s = await runStudy(await prepareRun({ spec, studyId: 'st' })), v = (n: string, i: number) => s.scalars[o.freqs.length > 1 ? `${n}_${i}` : n]!.value as number;
  return { s, notes: (s.notes ?? []).filter((x) => /absorb|singular/.test(x)), far: o.freqs.map((_, i) => v('P_far', i)), near: o.freqs.map((_, i) => v('P_near', i)), in: o.freqs.map((_, i) => v('P_in', i)) };
}
const square = (id: string, b: number) => ({ id, type: 'rect', settings: { size: [MM(b), MM(b)], center: [MM(0), MM(0)] } });
/** Twelve-sided rod with the area of the round one: the same in all directions, moment of inertia 4e-4 larger. */
const round = (id: string, r: number) => { const R = r * Math.sqrt(Math.PI / 3); return { id, type: 'polygon', settings: { points: Array.from({ length: 12 }, (_, i) => { const a = (Math.PI * (i + 0.5)) / 6; return [MM(R * Math.cos(a)), MM(R * Math.sin(a))]; }) } }; };
const near = (got: number, want: number, tol: number, what: string) => assert.ok(Math.abs(got / want - 1) < tol, `${what}: ${got} against ${want} (${(got / want - 1).toExponential(2)})`);

test('rod: a force along it sends F^2 / (8 Z) to each side; a step of the section passes 4 Z1 Z2 / (Z1 + Z2)^2', async () => {
  // nu = 0: the longitudinal wave of a uniform rod is plane and has no dispersion
  const f = 100e3, layers = (b: string): Layer[] => [{ id: 'a0', L: 30, sketch: 'thin', nz: 15 }, { id: 'a', L: 20, sketch: 'thin', nz: 10 }, { id: 'b', L: 20, sketch: b, nz: 10 }, { id: 'b0', L: 30, sketch: b, nz: 15 }];
  const Z = 1e-6 * Math.sqrt(E * rho), o = { push: 'a', area: 1e-6, dir: 2, nu: 0, R0: 1e-5, freqs: [f], h: 1 };
  const one = await rod({ ...o, sketches: [square('thin', 1)], layers: layers('thin') });
  near(one.far[0]!, 1 / (8 * Z), 1e-4, 'uniform rod, far'); near(one.near[0]!, 1 / (8 * Z), 1e-4, 'uniform rod, near');
  assert.deepEqual(one.notes, []);
  // area 1 to 2.25
  const two = await rod({ ...o, sketches: [square('thin', 1), square('thick', 1.5)], layers: layers('thick') }), q = 2.25;
  near(two.far[0]! / one.far[0]!, (4 * q) / (1 + q) ** 2, 1e-4, 'step');
});

test('round fibre: the bending wave of a force across it, the same in both directions', async () => {
  const r = 0.5e-3, A = Math.PI * r * r, I = 1.00043 * (Math.PI * r ** 4) / 4, freqs = [1000, 4000];
  for (const dir of [0, 1]) {
    const g = await rod({ sketches: [round('fib', 0.5)], layers: [{ id: 'a0', L: 40, sketch: 'fib', nz: 20 }, { id: 'a', L: 20, sketch: 'fib', nz: 10 }, { id: 'b', L: 20, sketch: 'fib', nz: 10 }, { id: 'b0', L: 40, sketch: 'fib', nz: 20 }], push: 'b', area: A, dir, nu: 0.16, R0: 0.7, freqs, h: 0.5 });
    freqs.forEach((f, i) => { const w = 2 * Math.PI * f, k = ((rho * A * w * w) / (E * I)) ** 0.25; near(g.far[i]!, w / (16 * E * I * k ** 3), 2e-3, `bending ${f} Hz`); near(g.near[i]!, g.far[i]!, 1e-4, `both sides ${f} Hz`); });
    assert.deepEqual(g.notes, []);

  }
});

test('round fibre at 200 Hz: rounding leaves more than 1e-8 of the load, the displacement is right all the same and its error is told', async () => {
  const g = await rod({ sketches: [round('fib', 0.5)], layers: [{ id: 'a0', L: 80, sketch: 'fib', nz: 40 }, { id: 'a', L: 80, sketch: 'fib', nz: 40 }, { id: 'b', L: 80, sketch: 'fib', nz: 40 }, { id: 'b0', L: 80, sketch: 'fib', nz: 40 }], push: 'b', area: Math.PI * 0.25e-6, dir: 0, nu: 0.16, R0: 0.9, freqs: [200], h: 0.7 });
  const w = 400 * Math.PI, EI = (E * 1.00043 * Math.PI * 0.5e-3 ** 4) / 4, k = ((rho * Math.PI * 0.25e-6 * w * w) / EI) ** 0.25;
  near(g.far[0]!, w / (16 * EI * k ** 3), 5e-3, 'bending 200 Hz');
  assert.ok((g.s.notes ?? []).some((x) => /so soft that rounding/.test(x)));
});

/** Share of the power of a bending wave that passes a rigid body (mass m, moment of inertia J, half length a) in an endless beam; force at the distance d before it. */
function weightPasses(EI: number, k: number, w: number, m: number, J: number, a: number, d: number): number {
  // before: e^(-ik(x+d)) - i e^(-k(x+d)) + r e^(ikx) + n e^(kx), x from the near face; after: t e^(-iky) + s e^(-ky), y from the far face; body W + T z
  const e: C = [Math.cos(k * d), -Math.sin(k * d)], q: C = [0, -Math.exp(-k * d)], K: C[] = [[0, -k], [-k, 0], [0, k], [k, 0]];
  const p = (c: C, n: number): C => { let v: C = [1, 0]; for (let i = 0; i < n; i++) v = mul(v, c); return v; };
  const inc = (n: number): C => { const a1 = mul(e, p(K[0]!, n)), b1 = mul(q, p(K[1]!, n)); return [a1[0] + b1[0], a1[1] + b1[1]]; }, sc = (c: C, s: number): C => [c[0] * s, c[1] * s], neg = (c: C) => sc(c, -1), O: C = [0, 0];
  // unknowns r, n, t, s, W, T. shear EI w''' acts on the body as + EI w'''(near) - EI w'''(far); couple - EI w''(near) + EI w''(far)
  const [i3, e3, r3, n3] = K.map((c) => sc(p(c, 3), EI)) as [C, C, C, C], [i2, e2, r2, n2] = K.map((c) => sc(p(c, 2), EI)) as [C, C, C, C], add = (x: C, y: C): C => [x[0] + y[0], x[1] + y[1]];
  const A: C[][] = [
    [[1, 0], [1, 0], O, O, [-1, 0], [a, 0]], [K[2]!, K[3]!, O, O, O, [-1, 0]],
    [O, O, [1, 0], [1, 0], [-1, 0], [-a, 0]], [O, O, K[0]!, K[1]!, O, [-1, 0]],
    [r3, n3, neg(i3), neg(e3), [w * w * m, 0], O],
    [add(neg(r2), sc(r3, -a)), add(neg(n2), sc(n3, -a)), add(i2, sc(i3, -a)), add(e2, sc(e3, -a)), O, [w * w * J, 0]]];
  const I3 = sc(inc(3), EI), I2 = sc(inc(2), EI);
  const x = solve(A, [neg(inc(0)), neg(inc(1)), O, O, neg(I3), add(I2, sc(I3, a))]);
  return x[2]![0] ** 2 + x[2]![1] ** 2;
}

test('round fibre with a rigid weight: the share of the bending wave that passes, against beam theory', async () => {
  const r = 0.5e-3, A = Math.PI * r * r, I = 1.00043 * (Math.PI * r ** 4) / 4, freqs = [1000, 3000];
  assert.ok(Math.abs(weightPasses(E * I, 66, 6283, 0, 0, 1e-12, 0.04) - 1) < 1e-6, 'no weight: everything passes');
  const layers = (mid: string): Layer[] => [{ id: 'a0', L: 40, sketch: 'fib', nz: 20 }, { id: 'a', L: 20, sketch: 'fib', nz: 10 }, { id: 'b', L: 20, sketch: 'fib', nz: 10 }, { id: 'c', L: 4, sketch: mid, nz: 4 }, { id: 'd', L: 40, sketch: 'fib', nz: 20 }, { id: 'e', L: 40, sketch: 'fib', nz: 20 }];
  const o = { push: 'b', area: A, dir: 0, nu: 0.16, R0: 0.7, freqs, h: 0.7 };
  const bare = await rod({ ...o, sketches: [round('fib', 0.5)], layers: layers('fib') });
  const w = await rod({ ...o, sketches: [round('fib', 0.5), square('bob', 3)], layers: layers('bob'), heavy: { sel: ['dom:s.c'], E: 300 * E, rho } });
  const V = 9e-6 * 4e-3, m = rho * V, J = (m * (3e-3 ** 2 + 4e-3 ** 2)) / 12;
  freqs.forEach((f, i) => { const om = 2 * Math.PI * f, k = ((rho * A * om * om) / (E * I)) ** 0.25; near(w.far[i]! / bare.far[i]!, weightPasses(E * I, k, om, m, J, 2e-3, 0.02), 3e-3, `share that passes at ${f} Hz`); });
  assert.deepEqual([...w.notes, ...bare.notes], []);
});
