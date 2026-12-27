// SPDX-License-Identifier: GPL-3.0-or-later
// Light that a 2D grating sends into the half-space above it: power, far-field angle, and coupling to a fibre beam,
// against wavelength. Every wavelength is a new solve on the same mesh, with the indices of that wavelength.
// Gap: a study cannot search for a peak or a band edge, and overlap with a tilted beam is no built-in result.
//
// Above the grating (one medium, only outgoing waves) the field on a level line is E(x) = int A(q) exp(-j q x) dq, and
// the beam of the fibre has the spectrum G(q). Coupling = |int ky A G* dq|^2 / (int ky |G|^2 dq) / (launched power).

import { evaluateExpression, resolveParams } from '../../../../../packages/spec/src/index.ts';
import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import { sample } from '../../../../../packages/post/src/index.ts';

type Json = Record<string, any>;
const C0 = 299792458, MU0 = 1.25663706212e-6;
/** Names of the model parameters: height of the upper and lower line, their index, and the length. */
export interface Lines { up: string; nUp: string; down: string; nDown: string; margin: string; length: string }
export const LINES: Lines = { up: 'y_line', nUp: 'n_top', down: 'y_down', nDown: 'n_si', margin: 'xs0', length: 'X' };
export interface Spectrum { q: Float64Array; dq: number; ky: Float64Array; re: Float64Array; im: Float64Array; power: number; k: number }
export interface Point { lambda: number; up: number; down: number; R: number; T: number; neff: number; length: number; spectrum: Spectrum;
  /** net light into (left) and out of a closed box between the two lines, W/m, by the Poynting vector */ box: { left: number; right: number; up: number; down: number } }
export interface Beam { mfd: number; tilt: number }

/** Plane-wave content of a field on a level line from x0 to x1, waves that travel only. */
export function planeWaves(re: ArrayLike<number>, im: ArrayLike<number>, x0: number, x1: number, k: number, omega: number): Spectrum {
  const n = re.length, dx = (x1 - x0) / (n - 1), M = Math.ceil((8 * k * (x1 - x0)) / (2 * Math.PI)) | 1, dq = (2 * k) / M;
  const s: Spectrum = { q: new Float64Array(M), dq, ky: new Float64Array(M), re: new Float64Array(M), im: new Float64Array(M), power: 0, k };
  for (let m = 0; m < M; m++) {
    const q = -k + (m + 0.5) * dq;
    let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const p = q * (x0 + i * dx), c = Math.cos(p), d = Math.sin(p), w = i === 0 || i === n - 1 ? 0.5 : 1;
      a += w * (re[i]! * c - im[i]! * d); b += w * (re[i]! * d + im[i]! * c);
    }
    s.q[m] = q; s.ky[m] = Math.sqrt(k * k - q * q); s.re[m] = (a * dx) / (2 * Math.PI); s.im[m] = (b * dx) / (2 * Math.PI);
    s.power += s.ky[m]! * (s.re[m]! ** 2 + s.im[m]! ** 2);
  }
  s.power *= (2 * Math.PI * dq) / (2 * omega * MU0);
  return s;
}
/** Spectrum of a beam whose waist is centred on the line at x = 0, tilted by `tilt` toward +x. */
const beamAt = (b: Beam, q: number, ky: number): number => {
  const c = Math.cos(b.tilt), s = Math.sin(b.tilt);
  return Math.exp(-((((q * c - ky * s) * b.mfd) / 4) ** 2)) * (c + (q / ky) * s) * (q * s + ky * c > 0 ? 1 : 0);
};
/** Share of the launched power (1 W/m) coupled to the beam centred at `at`. */
export function coupling(s: Spectrum, b: Beam, at: number, lambda: number): number {
  let r = 0, i = 0, g = 0;
  for (let m = 0; m < s.q.length; m++) {
    const G = beamAt(b, s.q[m]!, s.ky[m]!), p = s.q[m]! * at, w = s.ky[m]! * G;
    // A * conj(G exp(+j q at))
    r += w * (s.re[m]! * Math.cos(p) + s.im[m]! * Math.sin(p)); i += w * (s.im[m]! * Math.cos(p) - s.re[m]! * Math.sin(p));
    g += w * G;
  }
  return (((r * r + i * i) / g) * 2 * Math.PI * s.dq) / (2 * ((2 * Math.PI * C0) / lambda) * MU0);
}
export function bestPlace(p: Point, b: Beam): { at: number; value: number } {
  const step = 2e-7, n = Math.floor(p.length / step), v: number[] = [];
  let m = 0;
  for (let i = 0; i <= n; i++) { v.push(coupling(p.spectrum, b, i * step, p.lambda)); if (v[i]! > v[m]!) m = i; }
  if (m === 0 || m === n) throw new Error('the best fibre position is at an end of the model');
  const at = (m + top(v[m - 1]!, v[m]!, v[m + 1]!)) * step;
  return { at, value: coupling(p.spectrum, b, at, p.lambda) };
}
/** Offset of the extremum of a parabola through three equally spaced values, in steps. */
export const top = (a: number, b: number, c: number): number => (a - 2 * b + c === 0 ? 0 : (0.5 * (a - c)) / (a - 2 * b + c));
/** Direction of most power per angle, in degrees from the normal, positive away from the waveguide. */
export function mainLobe(p: Point): number {
  const s = p.spectrum;
  let m = 1;
  const f = (i: number): number => s.ky[i]! ** 2 * (s.re[i]! ** 2 + s.im[i]! ** 2);
  for (let i = 1; i < s.q.length - 1; i++) if (f(i) > f(m)) m = i;
  const q = s.q[m]! + top(f(m - 1), f(m), f(m + 1)) * s.dq;
  return (Math.asin(q / s.k) * 180) / Math.PI;
}

