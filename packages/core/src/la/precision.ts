// SPDX-License-Identifier: GPL-3.0-or-later
// Which arithmetic the direct factors use, and what they report. 'auto' (default): 32 bit where that pays (rule below),
// with correction by a 64 bit residual and a 64 bit factor when that does not converge. 'double': 64 bit only, the same
// bytes as before 32 bit existed.
import type { SymbolicAnalysis } from './types.d.mts';
import { bytes32 } from './factor32.ts';
import { simd32 } from './wasm/front32.ts';

export type Precision = 'auto' | 'double';
/** Per factor: the rule of the study ('auto' / 'double'), or 32 bit in any case ('single', still corrected). */
export type FactorPrecision = Precision | 'single';

let mode: Precision = 'auto';
/** Sets the arithmetic of factors made from now on; returns the setting before. */
export function setPrecision(p: Precision): Precision {
  if (p !== 'auto' && p !== 'double') throw new Error(`precision '${String(p)}': expected auto or double`);
  const old = mode; mode = p; return old;
}
export const getPrecision = (): Precision => mode;

/** What the factors of a run did. */
export interface PrecisionRecord {
  /** 'mixed': some factors in 32 bit, others in 64 */
  bits: 32 | 64 | 'mixed';
  /** most correction rounds of one solve; largest last correction, relative to the solution */
  rounds: number | null; correction: number | null;
  /** factors made in 32 bit, in 64 bit, and in 64 bit because 32 was not enough */
  single: number; double: number; fallback: number;
  /** solves in 32 bit without a factor; absent: none */
  iterated?: number;
  /** iterative 3D waves: bits of the factor as it is kept and of the basis of GMRES, and of the fields a sweep starts from, which are a first guess only */
  steps?: 32 | 64; start?: 32;
}
let record: PrecisionRecord | null = null;
/** Runs at work. One that was replaced ends after the next has begun, and must not end the record of that one. */
const open: PrecisionRecord[] = [];
/** The record being filled, if any. */
export const precisionRecord = (): PrecisionRecord | null => record;
/** Collects while `run` works and returns the record with its result. */
export async function withPrecisionRecord<T>(run: () => Promise<T> | T): Promise<{ value: T; precision: PrecisionRecord | null }> {
  const before = record, own: PrecisionRecord = { bits: 64, rounds: null, correction: null, single: 0, double: 0, fallback: 0 };
  record = own; open.push(own);
  let value: T;
  try { value = await run(); } finally {
    open.splice(open.indexOf(own), 1); record = open.at(-1) ?? null;
    if (before) { before.single += own.single; before.double += own.double; before.fallback += own.fallback; if (own.iterated) before.iterated = (before.iterated ?? 0) + own.iterated; if (own.steps) before.steps = before.steps === 32 ? 32 : own.steps; if (own.start) before.start = own.start; if (own.rounds !== null) { before.rounds = Math.max(before.rounds ?? 0, own.rounds); before.correction = Math.max(before.correction ?? 0, own.correction!); } }
  }
  const single = own.single || own.iterated || own.steps === 32;
  if (!single && !own.double) return { value, precision: null };
  own.bits = single && own.double ? 'mixed' : single ? 32 : 64;
  return { value, precision: own };
}
export function noteFactor(bits: 32 | 64, fallback = false): void { if (!record) return; if (bits === 32) record.single++; else record.double++; if (fallback) record.fallback++; }
/** A solve in 32 bit without a factor, corrected by a 64 bit residual (solids on the graphics processor), in the record `to` of its run. */
export function noteSingle(rounds: number, correction: number, to: PrecisionRecord | null): void { if (to) { to.iterated = (to.iterated ?? 0) + 1; noteSolve(rounds, correction, to); } }
/** An iterative solve of the 3D waves, see `steps` and `start`. */
export function noteSteps(bits: 32 | 64, started: boolean): void { if (!record) return; if (record.steps !== 32) record.steps = bits; if (started) record.start = 32; }
export function noteSolve(rounds: number, correction: number, to = record): void { if (to) { to.rounds = Math.max(to.rounds ?? 0, rounds); to.correction = Math.max(to.correction ?? 0, correction); } }

/**
 * 'auto' takes 32 bit when the factor costs enough operations (symbolic.flops; a complex one counts four times), and
 * enough of them per entry of the factor: a corrected solve costs about three passes over the entries instead of one, and
 * in 2D that is more than the faster factor saves (measured: slower at 80 to 157 operations per entry, no gain at 280,
 * faster from 590 on; lane DevLog 2026-12-31). A factor of 1 GB or more in 64 bit is made in 32 bit in any case, to halve its
 * memory, also without SIMD, where the 32 bit loops are slower than the 64 bit ones. Not below: a 2D wave with four ports and a
 * factor of 0.85 GB took 33 s instead of 20 s, for 2.2 GB instead of 2.6 GB in all.
 */
const FLOPS = 2e8, PER_ENTRY = 200;
let minFlops = FLOPS, perEntry = PER_ENTRY;
export const minFlops32 = (): number => minFlops;
/** For tests and measurements: limit on the operations (0: every factor in 32 bit, whatever its shape); returns the one before. */
export function setMinFlops32(x: number): number { const p = minFlops; minFlops = x; perEntry = x === 0 ? 0 : PER_ENTRY; return p; }
export const LARGE_BYTES = 2 ** 30;
export const isLarge = (sym: SymbolicAnalysis, cx: boolean): boolean => 8 * (cx ? 2 : 1) * sym.nnzL >= LARGE_BYTES;
/**
 * Right-hand sides after which a 64 bit factor, which needs one pass for each instead of about three, would have cost
 * less. 0.045: time of 64 bit factors per operation over the extra time of corrected solves per entry of the factor
 * (lane DevLog 2026-12-31).
 */
export const wornAfter = (sym: SymbolicAnalysis): number => 0.045 * sym.flops / sym.nnzL;

/** `solves`: right-hand sides to come, when known. Each can be solved three times (solveRefined), and half the limit still has to be a gain. */
export function use32(sym: SymbolicAnalysis, cx: boolean, own: FactorPrecision | null = null, solves = 0): boolean {
  const p = own ?? mode;
  if (p === 'double' || (mode === 'double' && own !== 'single') || !sym.n) return false;
  const k = cx ? 2 : 1;
  const pays = (minFlops < Infinity && isLarge(sym, cx)) || (simd32() && sym.flops * k * k >= minFlops && sym.flops >= perEntry * sym.nnzL && (!perEntry || 6 * solves <= wornAfter(sym)));
  return (p === 'single' || pays) && bytes32(sym, cx).fits;
}
