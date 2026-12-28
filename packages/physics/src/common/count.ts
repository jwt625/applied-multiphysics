// SPDX-License-Identifier: GPL-3.0-or-later
// Is a list of eigenvalues complete? The eigenvalues below a value are counted without a search, from the signs of the
// pivots of a factor at that value (Sylvester inertia), and compared with the list (DevLog-060, window form DevLog-066).

import { FRESH } from '@amp/spec/fresh';
import type { EigenCheck } from './eigen.ts';

/** Window check margins (DevLog-066): the window ends at (1 - WINDOW_EPS) D, and at least WINDOW_ABS max |lambda| inside D,
 *  so round-off in the outermost computed eigenvalue cannot put it inside its own window; more when its error is known. */
export const WINDOW_EPS = 1e-6;
export const WINDOW_ABS = 1e-9;
export const UNSETTLED = 'the search did not settle';
/** Reason of a list that could not be judged because no count is certain. */
export const NO_COUNT = 'no level with a certain count';

/** Values whose error is larger than this share of their distance to the shift (or of their size) are not settled. */
const POOR = 1e-5;
/** Levels tried on one side before the count counts as not certain. */
const LEVELS = 6;

export interface WindowCheck { ok: boolean; intervals: EigenCheck['intervals']; reason?: string; /** eigenvalues that must lie among those listed and do not */ lacking: number; /** no level gave a certain count: a longer list offers others */ open?: boolean }
interface Found { lambda: ArrayLike<number>; /** absolute error of each value, as far as known */ error?: ArrayLike<number> | undefined; settled: boolean }

/**
 * Window check (DevLog-066): D = the largest |lambda - sigma| over the computed eigenvalues. Every eigenvalue strictly
 * nearer to sigma than D must be among the computed ones, so the counts in (sigma, sigma + h) and (sigma - h, sigma),
 * h just below D, must equal the computed eigenvalues there (plus nullDim when the interval contains 0, the eigenvalue
 * of the projected null space). A hidden k-th nearest eigenvalue (k <= nWant) is caught on either side of the shift, up
 * to the outermost computed one; eigenvalues at the outermost distance itself (degenerate partners that were not
 * requested) lie outside the window and are not counted. h keeps clear of every computed value by ten times its error.
 * The lower side is skipped when the count at sigma is 0: a computed value there is wrong. Without a certain count at sigma both
 * sides are counted as one. `count`: eigenvalues below a value, null when not certain. `keep`: only that many are used,
 * the others are a margin in which the window may end.
 */
