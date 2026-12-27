// SPDX-License-Identifier: GPL-3.0-or-later
// Attenuation of the channel with and without the pocket against reduced frequency, the extra peaks of the pocket, the centres of
// the stop bands, and the pressure peaks along the straight channel. Reduced frequency = f a / 340 m/s, as the paper converts it.

import type { Mesh, Solution } from '@amp/spec/types';
import { abs, lineSource, pressures, range, value, type Json } from '../shared-sound/scan.ts';

const C_PAPER = 340, LO = 0.35, HI = 0.79, SPLIT = 0.57, WAVE = 'plane wave';
let model: Json, seen: Promise<Result> | null = null;
export function edit(m: Json, c: { change: string | null }): void {
  model = m; seen = null;
  if (c.change !== WAVE) return;
  const f = m.geometry.features as Json[], air = f.find((x) => x.id === 'air')!;
  air.settings.tools = air.settings.tools.filter((x: string) => x !== 'src');
  m.geometry.features = f.filter((x) => x.id !== 'src');
  m.mesh.refine = m.mesh.refine.filter((x: Json) => !x.select.includes('bnd:src.edge'));
  const b = m.physics[0].bcs as Json[];
  b[b.findIndex((x) => x.id === 'drive')] = { id: 'drive', type: 'plane-wave', select: ['dom:air', 'dom:plug', 'dom:pml'], settings: { direction: { value: 0, unit: 'deg' }, amplitude: { value: 1, unit: 'Pa' } } };
}
/** The same model with the disc of the pocket taken out of the air: seven cylinders in every row. */
export function straight(m: Json): Json {
  const s = structuredClone(m), no = (x: string): boolean => x !== 'dom:plug';
  s.materials[0].select = s.materials[0].select.filter(no); s.physics[0].select = s.physics[0].select.filter(no);
  for (const b of s.physics[0].bcs) { b.select = b.select.filter(no); if (b.id === 'walls') b.select.push('bnd:plug.edge'); }
  return s;
}

export interface Curve { nu: number[]; plain: number[]; pocket: number[] }
export interface Extra { nu: number; above: number; width: number; sharp: boolean }
const top = (x: number[], y: number[], i: number): number => {   // vertex of the parabola through three points
  if (i <= 0 || i >= x.length - 1) return x[i]!;
  const [a, b, c] = [x[i - 1]!, x[i]!, x[i + 1]!], [p, q, r] = [y[i - 1]!, y[i]!, y[i + 1]!];
  const d = (b - a) * (q - r) - (b - c) * (q - p);
  return d === 0 ? b : b - (0.5 * ((b - a) ** 2 * (q - r) - (b - c) ** 2 * (q - p))) / d;
};
/** Largest value of the straight channel in the lower and in the upper half of the range. */
export function bands(c: Curve): [number, number] {
  const best = (lo: number, hi: number): number => { let m = -1; c.nu.forEach((x, i) => { if (x >= lo - 1e-9 && x <= hi + 1e-9 && (m < 0 || c.plain[i]! > c.plain[m]!)) m = i; }); return m; };
  const place = (lo: number, hi: number): number => Math.min(hi, Math.max(lo, top(c.nu, c.plain, best(lo, hi))));
  return [place(LO, SPLIT), place(SPLIT, HI)];
}
/** Start of the upper stop band: going up from the lowest attenuation between the two bands, the first point above half (dB) of the largest value above 0.57. */
export function upperStart(c: Curve): number {
  const [b1, b2] = bands(c), at = (v: number): number => c.nu.reduce((m, x, i) => (Math.abs(x - v) < Math.abs(c.nu[m]! - v) ? i : m), 0);
  const i1 = at(b1), i2 = at(b2), half = c.plain[i2]! / 2;
  let i = i1;
  for (let k = i1; k <= i2; k++) if (c.plain[k]! < c.plain[i]!) i = k;
  while (i < i2 && c.plain[i]! <= half) i++;
  return c.nu[i]!;
}
/** Local maxima of the attenuation with pocket, at least 2 dB above the straight channel; width of the excess at half of it. */
export function extras(c: Curve): Extra[] {
  const e = c.pocket.map((x, i) => x - c.plain[i]!), end = upperStart(c), out: Array<Extra & { l: number; r: number }> = [];
  for (let i = 1; i < e.length - 1 && c.nu[i]! < end; i++) {
    if (!(c.pocket[i]! >= c.pocket[i - 1]! && c.pocket[i]! > c.pocket[i + 1]! && e[i]! >= 2)) continue;
    const h = e[i]! / 2, side = (d: 1 | -1): number => { let j = i; while (e[j + d] !== undefined && e[j + d]! > h) j += d; const k = j + d; return e[k] === undefined ? d * Infinity : c.nu[j]! + ((c.nu[k]! - c.nu[j]!) * (e[j]! - h)) / (e[j]! - e[k]!); };
    const l = side(-1), r = side(1), x = { nu: top(c.nu, c.pocket, i), above: e[i]!, width: r - l, sharp: r - l <= 0.015, l, r }, prev = out.at(-1);
    // two maxima inside one half-width are one peak: the higher one counts
    if (prev && (prev.r > x.nu || x.l < prev.nu)) { if (x.above > prev.above) out[out.length - 1] = x; } else out.push(x);
  }
  return out.map(({ l: _l, r: _r, ...x }) => x);
}
/** Maxima of a line: place and height by a parabola. */
export function maxima(x: number[], y: number[]): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  for (let i = 1; i < x.length - 1; i++) if (y[i]! >= y[i - 1]! && y[i]! > y[i + 1]!) out.push({ x: top(x, y, i), y: y[i]! + ((y[i + 1]! - y[i - 1]!) ** 2) / (8 * (2 * y[i]! - y[i - 1]! - y[i + 1]!)) });
  return out;
}

