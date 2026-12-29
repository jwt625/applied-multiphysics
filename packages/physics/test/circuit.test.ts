// SPDX-License-Identifier: GPL-3.0-or-later
// Circuit physics: closed forms of two coupled resonators and of lines, a line against a ladder of small elements, power
// balance, signs of the sources, and refusals.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateSpec } from '@amp/spec';
import { lineVoltage, physicsRegistry, prepareRun, runStudy, solveCircuit, studyReadiness, type CircuitElement } from '../src/index.ts';

type Any = any; type Cx = readonly [number, number];
const mul = (a: Cx, b: Cx): Cx => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]], add = (...a: Cx[]): Cx => [a.reduce((s, x) => s + x[0], 0), a.reduce((s, x) => s + x[1], 0)];
const div = (a: Cx, b: Cx): Cx => { const m = b[0] ** 2 + b[1] ** 2; return mul(a, [b[0] / m, -b[1] / m]); };
const near = (what: string, a: Cx, b: Cx, tol: number): void => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.hypot(...b); assert.ok(d <= tol, `${what}: ${a} against ${b}, relative ${d}`); };

test('two resonators joined by a capacitor: node voltages of the closed form, both resonances', () => {
  const Lm = 3e-6, Cm = 1.4e-15, Cc = 0.7e-15;
  const el: CircuitElement[] = [{ id: 'L1', between: ['1', 'gnd'], L: Lm }, { id: 'C1', between: ['1', 'gnd'], C: Cm }, { id: 'Cc', between: ['2', '1'], C: Cc }, { id: 'L2', between: ['2', 'gnd'], L: Lm }, { id: 'C2', between: ['2', 'gnd'], C: Cm }, { id: 'I1', between: ['2', 'gnd'], I: [1, 0] }];
  const even = 1 / (2 * Math.PI * Math.sqrt(Lm * Cm)), odd = 1 / (2 * Math.PI * Math.sqrt(Lm * (Cm + 2 * Cc)));
  for (const f of [1e3, 0.7 * odd, 0.999 * odd, 0.5 * (even + odd), 1.001 * even, 1.4 * even, 1e12]) {
    const w = 2 * Math.PI * f, a = w * (Cm + Cc) - 1 / (w * Lm), c = -w * Cc, det = a * a - c * c, s = solveCircuit(el, f);
    // i [[a, c], [c, a]] V = [0, 1]
    near(`V1 at ${f}`, s.V.get('1')!, [0, c / det], 1e-10); near(`V2 at ${f}`, s.V.get('2')!, [0, -a / det], 1e-10); assert.ok(s.residual < 1e-12);
  }
  // equal voltages at the even resonance, opposite ones at the odd one, and a sign change across each
  const v = (n: string, f: number): number => solveCircuit(el, f).V.get(n)![1];
  assert.ok(Math.abs(v('1', even * (1 + 1e-7)) / v('2', even * (1 + 1e-7)) - 1) < 1e-5); assert.ok(Math.abs(v('1', odd * (1 + 1e-7)) / v('2', odd * (1 + 1e-7)) + 1) < 1e-5);
  for (const f of [even, odd]) assert.ok(v('2', f * (1 - 1e-6)) > 0 && v('2', f * (1 + 1e-6)) < 0);
});

const chain = (f: number, l: { length: number; L: number; C: number }): { A: Cx; B: Cx; Cc: Cx } => { const k = 2 * Math.PI * f * Math.sqrt(l.L * l.C) * l.length, Z = Math.sqrt(l.L / l.C); return { A: [Math.cos(k), 0], B: [0, Z * Math.sin(k)], Cc: [0, Math.sin(k) / Z] }; };
const line = { length: 0.8, L: 2.5e-7, C: 1e-10 };   // 50 ohm, 2e8 m/s, half a wave long at 125 MHz

test('line between two capacitors with a resistor at the end: chain matrix, also where the line is half waves long', () => {
  const Ck = 0.2e-12, R = 50;
  const el: CircuitElement[] = [{ id: 'V1', between: ['in', 'gnd'], V: [1, 0] }, { id: 'Ca', between: ['a', 'in'], C: Ck }, { id: 'T', between: ['a', 'b'], line }, { id: 'Cb', between: ['b', 'out'], C: Ck }, { id: 'R', between: ['out', 'gnd'], R }];
  for (const f of [1e4, 1e6, 60e6, 124.4e6, 125e6, 250e6, 3.0123e9]) {
    const { A, B, Cc } = chain(f, line), zc: Cx = [0, -1 / (2 * Math.PI * f * Ck)], s = solveCircuit(el, f);
    // from the load back to the source: voltage and current at 1 A in the load
    const Vb = add([R, 0], zc), Va = add(mul(A, Vb), B), Ia = add(mul(Cc, Vb), A), Vin = add(Va, mul(zc, Ia));
    near(`load at ${f}`, s.V.get('out')!, div([R, 0], Vin), 1e-9); near(`first end at ${f}`, s.V.get('a')!, div(Va, Vin), 1e-9); near(`source current at ${f}`, s.I.get('V1')!, div([-Ia[0], -Ia[1]], Vin), 1e-9);
    near(`current into the second end at ${f}`, s.I2.get('T')!, div([-1, 0], Vin), 1e-9);
    const mid = chain(f, { ...line, length: line.length / 3 }); near(`voltage a third from the end at ${f}`, lineVoltage(s.waves.get('T')!, (2 / 3) * line.length), div(add(mul(mid.A, Vb), mid.B), Vin), 1e-9);
  }
});

