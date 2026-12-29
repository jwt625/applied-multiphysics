// SPDX-License-Identifier: GPL-3.0-or-later
// Linear circuit in frequency, time factor exp(+i omega t): nodes joined by resistors, inductors, capacitors, ideal
// sources of voltage and current, and uniform lines; one dense complex system per frequency (modified nodal analysis).
// Unknowns: the voltage of every node against ground, the current of every voltage source, and for every line the two
// waves a (from its first end) and b (from its second end), each as a voltage where it starts. With
//   g = sqrt((R + i w L)(G + i w C)),  Y0 = g / (R + i w L),  e = exp(-g l):
//   V1 = a + e b,  V2 = e a + b,  current into the line I1 = Y0 (a - e b),  I2 = Y0 (b - e a),  V(x) = a exp(-g x) + b exp(-g (l - x)).
// This is the exact two-port Y11 = Y22 = Y0 coth(g l), Y12 = -Y0 / sinh(g l), written so that it stays finite when the line
// is a whole number of half waves long (where sinh is 0) and when it is so lossy that cosh overflows.
// The return conductor of a line is ground.

import { FRESH } from '@amp/spec/fresh';
import { cadd, cmul, solveDense, type Cx } from '../coupled/terminals.ts';

export const GROUND = 'gnd';
export interface LineValues { length: number; L: number; C: number; R?: number; G?: number }
/** Exactly one of R, L, C, V, I, line. V: voltage of the first node against the second. I: current that enters the circuit at the first node and leaves it at the second. */
export interface CircuitElement { id: string; between: readonly [string, string]; R?: number; L?: number; C?: number; V?: Cx; I?: Cx; line?: LineValues }

export interface CircuitState {
  /** voltage of every node, ground included */
  V: Map<string, Cx>;
  /** current of every element, from its first node through the element to its second one; for a line the current into its first end. A source that feeds the circuit at its first node therefore has a current with the opposite sign. */
  I: Map<string, Cx>;
  /** current of a line into its second end */
  I2: Map<string, Cx>;
  /** time mean of the power that an element takes in (W); negative = it feeds the circuit */
  P: Map<string, number>;
  /** the two waves of a line and its propagation constant */
  waves: Map<string, { a: Cx; b: Cx; g: Cx; length: number }>;
  /** largest rest of an equation, relative to its largest term */
  residual: number;
}

const csqrt = (z: Cx): Cx => { const r = Math.hypot(z[0], z[1]), a = Math.sqrt((r + Math.abs(z[0])) / 2); if (a === 0) return [0, 0]; const b = z[1] / (2 * a); return z[0] >= 0 ? [a, b] : [Math.abs(b), z[1] >= 0 ? a : -a]; };
const cexp = (z: Cx): Cx => { const m = Math.exp(z[0]); return [m * Math.cos(z[1]), m * Math.sin(z[1])]; };
const inv = (z: Cx): Cx => { const m = z[0] ** 2 + z[1] ** 2; return [z[0] / m, -z[1] / m]; };
const neg = (z: Cx): Cx => [-z[0], -z[1]];
const mag = (z: Cx): number => Math.hypot(z[0], z[1]);

/** Voltage at distance x from the first end of a line. */
export const lineVoltage = (w: { a: Cx; b: Cx; g: Cx; length: number }, x: number): Cx =>
  cadd(cmul(w.a, cexp([-w.g[0] * x, -w.g[1] * x])), cmul(w.b, cexp([-w.g[0] * (w.length - x), -w.g[1] * (w.length - x)])));

const say = (e: CircuitElement): string => (e.V ? 'voltage source' : e.I ? 'current source' : e.line ? 'line' : e.R !== undefined ? 'resistor' : e.L !== undefined ? 'inductor' : 'capacitor');

/** Faults of the wiring that no frequency can cure, as sentences. */
export function wiringFaults(el: readonly CircuitElement[]): string[] {
  const out: string[] = [], up = new Map<string, string>();
  const root = (a: string): string => { let r = a; while ((up.get(r) ?? r) !== r) r = up.get(r)!; return r; };
  for (const e of el) {
    if (e.between[0] === e.between[1]) out.push(`${say(e)} '${e.id}' begins and ends at node '${e.between[0]}'`);
    for (const n of e.between) if (!up.has(n)) up.set(n, n);
  }
  if (!up.has(GROUND)) { out.push(`no element touches ground: name the node '${GROUND}' where voltages are counted from`); return out; }
  for (const e of el) { if (!e.I) up.set(root(e.between[0]), root(e.between[1])); if (e.line) up.set(root(e.between[0]), root(GROUND)); }
  const lost = [...up.keys()].filter((n) => root(n) !== root(GROUND));
  if (lost.length) out.push(`no path to ground from node${lost.length > 1 ? 's' : ''} ${lost.map((n) => `'${n}'`).join(', ')} (a current source is no path), so the voltage there is not fixed`);
  if (!el.some((e) => e.V || e.I)) out.push('the circuit has no source');
  // voltage sources in a ring: their voltages would have to add up to zero by chance
  const ring = new Map<string, string>(), top = (a: string): string => { let r = a; while ((ring.get(r) ?? r) !== r) r = ring.get(r)!; return r; };
  for (const e of el) if (e.V) { const a = top(e.between[0]), b = top(e.between[1]); if (a === b && e.between[0] !== e.between[1]) out.push(`voltage source '${e.id}' closes a ring of voltage sources; put a resistor in it`); else ring.set(a, b); }
  return out;
}

