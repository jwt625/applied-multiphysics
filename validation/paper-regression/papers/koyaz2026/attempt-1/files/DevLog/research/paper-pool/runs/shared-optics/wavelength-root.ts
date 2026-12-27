// SPDX-License-Identifier: GPL-3.0-or-later
// Solves the same guide again at other wavelengths, on the same mesh, until a condition on the mode index holds
// (phase matching, ring resonance). Gap: a study cannot search for the wavelength that meets such a condition.
// Every solve reads the material index at its own wavelength.

import { prepareRun, runStudy } from '../../../../../packages/physics/src/index.ts';
import type { Mesh } from '@amp/spec/types';

type Json = Record<string, any>;
export interface Index { neff: number; ng: number; te: number; kappa: number; next: number | null }
/** Which mode: highest index with TE share of at least `te`, and (bent guides) less than half of the field in the absorber. */
export interface Rule { te: number }

export class Guide {
  model: Json; study: string; mesh: Mesh; rule: Rule; solves = 0;
  private seen = new Map<number, Promise<Index>>();
  constructor(model: Json, study: string, mesh: Mesh, rule: Rule) { this.model = model; this.study = study; this.mesh = mesh; this.rule = rule; }
  /** lambda in m */
  at(lambda: number): Promise<Index> {
    const k = Number(lambda.toPrecision(13));
    if (!this.seen.has(k)) this.seen.set(k, this.solve(k));
    return this.seen.get(k)!;
  }
  private async solve(lambda: number): Promise<Index> {
    const spec = structuredClone(this.model);
    spec.params.lambda0 = { value: lambda * 1e6, unit: 'um' };
    const ctx = await prepareRun({ spec, studyId: this.study, hFactor: 4 });   // its coarse mesh is replaced by the given one
    const s = (await runStudy({ ...ctx, mesh: this.mesh })).scalars as Record<string, { value: number }>;
    this.solves++;
    const v = (n: string, k: number): number | undefined => s[`${n}_${k}`]?.value;
    const ok: number[] = [];
    for (let k = 0; v('neff', k) !== undefined; k++) if (v('teFraction', k)! >= this.rule.te && (v('pmlFraction', k) ?? 0) < 0.5) ok.push(k);
    ok.sort((a, b) => v('neff', b)! - v('neff', a)!);
    if (!ok.length) throw new Error(`no mode with a TE share above ${this.rule.te} at ${lambda * 1e9} nm`);
    const k = ok[0]!;
    return { neff: v('neff', k)!, ng: v('ng', k)!, te: v('teFraction', k)!, kappa: v('kappaEff', k) ?? 0, next: ok.length > 1 ? v('neff', ok[1]!)! : null };
  }
}

/** Zero of f by the secant rule from two starting points; stops when the last step is below `tol`. */
export async function root(f: (x: number) => Promise<number>, a: number, b: number, tol: number): Promise<number> {
  let fa = await f(a), fb = await f(b);
  for (let i = 0; i < 20; i++) {
    if (fb === fa) break;
    const x = b - fb * (b - a) / (fb - fa);
    if (!(x > 0)) break;
    if (Math.abs(x - b) < tol) return x;
    a = b; fa = fb; b = x; fb = await f(x);
  }
  throw new Error('root: not converged');
}
