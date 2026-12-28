// SPDX-License-Identifier: GPL-3.0-or-later
// Is a list of eigenvalues complete? The eigenvalues below a value are counted without a search, from the signs of the
// pivots of a factor at that value (Sylvester inertia), and compared with the list (DevLog-060, window form DevLog-066).

import { FRESH } from '@amp/spec/fresh';
import type { EigenCheck } from './eigen.ts';

/** Window check margins (DevLog-066): the window ends at (1 - WINDOW_EPS) D, and at least WINDOW_ABS max |lambda| inside D,
 *  so round-off in the outermost computed eigenvalue cannot put it inside its own window. */
export const WINDOW_EPS = 1e-6;
export const WINDOW_ABS = 1e-9;
export const UNSETTLED = 'the search did not settle';
/** Reason of a list that could not be judged because the count at the shift is not certain. */
export const NO_COUNT = 'inertia at the shift not available (perturbed pivots)';

export interface WindowCheck { ok: boolean; intervals: EigenCheck['intervals']; reason?: string; /** eigenvalues that must lie among those listed and do not */ lacking: number }

/**
 * Window check (DevLog-066): D = the largest |lambda - sigma| over the computed eigenvalues. Every eigenvalue strictly
 * nearer to sigma than D must be among the computed ones, so the counts in (sigma, sigma + (1 - eps) D) and
 * (sigma - (1 - eps) D, sigma) must equal the computed eigenvalues there (plus nullDim when the interval contains 0,
 * the eigenvalue of the projected null space). A hidden k-th nearest eigenvalue (k <= nWant) is caught on either side
 * of the shift, up to the outermost computed one; eigenvalues at the outermost distance itself (degenerate partners
 * that were not requested) lie outside the window and are not counted. The lower side is skipped when the count at
 * sigma is 0 (nothing lies below). `count`: eigenvalues below a value, null when not certain. `keep`: only that many
 * are used, the others are a margin in which the window may end.
 */
export function checkWindow(o: { lambda: ArrayLike<number>; sigma: number; count: (theta: number) => number | null; keep?: number | undefined; nullDim?: number; settled: boolean }): WindowCheck {
  const L = Array.from(o.lambda), { sigma } = o, nullDim = o.nullDim ?? 0, intervals: EigenCheck['intervals'] = [];
  const cs = o.count(sigma);
  if (cs === null) return { ...FRESH, ok: true, intervals, reason: NO_COUNT, lacking: 0 };
  if (!L.length) return { ...FRESH, ok: true, intervals, reason: 'no computed eigenvalues', lacking: 0 };
  let D = 0, lmax = 0;
  for (const l of L) { D = Math.max(D, Math.abs(l - sigma)); lmax = Math.max(lmax, Math.abs(l)); }
  const w = D - Math.max(WINDOW_EPS * D, WINDOW_ABS * lmax);
  if (!(w > 0)) return { ...FRESH, ok: true, intervals, reason: 'computed eigenvalues at the shift only (no window)', lacking: 0 };
  // half-widths to try: the middle of the widest gaps between the last kept eigenvalue and the outermost one, then the edge
  const far = L.map((l) => Math.abs(l - sigma)).sort((a, b) => a - b), gaps: Array<[number, number]> = [];
  for (let i = Math.max(1, o.keep ?? far.length); i < far.length; i++) gaps.push([(far[i]! + far[i - 1]!) / 2, far[i]! - far[i - 1]!]);
  const widths = [...gaps.filter((g) => g[1] > 2 * (D - w)).sort((a, b) => b[1] - a[1]).map((g) => g[0]), w, D - 4 * (D - w)].filter((h) => h > 0).slice(0, 2);
  let lacking = 0;
  /** One side of the shift; a missing eigenvalue counts when a second width shows it too, or gives no certain count. */
  const side = (up: boolean): string | null => {
    let bad: string | null = null, less = 0;
    for (const h of widths) {
      const t = up ? sigma + h : sigma - h, c = o.count(t);
      if (c === null) continue;
      const lo = up ? sigma : t, hi = up ? t : sigma, found = L.filter((l) => l > lo && l < hi).length, count = up ? c - cs : cs - c, all = found + (lo <= 0 && hi > 0 ? nullDim : 0);
      intervals.push({ ...FRESH, lo, hi, count, found });
      if (count === all) return null;
      if (!bad) { bad = `${count} eigenvalues in (${lo.toPrecision(6)}, ${hi.toPrecision(6)}), ${found} found`; less = Math.max(0, count - all); }
    }
    lacking += less;
    return bad;
  };
  const reason = [o.settled ? null : UNSETTLED, side(true), cs > 0 ? side(false) : null].filter((x) => x).join('; ');
  return { ...FRESH, ok: !reason, intervals, lacking, ...(reason ? { reason } : {}) };
}

/** The first search when it is complete, else further ones by `again` (`lacking`: how many the count finds missing), up to three. */
export function completeSearch<T>(o: { first: T; look: (r: T) => { lambda: ArrayLike<number>; settled: boolean }; sigma: number; count: (theta: number) => number | null; again: (attempt: number, lacking: number) => T }): { result: T; check: EigenCheck } {
  const t0 = performance.now(), verify = (r: T): WindowCheck => { const { lambda, settled } = o.look(r); return checkWindow({ lambda, sigma: o.sigma, count: o.count, settled }); };
  let result = o.first, v = verify(result), attempts = 1;
  const end = (status: EigenCheck['status'], reason?: string): { result: T; check: EigenCheck } => ({ result, check: { ...FRESH, status, ...(reason ? { reason } : {}), intervals: v.intervals, attempts, checkMs: performance.now() - t0 } });
  if (v.ok) return v.intervals.length ? end('pass') : end('skipped', v.reason ?? 'no interval checked');
  let most = v.lacking;
  while (attempts <= 3) {
    result = o.again(attempts++, most);
    v = verify(result); most = Math.max(most, v.lacking);
    if (v.ok) return end('retried');
  }
  return end('missed', v.reason);
}