test('line with losses: against a ladder of small elements, power balance, and a line so long that nothing arrives', () => {
  const l = { length: 1, L: 2.5e-7, C: 1e-10, R: 20, G: 4e-3 }, f = 40e6, src: CircuitElement[] = [{ id: 'V', between: ['0', 'gnd'], V: [1, 0] }], run = (n: number): Cx => {
    const el = [...src]; const d = 1 / n;
    for (let i = 0; i < n; i++) el.push({ id: `R${i}`, between: [`${i}`, `m${i}`], R: l.R * d }, { id: `L${i}`, between: [`m${i}`, `${i + 1}`], L: l.L * d }, ...[i, i + 1].flatMap((k): CircuitElement[] => [{ id: `C${i}_${k}`, between: [`${k}`, 'gnd'], C: (l.C * d) / 2 }, { id: `G${i}_${k}`, between: [`${k}`, 'gnd'], R: 2 / (l.G * d) }]));
    el.push({ id: 'Rl', between: [`${n}`, 'gnd'], R: 80 }); return solveCircuit(el, f).V.get(`${n}`)!;
  };
  const el: CircuitElement[] = [...src, { id: 'T', between: ['0', '1'], line: l }, { id: 'Rl', between: ['1', 'gnd'], R: 80 }], s = solveCircuit(el, f), exact = s.V.get('1')!;
  const err = [10, 20].map((n) => { const v = run(n); return Math.hypot(v[0] - exact[0], v[1] - exact[1]) / Math.hypot(...exact); });
  assert.ok(err[1]! < 1e-3 && Math.abs(err[0]! / err[1]! - 4) < 0.1, `ladder errors ${err}`);
  const P = [...s.P.values()].reduce((a, b) => a + b, 0); assert.ok(Math.abs(P) < 1e-14 * 1 && s.P.get('T')! > 0 && s.P.get('Rl')! > 0 && s.P.get('V')! < 0);
  // 9000 nepers: input is the wave impedance alone
  const far = solveCircuit([...src, { id: 'T', between: ['0', '1'], line: { ...l, length: 3e4 } }, { id: 'Rl', between: ['1', 'gnd'], R: 80 }], f), w = 2 * Math.PI * f, Y: Cx = far.I.get('T')!;
  near('Y0 squared', mul(Y, Y), div([l.G, w * l.C], [l.R, w * l.L]), 1e-12); assert.ok(Math.hypot(...far.V.get('1')!) < 1e-300);
});

test('signs: current of a source enters at its first node, voltage is first against second, elements take current from first to second', () => {
  const s = solveCircuit([{ id: 'I', between: ['a', 'gnd'], I: [2, 0] }, { id: 'R', between: ['a', 'gnd'], R: 5 }, { id: 'V', between: ['gnd', 'b'], V: [3, 0] }, { id: 'S', between: ['a', 'b'], R: 1e30 }], 1);
  near('a', s.V.get('a')!, [10, 0], 1e-12); near('b', s.V.get('b')!, [-3, 0], 1e-12); near('current in R', s.I.get('R')!, [2, 0], 1e-12); assert.ok(Math.abs(s.P.get('I')! + 10) < 1e-12 && Math.abs(s.P.get('R')! - 10) < 1e-12);
  const two = solveCircuit([{ id: 'I', between: ['a', 'b'], I: [2, 0] }, { id: 'Ra', between: ['a', 'gnd'], R: 5 }, { id: 'Rb', between: ['b', 'gnd'], R: 7 }], 1); near('source between two nodes, first', two.V.get('a')!, [10, 0], 1e-12); near('second', two.V.get('b')!, [-14, 0], 1e-12);
  const w = 2 * Math.PI * 50, t = solveCircuit([{ id: 'V', between: ['a', 'gnd'], V: [1, 0] }, { id: 'R', between: ['a', 'b'], R: 3 }, { id: 'L', between: ['b', 'gnd'], L: 4 / w }], 50);
  near('R and L in a row', t.I.get('L')!, [3 / 25, -4 / 25], 1e-12);
});

