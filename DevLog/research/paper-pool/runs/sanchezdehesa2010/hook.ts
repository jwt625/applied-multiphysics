// SPDX-License-Identifier: GPL-3.0-or-later
// Reflected and transmitted power of the cylinder barrier, as the experiment read them, against frequency and as band means.

import type { Mesh, Solution } from '@amp/spec/types';
import { abs, bandMean, bessel, div, lineSource, mul, pressures, range, reflected, value, type Cx, type Json } from '../shared-sound/scan.ts';

let model: Json, seen: Promise<Spectrum> | null = null;
interface Spectrum { f: number[]; R: number[]; T: number[] }
const LINE = 'line source at 4 m';
export function edit(m: Json, c: { change: string | null }): void {
  model = m; seen = null;
  if (c.change !== LINE) return;
  // a small vibrating circle 4 m before the axes of the first row, instead of the plane wave
  m.params.xs = { value: '-a - 4[m]', description: 'source' };
  m.params.r0 = { value: 5, unit: 'mm', description: 'source radius' };
  const f = (id: string): Json => m.geometry.features.find((x: Json) => x.id === id);
  for (const [id, e] of [['outer', 't_pml'], ['inner', '0[m]'], ['inner2', '0[m]']] as const) f(id).settings = { center: ['(Lx + xs - margin)/2', '0 m'], size: [`Lx - xs + margin + 2*${e}`, `2*(Ly + ${e})`] };
  m.geometry.features.splice(m.geometry.features.findIndex((x: Json) => x.id === 'pml'), 0, { id: 'src', type: 'circle', settings: { center: ['xs', '0 m'], radius: 'r0' } });
  f('air').settings.tools.push('src');
  const b = m.physics[0].bcs;
  b.splice(b.findIndex((x: Json) => x.id === 'inc'), 1, { id: 'drive', type: 'normal-velocity', select: ['bnd:src.edge'], settings: { v: { value: 1, unit: 'm/s' } } });
  m.params.h0 = { ...m.params.h0, value: 20 };   // five metres of air: a coarser mesh in the open part
  m.mesh.refine.push({ select: ['bnd:src.edge'], h: { value: 2, unit: 'mm' } });
}

const v = (e: string): number => value(model, e);
async function read(mesh: Mesh, f: number[]): Promise<Spectrum> {
  const xs = ['x_far', 'x_near', 'x_rear'].map(v), c = v('c0');
  const p = await pressures(model, mesh, f, xs.map((x) => [x, 0]));
  const free = (k: number): number => (model.params.xs ? abs(lineSource(k, v('r0'), xs[2]! - v('xs'), v('rho0'), c)) : 1);
  return { f, R: p.map((q, i) => reflected(q[0]!, q[1]!, (2 * Math.PI * f[i]!) / c, xs[1]! - xs[0]!)), T: p.map((q, i) => (abs(q[2]!) / free((2 * Math.PI * f[i]!) / c)) ** 2) };
}
/** Mean of 1 - R - T over the band around the largest R in which R is above half of it. */
function lost(s: Spectrum): { value: number; lo: number; hi: number; peak: number } {
  const m = s.R.indexOf(Math.max(...s.R)), h = s.R[m]! / 2;
  const edge = (d: 1 | -1): number => { let i = m; while (s.R[i + d] !== undefined && s.R[i + d]! > h) i += d; const j = i + d; return s.R[j] === undefined ? s.f[i]! : s.f[i]! + ((s.f[j]! - s.f[i]!) * (s.R[i]! - h)) / (s.R[i]! - s.R[j]!); };
  const lo = edge(-1), hi = edge(1);
  return { value: bandMean(s.f, s.R.map((r, i) => 1 - r - s.T[i]!), lo, hi), lo, hi, peak: s.f[m]! };
}
export async function extract(sol: Solution, c: { id: string; change: string | null; mesh: Mesh }): Promise<number> {
  const at = /at (\d+) Hz/.exec(c.id);
  if (at) {
    const f = [Number(at[1])];
    if (c.id.startsWith('line source')) { const [p] = await pressures(model, c.mesh, f, [[v('x_rear'), 0]]); return abs(p![0]!); }
    if (c.id.startsWith('hard wall')) { const [p] = await pressures(model, c.mesh, f, [[v('x_far'), 0], [v('x_near'), 0]]); return reflected(p![0]!, p![1]!, (2 * Math.PI * f[0]!) / v('c0'), v('x_near') - v('x_far')); }
    const s = await read(c.mesh, f);
    return c.id.includes('reflected') ? s.R[0]! : s.T[0]!;
  }
  seen ??= read(c.mesh, range(300, 2500, c.change === 'frequency step 12.5 Hz' ? 12.5 : 25));
  const s = await seen, [lo, hi] = c.id.includes('upper') ? [1250, 1850] : [300, 1000];
  const notes = ((sol as Json).notes ??= []) as string[], l = lost(s), note = `D = ${(v('D') * 100).toFixed(1)} cm, frequency (Hz) reflected transmitted: ${s.f.map((x, i) => `${x} ${s.R[i]!.toFixed(4)} ${s.T[i]!.toFixed(4)}`).join('; ')}; reflected power above half of its largest value from ${l.lo.toFixed(0)} to ${l.hi.toFixed(0)} Hz, largest at ${l.peak} Hz`;
  if (!notes.includes(note)) notes.push(note);
  return c.id.startsWith('A') ? l.value : bandMean(s.f, c.id.startsWith('R') ? s.R : s.T, lo, hi);
}

