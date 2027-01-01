// SPDX-License-Identifier: GPL-3.0-or-later
// When a sweep of the driven 3D waves keeps the factor of an earlier matrix as preconditioner, and in which order it
// takes its frequencies. All choices count operations and steps, never seconds, so that a run repeats itself.

/** 0 .. n - 1: the ends, the middle, then the middles of the halves and so on, going back and forth so that neighbours in the
 *  order are close to each other. Every new point then lies between solved ones. */
export function solveOrder(n: number): number[] {
  const out = n > 1 ? [0, n - 1] : [0], seen = new Set(out); let back = true;
  for (let gaps: Array<readonly [number, number]> = [[0, n - 1]]; out.length < n; back = !back) {
    const next: Array<readonly [number, number]> = [], level: number[] = [];
    for (const [a, b] of gaps) { const m = (a + b) >> 1; if (m > a && !seen.has(m)) { level.push(m); seen.add(m); next.push([a, m], [m, b]); } }
    out.push(...(back ? level.reverse() : level)); gaps = next;
  }
  return out;
}

/** Operations per second of the factorisation over those of a step (product and triangular solves read memory, the factorisation
 *  stays in the cache): 2.6 and 3.2 measured 2026-12-31 on the coarse blocks of two waveguide transitions, 30 000 and 62 000 unknowns. */
const FASTER = 3;
/** Share of its steps per digit that a solve loses when the frequency moves by 1 % from that of the factor; a first value, then measured in the run. */
const LOSS = 0.1;

export class FactorRule {
  /** wavenumber of the matrix that was factored */
  private at = 0;
  /** steps per digit with a factor of its own */
  private own = 8;
  private loss = LOSS;
  /** a factorisation counted in steps */
  readonly price: number;
  factors = 0;
  /** flops: of the factor (sum of squared column counts); entries: of the factor; nnz: of the matrix; passes over the matrix per step */
  constructor(flops: number, entries: number, nnz: number, passes: number) { this.price = Math.max(4, flops / FASTER / (2 * entries + passes * nnz)); }
  private away(k: number): number { return (100 * Math.abs(k - this.at)) / k; }
  made(k: number): void { this.at = k; this.factors++; }
  get fresh(): boolean { return this.factors === 0; }
  /** `digits` to go in all solves with the matrix at wavenumber k: is a new factor cheaper than the longer way with the old one? */
  renew(k: number, digits: number): boolean { return this.fresh || digits * this.own * this.loss * this.away(k) > this.price; }
  /** the old factor gave `digits` in `steps` and `left` digits are to go: is the rest of the way longer than with a new one, its price included? */
  worse(digits: number, steps: number, left: number): boolean { return !(digits > 0) || (left * steps) / digits > left * this.own + this.price; }
  /** a solve took `steps` for `digits` */
  learn(k: number, digits: number, steps: number): void {
    const away = this.away(k);
    if (!steps || (away === 0 && digits < 0.5)) return;
    // one that hardly helped counts as half a digit
    const per = steps / Math.max(0.5, digits);
    if (away === 0) this.own = per; else this.loss = Math.max(0.01, 0.5 * (this.loss + (per / this.own - 1) / away));
  }
}