const model = (o: Any = {}): Any => ({ schema: 'amp-spec/0', id: 'c', title: 'c', geometry: { dim: 2, features: [
    { id: 'a', type: 'rect', settings: { size: ['1 mm', '1 mm'], center: ['-3 mm', '0 mm'] } }, { id: 't', type: 'rect', settings: { size: ['4 mm', '0.5 mm'], center: ['0 mm', '0 mm'] } }] },
  mesh: { size: { hmax: '0.3 mm' } },
  physics: [{ id: 'ckt', type: 'circuit', select: ['dom:a', 'dom:t'], settings: { elements: o.elements ?? [{ id: 'V', between: ['a', 'gnd'], V: '1 V' }, { id: 'C', between: ['a', 'b'], C: '1 pF' }, { id: 'T', between: ['b', 'c'], line: { length: '0.8 m', L: '250 nH/m', C: '100 pF/m' } }, { id: 'R', between: ['c', 'gnd'], R: '50 ohm' }] },
    bcs: o.bcs ?? [{ id: 'na', type: 'circuit-node', select: ['dom:a'], settings: { node: 'a' } }, { id: 'nt', type: 'circuit-line', select: ['dom:t'], settings: { line: 'T', along: '-x' } }] }],
  studies: [{ id: 's', type: 'frequency', physics: ['ckt'], settings: o.study ?? { values: ['40 MHz', '60 MHz'] } }] });

test('model file: the drawing shows the voltages, scalars per frequency, repeat runs agree', async () => {
  const spec = model(); assert.deepEqual(validateSpec(spec, physicsRegistry()).issues.filter((i: Any) => i.severity !== 'warning'), []);
  const prep: Any = await prepareRun({ spec } as Any), sol: Any = await runStudy(prep), m = prep.mesh, V = sol.fields.filter((f: Any) => f.name === 'V_abs');
  assert.equal(V.length, 2); assert.equal(sol.steps.values[1], 60e6);
  const S = (n: string): number => sol.scalars[n].value; assert.ok(Math.abs(S('P_in_1') / S('P_loss_1') - 1) < 1e-12 && Math.abs(S('P_R_1') / ((S('V_c_abs_1') ** 2) / 100) - 1) < 1e-12);
  let seen = 0; for (let v = 0; v < m.nodes.length / 2; v++) { const x = m.nodes[2 * v]!, got = V[1].data[v]; if (x < -2.4e-3) assert.ok(Math.abs(got - 1) < 1e-12); else { if (Math.abs(x - 2e-3) < 1e-9) { seen++; assert.ok(Math.abs(got - S('V_b_abs_1')) < 1e-9); } if (Math.abs(x + 2e-3) < 1e-9) { seen++; assert.ok(Math.abs(got - S('V_c_abs_1')) < 1e-9); } } }
  assert.ok(seen >= 4); assert.equal(((await runStudy(await prepareRun({ spec } as Any))) as Any).scalars.V_c_re_0.value, S('V_c_re_0'));
});

test('refusals are sentences', async () => {
  const say = (o: Any): string => studyReadiness(model(o), 's').reasons.join(' | '), el = model().physics[0].settings.elements, bcs = model().physics[0].bcs;
  assert.match(say({ elements: [...el, { id: 'X', between: ['p', 'q'], C: '1 pF' }] }), /no path to ground from nodes 'p', 'q'/);
  assert.match(say({ elements: [...el, { id: 'X', between: ['p', 'gnd'], I: '1 A' }] }), /no path to ground from node 'p' \(a current source is no path\)/);
  assert.match(say({ elements: [...el, { id: 'X', between: ['gnd', 'a'], V: '2 V' }] }), /'X' closes a ring of voltage sources/);
  assert.match(say({ elements: el.slice(1) }), /no source/); assert.match(say({ elements: [...el, el[1]] }), /two elements are called 'C'/);
  assert.match(say({ bcs: [{ ...bcs[0], settings: { node: 'zz' } }, bcs[1]] }), /shows node 'zz', which no element/); assert.match(say({ bcs: [bcs[0], { ...bcs[1], settings: { line: 'C' } }] }), /'C', which is not a line of the circuit \(lines: T\)/);
  assert.match(say({ study: { wavelengths: ['1 m'] } }), /give values in Hz/);
  const two = validateSpec(model({ elements: [{ id: 'X', between: ['a', 'gnd'], R: '1 ohm', C: '1 pF' }] }), physicsRegistry()).issues.map((i: Any) => i.message).join(' | '); assert.match(two, /exactly one of R, L, C, V, I, line \(given: R, C\)/);
  await assert.rejects(async () => runStudy(await prepareRun({ spec: model({ bcs: [bcs[0]] }) } as Any)), /dom:t shows no voltage/);
  const touch = model(); touch.geometry.features[0].settings.center[0] = '-2.5 mm'; await assert.rejects(async () => runStudy(await prepareRun({ spec: touch } as Any)), /touches another part with a different voltage/);
  // inductor and capacitor side by side, exactly at their resonance
  const f = 1 / (2 * Math.PI), ring: CircuitElement[] = [{ id: 'I', between: ['a', 'gnd'], I: [1, 0] }, { id: 'L', between: ['a', 'gnd'], L: 1 }, { id: 'C', between: ['a', 'gnd'], C: 1 }];
  assert.throws(() => solveCircuit(ring, f), /no finite answer at 0\.159\d* Hz\. The circuit rings there without loss/); assert.doesNotThrow(() => solveCircuit(ring, 1.0001 * f));
});