// Simple estimate: endless rows. Each cylinder sends out only its even (n = 0) and forward-backward (n = 1) wave, damped by the
// two plane waves the row can send out; three rows are then added with all echoes between them.
function rows(k: number, a: number, R: number): { r: number; t: number } {
  const g = 2 / (k * a), J1 = bessel(1, k * R), J0 = bessel(0, k * R), kR = k * R;
  const d0: Cx = [-J1[0], -J1[1]], d1: Cx = [J0[0] - J1[0] / kR, J0[1] - J1[1] / kR];
  const even = div([d0[0] * g, 0], [d0[0] * g, -d0[1]]), odd = div([2 * d1[0] * g, 0], [2 * d1[0] * g, -d1[1]]);
  const r1: Cx = [odd[0] - even[0], odd[1] - even[1]], t1: Cx = [1 - even[0] - odd[0], -even[1] - odd[1]];
  const q: Cx = [Math.cos(k * a), -Math.sin(k * a)], q2 = mul(q, q);
  let r = r1, t = t1, rb = r1;   // rb: reflection of the stack seen from behind
  for (let n = 1; n < 3; n++) {
    const e = mul(q2, mul(rb, r1)), den: Cx = [1 - e[0], -e[1]];
    const tn = div(mul(mul(t, q), t1), den), rn = mul(mul(mul(t, t), q2), div(r1, den)), bn = mul(mul(mul(t1, t1), q2), div(rb, den));
    r = [r[0] + rn[0], r[1] + rn[1]]; rb = [r1[0] + bn[0], r1[1] + bn[1]]; t = tn;
  }
  return { r: abs(r) ** 2, t: abs(t) ** 2 };
}
export function simple(id: string, p: Record<string, number>): number | null {
  if (!/^[RTA]_/.test(id)) return null;
  if (id.startsWith('A')) return 0;
  const f = range(300, 2500, 25), y = f.map((x) => { const s = rows((2 * Math.PI * x) / p.c0!, p.a!, p.D! / 2); return id.startsWith('R') ? s.r : s.t; });
  return id.includes('upper') ? bandMean(f, y, 1250, 1850) : bandMean(f, y, 300, 1000);
}
export const estimate = rows;