interface Result { curves: Record<string, Curve>; line: Array<{ x: number; y: number }> }
const v = (e: string): number => value(model, e);
const PLACES = ['6.0', '6.5', '7.0'];
async function solveAll(mesh: Mesh, step: number): Promise<Result> {
  const a = v('a'), c = v('c0'), plain = straight(model), hz = (n: number): number => (n * C_PAPER) / a, pts = PLACES.map((p) => [Number(p) * a, 0]);
  const wave = !model.geometry.features.some((x: Json) => x.id === 'src');
  const db = new Map<number, { plain: number[]; pocket: number[] }>();
  const add = async (list: number[]): Promise<void> => {
    const n = [...new Set(list.map((x) => Math.round(x * 1e6) / 1e6))].filter((x) => x >= LO - 1e-9 && x <= HI + 1e-9 && !db.has(x)).sort((p, q) => p - q);
    if (!n.length) return;
    const [s, p] = [await pressures(plain, mesh, n.map(hz), pts), await pressures(model, mesh, n.map(hz), pts)];
    n.forEach((x, i) => {
      const k = (2 * Math.PI * hz(x)) / c, free = pts.map((q) => (wave ? 1 : abs(lineSource(k, v('r_src'), q[0]! - v('xs'), v('rho0'), c, v('v_src')))));
      db.set(x, { plain: free.map((f, j) => 20 * Math.log10(f / abs(s[i]![j]!))), pocket: free.map((f, j) => 20 * Math.log10(f / abs(p[i]![j]!))) });
    });
  };
  const curve = (j: number): Curve => { const nu = [...db.keys()].sort((p, q) => p - q); return { nu, plain: nu.map((x) => db.get(x)!.plain[j]!), pocket: nu.map((x) => db.get(x)!.pocket[j]!) }; };
  await add(range(LO, HI, step));
  // 0.0005 around every local maximum of the attenuation with pocket, or of its excess, that is at least 1 dB above the straight channel
  const c0 = curve(1), e = c0.pocket.map((x, i) => x - c0.plain[i]!), near: number[] = [];
  for (let i = 1; i < e.length - 1; i++) if (e[i]! >= 1 && [c0.pocket, e].some((y) => y[i]! >= y[i - 1]! && y[i]! >= y[i + 1]!)) near.push(...range(c0.nu[i]! - 0.004, c0.nu[i]! + 0.004, 0.0005));
  await add(near);
  const X = Array.from({ length: 701 }, (_, i) => i / 100), [q] = await pressures(plain, mesh, [hz(0.484)], X.map((x) => [x * a, 0]));
  return { curves: Object.fromEntries(PLACES.map((p, j) => [p, curve(j)])), line: maxima(X, q!.map(abs)) };
}

