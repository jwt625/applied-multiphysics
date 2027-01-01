// SPDX-License-Identifier: GPL-3.0-or-later
// Memory of a run, estimated before the numeric factor is computed (DevLog-083, step 0). The symbolic analysis of a
// direct solve gives the size of the factor exactly; the rest of the peak follows from a measured ratio.
import { bytes32 } from '@amp/core/la/factor32';
import { use32 } from '@amp/core/la/precision';
import { onSymbolic } from '@amp/core/la/sparse';
import type { RunMemory } from '@amp/spec/types';

/** A run is told its memory from this much on, bytes (numerical choice). */
export const MEMORY_NOTE_BYTES = 2 ** 30;
/**
 * Memory added by the factor and the solve over the bytes of the factor and its largest dense block. Measured
 * 2026-12-26 on six shipped models (0.03 to 1.5 GB of factor; thermal stress, warpage, heat, elastic and
 * electromagnetic modes): 1.3 to 2.1; with 1.6 the estimated peak was 0.92 to 1.11 of the measured one.
 */
export const FACTOR_OVERHEAD = 1.6;
/**
 * The same with a 32 bit factor, over its bytes and those of its work memory. Measured 2026-12-31 on three models (0.08 to
 * 0.32 GB): 1.1 to 1.4. When such a factor has to be replaced by a 64 bit one, the run needs what that one needs.
 */
export const FACTOR_OVERHEAD_32 = 1.3;

/** Resident memory of the process, bytes; null in a browser. */
const resident = (): number | null => (typeof process !== 'undefined' && typeof process.memoryUsage?.rss === 'function' ? process.memoryUsage.rss() : null);
const text = (bytes: number): string => `${(bytes / 1e9).toFixed(bytes < 1e10 ? 1 : 0)} GB`;

/** Iterative solver a study can select in place of the direct one, or null. */
export function iterativeChoice(physics: readonly string[], studyType: string, coupled: boolean): string | null {
  if (coupled || studyType === 'frequency') return null; // driven studies have a direct complex solver only
  if (studyType !== 'eigen') return physics.some((p) => ['heat', 'electrostatics', 'currents', 'elastic'].includes(p)) ? 'amg-pcg' : null;
  return physics.includes('emw') ? 'ams' : null;
}

/** A run was not started because of its estimated memory; the page offers to go on. Its message begins with the words that `isLarge` of the page looks for. */
export class MemoryNeeded extends Error {
  readonly memory = true;
  constructor(bytes: number, m: RunMemory) { super(`this run needs about ${text(bytes + m.used)} of memory, more than the limit of ${text(m.limit).replace('.0', '')} in Settings`); }
}
/** Stops a run that needs `bytes` where the visitor gave it less, unless it is to go on all the same. */
export function mayTake(bytes: number, m: RunMemory | undefined): void { if (m && !m.anyway && bytes + m.used > m.limit) throw new MemoryNeeded(bytes, m); }

let told: ((n: number, bytes: number) => void) | null = null;
/** For solvers without the symbolic analysis of @amp/core: size of a factor (bytes), known before it is computed. */
export const tellFactor = (n: number, bytes: number): void => told?.(n, bytes);

/** Run `solve` (`complex`: factors of two doubles per entry, all frequency studies); `tell` hears of every larger estimate above MEMORY_NOTE_BYTES before that factor is computed. */
export async function withMemoryEstimate<T extends { notes?: string[]; stats?: { factorBytes?: number } }>(o: { hint: string | null; complex?: boolean; tell?: (text: string) => void; from?: number; memory?: RunMemory | undefined }, solve: () => Promise<T>): Promise<T> {
  let worst = 0, note = '', factor = 0;
  const hear = (n: number, own: number, solver?: string): void => {
    factor = Math.max(factor, own); mayTake(own, o.memory);
    const base = resident(), total = own + (base ?? 0);
    if (total <= worst || (o.from === undefined && own < total / 4) || total < (o.from ?? MEMORY_NOTE_BYTES)) return;
    worst = total;
    note = `memory: about ${text(total)} (estimate made before the solve) for ${solver ?? `the direct solver with ${n} unknowns`}${base === null ? ', besides the mesh and the results' : ''}`
      + (o.hint ? `. solver: ${o.hint} in the study settings usually needs less` : '');
    o.tell?.(note);
  };
  const outer = told;
  told = (n, bytes) => { outer?.(n, bytes); hear(n, bytes); };
  const before = onSymbolic((s) => { before?.(s); const c = (s as { bits?: number }).bits !== 64 && use32(s, !!o.complex) ? bytes32(s, !!o.complex) : null; hear(s.n, c ? FACTOR_OVERHEAD_32 * (c.factor + c.work) : FACTOR_OVERHEAD * (o.complex ? 16 : 8) * (s.nnzLStored + s.maxFront ** 2), (s as { solver?: string }).solver); });
  try {
    const sol = await solve();
    if (note && !(sol.notes ?? []).some((x) => x.startsWith('memory: about'))) sol.notes = [...(sol.notes ?? []), note];
    if (factor && sol.stats) sol.stats.factorBytes = factor;
    return sol;
  } finally { onSymbolic(before); told = outer; }
}
