// SPDX-License-Identifier: GPL-3.0-or-later
// Time axis of a transient: growing steps that land on the output times, the coefficients of BDF2 for unequal steps, and
// the time at which a recorded curve reaches a level.
import { FRESH } from '@amp/spec/fresh';

/** Largest accepted growth from one step to the next: BDF2 is stable for step ratios below 1 + sqrt(2). */
export const MAX_GROWTH = 2;

/**
 * Times of all steps. The first step is `dt`, each following one at most `growth` times the one before and at most
 * `dtMax`. Between two stops (start, output times, end) the steps are scaled down together so that the last one lands on
 * the stop.
 */
export function growingSteps(t0: number, t1: number, dt: number, growth: number, dtMax: number, stops: readonly number[]): number[] {
  if (!(growth >= 1 && growth <= MAX_GROWTH)) throw new Error(`heat: growth of the time step must lie between 1 and ${MAX_GROWTH}, got ${growth}`);
  if (!(dt > 0) || !(dtMax >= dt * (1 - 1e-12))) throw new Error(`heat: dtMax ${dtMax} s must not be below the first step ${dt} s`);
  if (!(t1 > t0)) throw new Error('heat: the end of the time study must be after its start');
  const eps = 1e-9 * (t1 - t0);
  for (const s of stops) if (!(s >= t0 - eps && s <= t1 + eps)) throw new Error(`heat: output time ${s} s lies outside the time study (${t0} to ${t1} s)`);
  const ends = [...new Set([...stops.filter((s) => s > t0 + eps && s < t1 - eps), t1])].sort((a, b) => a - b);
  const out = [t0];
  let next = dt;
  for (const end of ends) {
    const from = out.at(-1)!, L = end - from, d: number[] = [];
    let sum = 0;
    while (sum < L * (1 - 1e-12)) {
      d.push(next); sum += next; next = Math.min(next * growth, dtMax);
      if (out.length + d.length > 1e6) throw new Error('heat: more than 1e6 time steps; use a larger first step or more growth');
    }
    const f = L / sum;
    let t = from;
    d.forEach((s, i) => { t += s * f; out.push(i === d.length - 1 ? end : t); });
    next = Math.min(d.at(-1)! * f * growth, dtMax);
  }
  return out;
}

/** Share of a load that the steps may miss before a warning (measured in DevLog-074 s.5). */
export const LOAD_LIMIT = 0.01;

/**
 * How well growing steps follow a load g(t), by a fine sampling (at least 4000 points over the run and 8 per step). Two
 * measures, the larger one counts: the sum over the steps of the time integral of |g - straight line between the ends of
 * the step|, in which opposite changes inside one step add up, and the largest difference at any step between the time
 * integral that the time formula sees and the exact one. `share` is that number divided by the integral of |g - base|, the whole load (base: 0, for a
 * temperature the start value). Several places of one load share that scale. A change shorter than the sampling stays
 * unseen, and so does one between the places.
 */
export function loadError(t: readonly number[], g: ReadonlyArray<(t: number) => number>, base: number, method: 'bdf1' | 'bdf2' | 'crank-nicolson'): { share: number; at: number } {
  const fine = (t.at(-1)! - t[0]!) / 4000;
  let scale = 0, worst = 0, at = t[0]!;
  for (const f of g) {
    let miss = 0, off = 0, seen = 0, exact = 0, last = 0, all = 0, top = 0, where = t[0]!, a = f(t[0]!);
    const f0 = a;
    for (let i = 1; i < t.length; i++) {
      const h = t[i]! - t[i - 1]!, n = Math.max(8, Math.ceil(h / fine)), b = f(t[i]!);
      let e = 0;
      for (let q = 0; q < n; q++) { const s = (q + 0.5) / n, y = f(t[i - 1]! + h * s); e += Math.abs(y - a - (b - a) * s) * h / n; exact += (y - f0) * h / n; all += Math.abs(y - base) * h / n; }
      const [c0, , c2] = method === 'bdf2' && i > 1 ? bdf2(h / (t[i - 1]! - t[i - 2]!)) : [1, 0, 0];
      last = method === 'crank-nicolson' ? h * (a + b - 2 * f0) / 2 : (h * (b - f0) + c2 * last) / c0; seen += last;
      off = Math.max(off, Math.abs(seen - exact));
      miss += e; if (e > top) { top = e; where = t[i]!; }
      a = b;
    }
    if (Math.max(miss, off) > worst) { worst = Math.max(miss, off); at = where; }
    scale = Math.max(scale, all);
  }
  return { ...FRESH, share: worst > 0 ? worst / Math.max(scale, 1e-300) : 0, at };
}

/** dT/dt at the new time = (c0 T_new - c1 T_old + c2 T_older) / dt for the step ratio w = dt / dt_before. */
export function bdf2(w: number): [number, number, number] { return [(1 + 2 * w) / (1 + w), 1 + w, w * w / (1 + w)]; }

/**
 * First time at which the curve reaches `level`; undefined when it never does. In the interval where it happens the
 * curve is the parabola through that interval's ends and the neighbouring point.
 */
export function timeAtLevel(t: ArrayLike<number>, y: ArrayLike<number>, level: number): number | undefined {
  const n = t.length;
  if (!n) return undefined;
  if (y[0] === level) return t[0];
  const up = level > y[0]!;
  for (let i = 1; i < n; i++) {
    if (up ? !(y[i]! >= level) : !(y[i]! <= level)) continue;
    const a = i - 1, k = i + 1 < n ? i + 1 : i - 2;
    if (k < 0) return t[a]! + (t[i]! - t[a]!) * (level - y[a]!) / (y[i]! - y[a]!);
    const ta = t[a]!, tb = t[i]!, tk = t[k]!, s = (y[i]! - y[a]!) / (tb - ta), c = ((y[k]! - y[a]!) / (tk - ta) - s) / (tk - tb);
    const f = (x: number): number => y[a]! + (x - ta) * (s + c * (x - tb)) - level;
    let lo = ta, hi = tb;
    for (let q = 0; q < 100; q++) { const m = (lo + hi) / 2; if (up ? f(m) >= 0 : f(m) <= 0) hi = m; else lo = m; }
    return (lo + hi) / 2;
  }
  return undefined;
}