export async function extract(sol: Solution, c: { id: string; change: string | null; mesh: Mesh }): Promise<number> {
  const at = /at reduced frequency ([\d.]+)/.exec(c.id);
  if (at) { const [p] = await pressures(model, c.mesh, [(Number(at[1]) * v('c0')) / v('a')], [[v('x_end'), 0]]); return abs(p![0]!); }
  seen ??= solveAll(c.mesh, c.change === 'frequency step 0.001' ? 0.001 : 0.002);
  const r = await seen, notes = ((sol as Json).notes ??= []) as string[];
  if (!notes.some((n) => n.startsWith('read at'))) {
    for (const p of PLACES) {
      const k = r.curves[p]!, b = bands(k), x = extras(k), say = (y: Extra): string => `${y.nu.toFixed(4)} (${y.above.toFixed(1)} dB, width ${Number.isFinite(y.width) ? y.width.toFixed(4) : 'open'})`;
      notes.push(`read at ${p} a: stop bands ${b.map((y) => y.toFixed(4)).join(', ')}; upper band starts ${upperStart(k).toFixed(4)}; sharp extra peaks ${x.filter((y) => y.sharp).map(say).join(', ') || 'none'}; wider humps ${x.filter((y) => !y.sharp).map(say).join(', ') || 'none'}`);
    }
    notes.push(`pressure peaks along the straight channel at 0.484 (x/a, over peak 2): ${r.line.map((y) => `${y.x.toFixed(3)} ${(y.y / (r.line[1]?.y ?? NaN)).toFixed(4)}`).join(', ')}`);
    const k = r.curves['6.5']!;
    notes.push(`attenuation at 6.5 a in dB (reduced frequency, straight, with pocket): ${k.nu.map((x, i) => `${x} ${k.plain[i]!.toFixed(2)} ${k.pocket[i]!.toFixed(2)}`).join('; ')}`);
  }
  const n = Number(c.id.slice(1)), k = r.curves['6.5']!;
  // 0 stands for "no such peak"
  if (c.id.startsWith('X')) return extras(k).filter((x) => x.sharp)[n - 1]?.nu ?? 0;
  if (c.id.startsWith('B')) return bands(k)[n - 1]!;
  const p = r.line[n - 1];
  return !p || !r.line[1] ? 0 : c.id.startsWith('P') ? p.y / r.line[1].y : p.x;
}

// Simple estimates, written before the first solve of the array.
export function simple(id: string, p: Record<string, number>): number | null {
  const a = p.a!, r = p.rc!, K = (2 * Math.PI) / a;
  if (id.startsWith('X')) {
    // hard box: channel plus pocket, from the lower wall to the second upper row (2a + a - 2r) by the opening between two cylinders (2a - 2r)
    const A = 3 * a - 2 * r, B = 2 * a - 2 * r, f: number[] = [];
    for (let m = 0; m < 6; m++) for (let n = 0; n < 4; n++) if (m + n) f.push((a / 2) * Math.hypot(m / A, n / B));
    return f.filter((x) => x >= LO).sort((x, y) => x - y)[Number(id.slice(1)) - 1] ?? null;
  }
  const mean = a - (Math.PI * r * r) / (2 * a);   // mean half width of the channel
  if (id === 'B1') return 0.5;                    // half a wavelength per spacing
  if (id === 'B2') { const w = a / (2 * mean); return (1 + w * w) / 2; }   // the wave without a node is turned into the next even one: k + sqrt(k^2 - (pi/half width)^2) = 2 pi/a
  if (!id.startsWith('P')) return null;
  // decay per spacing from the first harmonic of the width (coupled waves), off the band centre
  let s = 0; const N = 2000; for (let i = 0; i < N; i++) { const x = -r + (2 * r * (i + 0.5)) / N; s += (Math.sqrt(r * r - x * x) * Math.cos(K * x) * 2 * r) / N; }
  const kappa = (((2 / a) * s) / mean) * (K / 4), off = (2 * Math.PI * (0.5 - 0.484)) / a;
  return Math.exp(-Math.sqrt(kappa * kappa - off * off) * a * (Number(id.slice(1)) - 2));
}