export class Grating {
  model: Json; mesh: Mesh; lines: Lines; study: string;
  private seen = new Map<number, Promise<Point>>();
  constructor(model: Json, mesh: Mesh, study = 's', lines = LINES) { this.model = model; this.mesh = mesh; this.study = study; this.lines = lines; }
  /** lambda in nm */
  at(nm: number): Promise<Point> {
    const k = Math.round(nm * 1000) / 1000;
    if (!this.seen.has(k)) this.seen.set(k, this.solve(k * 1e-9));
    return this.seen.get(k)!;
  }
  points(): Promise<Point[]> { return Promise.all([...this.seen.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1])); }
  private async solve(lambda: number): Promise<Point> {
    const spec = structuredClone(this.model);
    spec.params.lambda0 = { ...spec.params.lambda0, value: lambda * 1e6, unit: 'um' };
    const ctx = await prepareRun({ spec, studyId: this.study, hFactor: 4 });   // its coarse mesh is replaced by the given one
    const sol = await runStudy({ ...ctx, mesh: this.mesh });
    return readPoint(sol, ctx.spec as Spec, this.mesh, lambda, this.lines);
  }
}
export function readPoint(sol: Solution, spec: Spec, mesh: Mesh, lambda: number, l: Lines = LINES): Point {
  const scope = resolveParams((spec as { params?: unknown }).params ?? {}).scope, v = (e: string): number => evaluateExpression(e, scope).si;
  const omega = (2 * Math.PI * C0) / lambda, X = v(l.length), m = v(l.margin);
  const line = (y: number, x0: number, x1: number, n: number): Spectrum => {
    const N = Math.round((x1 - x0) / 4e-8), pts = Array.from({ length: N + 1 }, (_, i) => [x0 + ((x1 - x0) * i) / N, y]);
    const [re, im] = ['Ez_re', 'Ez_im'].map((f) => sample(sol, f, pts, { mesh })) as [Float64Array, Float64Array];
    if (re.some((x) => !Number.isFinite(x))) throw new Error('part of a line lies outside the model');
    return planeWaves(re, im, x0, x1, (2 * Math.PI * n) / lambda, omega);
  };
  const e = 1e-9, up = line(v(l.up), e, X - e, v(l.nUp)), down = line(v(l.down), m + e, X - m - e, v(l.nDown));
  const s = (n: string): number => (sol.scalars as Record<string, { value: number }>)[n]!.value;
  const flux = (a: [number, number], b: [number, number], nx: number, ny: number): number => {
    const N = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1e-8), d = 2e-9;
    const at = (h: number): Float64Array[] => { const pts = Array.from({ length: N }, (_, i) => [a[0] + ((b[0] - a[0]) * (i + 0.5)) / N + h * nx, a[1] + ((b[1] - a[1]) * (i + 0.5)) / N + h * ny]); return ['Ez_re', 'Ez_im'].map((f) => sample(sol, f, pts, { mesh })); };
    const [r0, i0] = at(-d) as [Float64Array, Float64Array], [r1, i1] = at(d) as [Float64Array, Float64Array];
    let t = 0;
    for (let i = 0; i < N; i++) t += (0.5 * (i0[i]! + i1[i]!) * (r1[i]! - r0[i]!) - 0.5 * (r0[i]! + r1[i]!) * (i1[i]! - i0[i]!)) / (2 * d);
    return (t * Math.hypot(b[0] - a[0], b[1] - a[1])) / N / (2 * omega * MU0);
  };
  const xa = m + 5e-8, xb = X - xa, yu = v(l.up), yd = v(l.down);
  const box = { left: flux([xa, yd], [xa, yu], 1, 0), right: flux([xb, yd], [xb, yu], 1, 0), up: flux([xa, yu], [xb, yu], 0, 1), down: -flux([xa, yd], [xb, yd], 0, 1) };
  return { box, lambda, up: up.power, down: down.power, R: s('S11_abs') ** 2, T: s('S21_abs') ** 2, neff: s('neff_1_0'), length: X, spectrum: up };
}