export function checkWindow(o: Found & { sigma: number; count: (theta: number) => number | null; keep?: number | undefined; nullDim?: number }): WindowCheck {
  const L = Array.from(o.lambda), { sigma } = o, nullDim = o.nullDim ?? 0, intervals: EigenCheck['intervals'] = [];
  if (!L.length) return { ...FRESH, ok: true, intervals, reason: 'no computed eigenvalues', lacking: 0 };
  let lmax = 0; for (const l of L) lmax = Math.max(lmax, Math.abs(l));
  const all = L.map((l, i) => {
    const at = Math.abs(l - sigma), e = o.error?.[i] ?? 0, clear = Math.max(WINDOW_EPS * at, WINDOW_ABS * lmax, 10 * e);
    return { ...FRESH, at, clear, below: l < sigma - clear, poor: !(e <= POOR * Math.max(at, Math.abs(l))) };
  }).sort((p, q) => p.at - q.at);
  const keep = Math.min(o.keep ?? all.length, all.length), D = all.at(-1)!.at;
  /** The largest width up to h that is clear of every value. */
  const clear = (h: number): number => { for (let i = all.length - 1; i >= 0; i--) { const v = all[i]!; if (Math.abs(v.at - h) < v.clear) h = v.at - v.clear * (1 + 1e-9); } return h; };
  // the middle of the widest gaps behind the last kept value, then the edge of the list
  const gaps = all.flatMap((v, i) => (i < keep || !i ? [] : [{ ...FRESH, h: (v.at + all[i - 1]!.at) / 2, size: v.at - all[i - 1]!.at }])).filter((g) => clear(g.h) === g.h).sort((p, q) => q.size - p.size).slice(0, 3).map((g) => g.h);
  const least = all[keep - 1]!.at, near = all[keep - 1]!, edges = keep < all.length ? [least + near.clear * 1.01, least - near.clear] : [1, 4, 16, 64].map((f) => D - f * near.clear);
  const widths = [...new Set([...gaps, ...edges.map(clear)])].filter((h) => h > 0).slice(0, LEVELS);
  if (!widths.length) return { ...FRESH, ok: true, intervals, reason: 'computed eigenvalues at the shift only (no window)', lacking: 0 };
  const cs = o.count(sigma);
  let lacking = 0, unsure = false;
  /** One side of the shift, or both; a missing eigenvalue counts when a second width shows it too, or gives no certain count. */
  const side = (up: boolean, down: boolean): string | null => {
    let bad: string | null = null, less = 0, seen = 0;
    for (const h of widths) {
      const lo = down ? sigma - h : sigma, hi = up ? sigma + h : sigma, c1 = up ? o.count(hi) : cs, c0 = c1 === null ? null : down ? o.count(lo) : cs;
      if (c1 === null || c0 === null) continue;
      const count = c1 - c0, found = L.filter((l) => l > lo && l < hi).length, sum = found + (lo <= 0 && hi > 0 ? nullDim : 0);
      intervals.push({ ...FRESH, lo, hi, count, found });
      if (count === sum) return null;
      if (!bad) { bad = `${count} eigenvalues in (${lo.toPrecision(6)}, ${hi.toPrecision(6)}), ${found} found`; less = Math.max(0, count - sum); }
      if (++seen === 2) break;
    }
    if (!bad) unsure = true;
    lacking += less;
    return bad;
  };
  const poor = all.slice(0, keep).filter((v) => v.poor).length;
  const bad = [o.settled && !poor ? null : UNSETTLED, ...(cs === null ? [side(true, true)] : [side(true, false), cs > 0 ? side(false, true) : all.slice(0, keep).some((v) => v.below) ? 'a value lies below the smallest eigenvalue' : null])].filter((x) => x).join('; ');
  const reason = bad || (unsure ? NO_COUNT : '');
  return { ...FRESH, ok: !bad, intervals: unsure && !bad ? [] : intervals, lacking, ...(reason ? { reason } : {}), ...(unsure ? { open: true } : {}) };
}

/** Further modes of a list that is searched again because no level near its end gave a certain count. */
export const MARGIN = 4;
/**
 * The first search when it is complete, else further ones by `again`, up to three: `lacking` = how many the count finds
 * missing, `more` = how many modes beyond the wanted ones to look for, so that the count can end in a gap behind them.
 */
export function completeSearch<T>(o: { first: T; look: (r: T) => Found; keep: number; sigma: number; count: (theta: number) => number | null; again: (attempt: number, lacking: number, more: number) => T }): { result: T; check: EigenCheck } {
  const t0 = performance.now(), verify = (r: T): WindowCheck => checkWindow({ ...FRESH, ...o.look(r), sigma: o.sigma, count: o.count, keep: o.keep });
  let result = o.first, v = verify(result), attempts = 1, more = 0;
  const end = (status: EigenCheck['status'], reason?: string): { result: T; check: EigenCheck } => ({ result, check: { ...FRESH, status, ...(reason ? { reason } : {}), intervals: v.intervals, attempts, checkMs: performance.now() - t0 } });
  if (v.ok && !v.open) return v.intervals.length ? end('pass') : end('skipped', v.reason ?? NO_COUNT);
  let most = v.lacking;
  while (attempts <= 3) {
    // a level at the edge of the list can lie within the rounding of the last value: look farther, for a gap behind it
    more += MARGIN;
    result = o.again(attempts++, most, more);
    v = verify(result); most = Math.max(most, v.lacking);
    if (v.ok && !v.open) return end('retried');
  }
  return v.ok ? end('skipped', v.reason ?? NO_COUNT) : end('missed', v.reason);
}