export function solveCircuit(el: readonly CircuitElement[], f: number): CircuitState {
  const w = 2 * Math.PI * f, nodes = [...new Set(el.flatMap((e) => e.between))].filter((n) => n !== GROUND);
  const at = new Map(nodes.map((n, i) => [n, i])), sources = el.filter((e) => e.V), lines = el.filter((e) => e.line), n0 = nodes.length;
  const n = n0 + sources.length + 2 * lines.length;
  const A: Cx[][] = Array.from({ length: n }, () => Array.from({ length: n }, (): Cx => [0, 0])), b: Cx[] = Array.from({ length: n }, (): Cx => [0, 0]);
  const add = (i: number | undefined, j: number | undefined, v: Cx): void => { if (i !== undefined && j !== undefined) A[i]![j] = cadd(A[i]![j]!, v); };
  const admittance = (e: CircuitElement): Cx => (e.R !== undefined ? [1 / e.R, 0] : e.L !== undefined ? [0, -1 / (w * e.L)] : [0, w * e.C!]);
  // row of a node: sum of the currents that leave it through the elements = current that sources push into it
  const waves = new Map<string, { a: Cx; b: Cx; g: Cx; length: number }>(), of = new Map<string, { Y0: Cx; e: Cx; g: Cx }>();
  for (const e of el) {
    const i = at.get(e.between[0]), j = at.get(e.between[1]);
    if (e.I) { if (i !== undefined) b[i] = cadd(b[i]!, e.I); if (j !== undefined) b[j] = cadd(b[j]!, neg(e.I)); continue; }
    if (e.V) { const k = n0 + sources.indexOf(e); add(i, k, [1, 0]); add(j, k, [-1, 0]); add(k, i, [1, 0]); add(k, j, [-1, 0]); b[k] = e.V; continue; }
    if (e.line) {
      const z: Cx = [e.line.R ?? 0, w * e.line.L], y: Cx = [e.line.G ?? 0, w * e.line.C], g = csqrt(cmul(z, y)), Y0 = cmul(g, inv(z)), x = cexp([-g[0] * e.line.length, -g[1] * e.line.length]);
      const p = n0 + sources.length + 2 * lines.indexOf(e), q = p + 1; of.set(e.id, { ...FRESH, Y0, e: x, g });
      add(i, p, Y0); add(i, q, neg(cmul(Y0, x))); add(j, q, Y0); add(j, p, neg(cmul(Y0, x)));
      add(p, i, [-1, 0]); add(p, p, [1, 0]); add(p, q, x); add(q, j, [-1, 0]); add(q, q, [1, 0]); add(q, p, x);
      continue;
    }
    const y = admittance(e); add(i, i, y); add(j, j, y); add(i, j, neg(y)); add(j, i, neg(y));
  }
  // volts, amperes and femtofarads in one system: scale every column, then solveDense scales the rows
  const col = Array.from({ length: n }, () => 1);
  for (let pass = 0; pass < 3; pass++) {
    const row = A.map((r) => Math.max(...r.map((v, j) => mag(v) * col[j]!)) || 1);
    for (let j = 0; j < n; j++) { let s = 0; for (let i = 0; i < n; i++) s = Math.max(s, (mag(A[i]![j]!) * col[j]!) / row[i]!); if (s > 0) col[j]! /= s; }
  }
  let x: Cx[];
  try { x = solveDense(A.map((r) => r.map((v, j): Cx => [v[0] * col[j]!, v[1] * col[j]!])), b).map((v, j): Cx => [v[0] * col[j]!, v[1] * col[j]!]); }
  catch { throw new Error(`circuit: no finite answer at ${f} Hz. The circuit rings there without loss, or a lossless path of inductors and capacitors shorts a voltage source. Add a resistor, or leave this frequency out`); }
  let residual = 0;
  A.forEach((r, i) => { let s: Cx = neg(b[i]!), big = mag(b[i]!); r.forEach((v, j) => { const t = cmul(v, x[j]!); s = cadd(s, t); big = Math.max(big, mag(t)); }); if (big > 0) residual = Math.max(residual, mag(s) / big); });

  const V = new Map<string, Cx>([[GROUND, [0, 0]], ...nodes.map((name, i): [string, Cx] => [name, x[i]!])]), I = new Map<string, Cx>(), I2 = new Map<string, Cx>(), P = new Map<string, number>();
  for (const e of el) {
    const v1 = V.get(e.between[0])!, v2 = V.get(e.between[1])!, d = cadd(v1, neg(v2)), mean = (u: Cx, c: Cx): number => (u[0] * c[0] + u[1] * c[1]) / 2;
    if (e.line) {
      const p = n0 + sources.length + 2 * lines.indexOf(e), a = x[p]!, c = x[p + 1]!, { Y0, e: s, g } = of.get(e.id)!;
      const i1 = cmul(Y0, cadd(a, neg(cmul(s, c)))), i2 = cmul(Y0, cadd(c, neg(cmul(s, a))));
      waves.set(e.id, { ...FRESH, a, b: c, g, length: e.line.length }); I.set(e.id, i1); I2.set(e.id, i2); P.set(e.id, mean(v1, i1) + mean(v2, i2)); continue;
    }
    const i = e.I ? neg(e.I) : e.V ? x[n0 + sources.indexOf(e)]! : cmul(admittance(e), d);
    I.set(e.id, i); P.set(e.id, e.L !== undefined || e.C !== undefined ? 0 : mean(d, i));
  }
  return { V, I, I2, P, waves, residual };
}