/** Light out of the closed box over net light in: 1 without absorption. */
export const balance = (p: Point): number => (p.box.up + p.box.down + p.box.right) / p.box.left;
/** Light that leaves sideways outside the guided mode: back past the port and on past the far end. */
export const aside = (p: Point): number => 1 - p.R - p.box.left + p.box.right - p.T;

export interface Extreme { nm: number; up: number; kind: 'max' | 'min' }
/** Maxima and minima of the upward power: 10 nm steps from `lo` to `hi`, then 2 nm steps around each, then a parabola. */
export async function extremes(g: Grating, lo: number, hi: number): Promise<Extreme[]> {
  const v = new Map<number, number>();
  const f = async (nm: number): Promise<number> => { if (!v.has(nm)) v.set(nm, (await g.at(nm)).up); return v.get(nm)!; };
  for (let x = lo; x <= hi; x += 10) await f(x);
  const out: Extreme[] = [];
  for (let x = lo + 10; x < hi; x += 10) {
    const [a, b, c] = [v.get(x - 10)!, v.get(x)!, v.get(x + 10)!], sign = b >= a && b > c ? 1 : b <= a && b < c ? -1 : 0;
    if (!sign) continue;
    let m = x;
    for (let y = x - 10; y <= x + 10; y += 2) if (sign * (await f(y)) > sign * v.get(m)!) m = y;
    const [p, q, r] = [await f(m - 2), v.get(m)!, await f(m + 2)];
    out.push({ nm: m + 2 * top(p, q, r), up: q, kind: sign > 0 ? 'max' : 'min' });
  }
  return out;
}
/** The extremes inside the band; a missing kind is filled with the nearest one outside. The scan grows until it is found. */
export async function chosenExtremes(g: Grating, scan: [number, number], band: [number, number]): Promise<{ all: Extreme[]; used: Extreme[] }> {
  for (let [lo, hi] = scan; ; lo -= 20, hi += 20) {
    const all = await extremes(g, lo, hi), used = all.filter((e) => e.nm >= band[0] && e.nm <= band[1]);
    let ok = true;
    for (const kind of ['max', 'min'] as const) if (!used.some((e) => e.kind === kind)) {
      const far = (e: Extreme): number => Math.max(band[0] - e.nm, e.nm - band[1]);
      const o = all.filter((e) => e.kind === kind).sort((a, b) => far(a) - far(b))[0];
      if (o) used.push(o); else ok = false;
    }
    if (ok) return { all, used: used.sort((a, b) => a.nm - b.nm) };
    if (lo < 1250) throw new Error('no maximum or no minimum found');
  }
}
export const peakToDip = (u: Extreme[]): number => {
  const d = u.slice(1).map((e, i) => [e, u[i]!] as const).filter(([a, b]) => a.kind !== b.kind).map(([a, b]) => a.nm - b.nm);
  return d.reduce((a, b) => a + b, 0) / d.length;
};

export interface Band { peak: number; nm: number; at: number; edges: (dB: number) => [number, number]; curve: Array<[number, number]> }
/** Coupling to a beam: 10 nm steps, best wavelength and place, then 2 nm steps with that place kept, down to `drop` dB. */
export async function band(g: Grating, b: Beam, lo: number, hi: number, drop: number): Promise<Band> {
  let best = { nm: lo, at: 0, value: -1 };
  const place = async (nm: number): Promise<void> => { const r = bestPlace(await g.at(nm), b); if (r.value > best.value) best = { nm, ...r }; };
  for (let x = lo; x <= hi; x += 10) await place(x);
  while (best.nm - lo < 10) { lo -= 10; await place(lo); }
  while (hi - best.nm < 10) { hi += 10; await place(hi); }
  for (let c = best.nm, x = c - 10; x <= c + 10; x += 2) await place(x);
  const at = best.at, v = new Map<number, number>();
  const f = async (nm: number): Promise<number> => { if (!v.has(nm)) { const p = await g.at(nm); v.set(nm, 10 * Math.log10(coupling(p.spectrum, b, at, p.lambda))); } return v.get(nm)!; };
  const peak0 = 10 * Math.log10(best.value), floor = peak0 - drop - 0.3;
  let l = best.nm, h = best.nm;
  while ((await f(l)) > floor) { l -= 2; if (l < 1200) throw new Error('no lower band edge above 1200 nm'); }
  while ((await f(h)) > floor) { h += 2; if (h > 1990) throw new Error('no upper band edge below 1990 nm'); }
  const curve = [...v.entries()].sort((a, c) => a[0] - c[0]), max = Math.max(...curve.map((c) => c[1])), m = curve.findIndex((c) => c[1] === max);
  const edges = (dB: number): [number, number] => {
    const cross = (dir: 1 | -1): number => {
      let i = m;
      while (curve[i]![1] > max - dB) i += dir;
      const [x1, y1] = curve[i]!, [x0, y0] = curve[i - dir]!;
      return x0 + ((x1 - x0) * (max - dB - y0)) / (y1 - y0);
    };
    return [cross(-1), cross(1)];
  };
  return { peak: 10 ** (max / 10), nm: curve[m]![0], at, edges, curve };
}

