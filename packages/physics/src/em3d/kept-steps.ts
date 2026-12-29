// SPDX-License-Identifier: GPL-3.0-or-later
// Frequencies whose fields a reduced sweep keeps: those the plots and evaluations of the model name, and an even choice
// of the others within a limit of memory. Single values (S, powers) are kept at every frequency.
import { resultsOf, units } from '@amp/spec';

/** Memory for the fields of one sweep, bytes: a design choice, well below what a page can hold. */
export const FIELD_MEMORY = { bytes: 400e6 };

type O = Record<string, unknown>;
const isObj = (x: unknown): x is O => !!x && typeof x === 'object' && !Array.isArray(x);

/** Steps a selection names; 'all' for every one, null when it names none. */
function named(sel: unknown, freqs: readonly number[]): number[] | 'all' | null {
  if (sel === undefined || sel === null) return null;
  if (sel === 'all') return 'all';
  if (sel === 'first') return [0];
  if (sel === 'last') return [freqs.length - 1];
  if (typeof sel === 'number') return [sel];
  if (Array.isArray(sel)) return sel.filter((x): x is number => typeof x === 'number');
  if (isObj(sel) && Array.isArray(sel.values) && typeof sel.unit === 'string') {
    // the nearest frequency, as the tables and plots read it
    const u = units.parseUnit(sel.unit);
    return (sel.values as number[]).map((v) => { const f = v * u.factor + u.offset; return freqs.reduce((b, x, i) => (Math.abs(x - f) < Math.abs(freqs[b]! - f) ? i : b), 0); });
  }
  return null;
}

/** Steps whose fields the results of `study` read; 'all' when an evaluation or a curve over the frequency reads a field at each. */
export function neededSteps(spec: unknown, study: string, freqs: readonly number[], fields: readonly string[]): Set<number> | 'all' {
  const r = resultsOf(spec), out = new Set<number>(), sets = new Map(r.datasets.map((d) => [d.id, d]));
  const inner = new Set(((spec as { studies?: Array<{ id: string; settings?: { study?: string } }> }).studies ?? []).filter((s) => s.id === study || s.settings?.study === study).map((s) => s.id));
  /** solution dataset at the root of a chain when it belongs to this study */
  const root = (id: unknown): O | null => {
    let d = sets.get(String(id)) as O | undefined;
    for (let k = 0; d && d.type !== 'solution' && k < 64; k++) d = sets.get(String(d.type === 'join' ? d.a : d.data)) as O | undefined;
    return d && inner.has(String(d.data)) ? d : null;
  };
  const word = new RegExp(`(^|\\W)(${fields.join('|')})(?!\\w)`), reads = (e: unknown): boolean => typeof e === 'string' && fields.length > 0 && word.test(e);
  let all = false;
  const take = (sel: unknown, each: boolean): void => {
    const n = named(sel, freqs);
    if (n === 'all' || n === null) { if (each) all = true; } else for (const i of n) if (i >= 0 && i < freqs.length) out.add(i);
  };
  for (const g of r.evaluations) if (g.enabled !== false) for (const it of g.items ?? []) {
    const d = it.enabled === false || !reads(it.expr) ? null : root(it.data ?? g.data);
    if (d) take(it.steps ?? g.steps ?? d.steps, true);
  }
  for (const g of r.plots) if (g.enabled !== false) for (const it of g.items ?? []) {
    const d = it.enabled === false ? null : root(it.data ?? g.data);
    if (!d) continue;
    const sel = it.steps ?? g.steps ?? d.steps;
    // a 2D or 3D picture shows one frequency at a time, a line without a step the last one; points are drawn over the frequency
    if (g.type !== 'plot1d') take(sel, false);
    else if (reads(it.expr)) take(sel, it.type === 'pointgraph' || (it.type === 'linegraph' && sel === 'all'));
  }
  return all ? 'all' : out;
}

/** `need`, the first and the last of n steps, and then the middle of the widest gap until there are `count`. */
export function evenSteps(n: number, need: ReadonlySet<number>, count: number): Set<number> {
  const out = new Set([0, n - 1, ...need]);
  while (out.size < Math.min(n, count)) {
    const at = [...out].sort((a, b) => a - b);
    let best = 0;
    for (let i = 1; i + 1 < at.length; i++) if (at[i + 1]! - at[i]! > at[best + 1]! - at[best]!) best = i;
    out.add(Math.floor((at[best]! + at[best + 1]!) / 2));
  }
  return out;
}
