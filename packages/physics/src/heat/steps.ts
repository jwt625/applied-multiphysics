// SPDX-License-Identifier: GPL-3.0-or-later
// Time axis of a transient: growing steps that land on the output times, the coefficients of BDF2 for unequal steps, and
// the time at which a recorded curve reaches a level.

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