/** Test of the reading: the solved field is replaced by a beam of known width, tilt and place at the nodes near the line. */
export function writeBeam(sol: Solution, mesh: Mesh, spec: Spec, lambda: number, b: Beam, place: number, l: Lines = LINES): void {
  const scope = resolveParams((spec as { params?: unknown }).params ?? {}).scope, v = (e: string): number => evaluateExpression(e, scope).si;
  const k = (2 * Math.PI * v(l.nUp)) / lambda, y0 = v(l.up), M = 1201, qc = k * Math.sin(b.tilt), W = Math.min(16 / b.mfd, 0.6 * k), dq = (2 * W) / M;
  const Q: number[][] = [];
  let P = 0;
  for (let m = 0; m < M; m++) {
    const q = qc - W + (m + 0.5) * dq;
    if (Math.abs(q) >= k) continue;
    const ky = Math.sqrt(k * k - q * q), G = beamAt(b, q, ky);
    Q.push([q, ky, G]); P += ky * G * G;
  }
  const a = 1 / Math.sqrt((P * 2 * Math.PI * dq) / (2 * ((2 * Math.PI * C0) / lambda) * MU0));   // 1 W/m
  const f = (n: string): Float64Array => sol.fields.find((x) => x.name === n)!.data as Float64Array, re = f('Ez_re'), im = f('Ez_im');
  for (let n = 0; n < re.length; n++) {
    const x = mesh.nodes[2 * n]! - place, y = mesh.nodes[2 * n + 1]! - y0;
    re[n] = 0; im[n] = 0;
    if (Math.abs(y) > 5e-7) continue;
    for (const [q, ky, G] of Q as [number, number, number][]) { const p = q * x + ky * y; re[n]! += a * dq * G * Math.cos(p); im[n]! -= a * dq * G * Math.sin(p); }
  }
}

/** Index of the TE mode of a slab of layers [index, thickness] between two half-spaces (textbook, by bisection). */
export function layerIndex(lambda: number, below: number, layers: Array<[number, number]>, above: number): number {
  const k0 = (2 * Math.PI) / lambda;
  const f = (n: number): number => {
    let e = 1, d = k0 * Math.sqrt(Math.max(0, n * n - below * below));
    for (const [m, t] of layers) {
      const s = k0 * k0 * (m * m - n * n), r = Math.sqrt(Math.abs(s)), c = s >= 0 ? Math.cos(r * t) : Math.cosh(r * t), g = r === 0 ? t : (s >= 0 ? Math.sin(r * t) : Math.sinh(r * t)) / r;
      [e, d] = [c * e + g * d, -s * g * e + c * d];
    }
    return d + k0 * Math.sqrt(Math.max(0, n * n - above * above)) * e;
  };
  const top_ = Math.max(...layers.map((l) => l[0])), low = Math.max(below, above), N = 4000;
  for (let i = 1; i <= N; i++) {
    let a = top_ - ((top_ - low) * i) / N, b = top_ - ((top_ - low) * (i - 1)) / N;
    if (f(a) * f(b) > 0) continue;
    for (let j = 0; j < 60; j++) { const m = (a + b) / 2; if (f(m) * f(b) <= 0) a = m; else b = m; }
    return (a + b) / 2;
  }
  throw new Error('layers: no guided mode');
}
export const listPoints = (p: Point[]): string => `wavelength nm, up, down, back, on, sideways: ${p.map((x) => [(x.lambda * 1e9).toFixed(0), ...[x.up, x.down, x.R, x.T, aside(x)].map((y) => y.toPrecision(4))].join(' ')).join('; ')}`;
