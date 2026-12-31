// SPDX-License-Identifier: GPL-3.0-or-later
// Library conductivity and heat capacity as functions of the local temperature (settings conductivityOfT and
// heatCapacityOfT): the table or fit of the material file, read over its own temperature range. Nothing is extrapolated.

import { units } from '@amp/spec';
import type { KOfT } from './general.ts';

interface Form { value?: number | 'N/A'; table?: { x: string; x_unit: string; xs: number[]; interp?: string }; fit?: { vars: Array<{ name: string; unit: string; range: [number, number] }> } }
interface Leaf extends Form { unit: string; tensor?: { symmetry: string; components: Record<string, number | 'N/A' | Form> }; valid?: { T?: { unit?: string; range?: [number, number] } } }
export interface ConductivityLibrary { get?(id: string): unknown; getProperty(id: string, prop: string, o?: { T?: number; component?: string }): { value: number | Record<string, number> } }

const kelvin = (x: number, unit: string): number => { const u = units.parseUnit(unit); return x * u.factor + u.offset; };

type Prop = 'k' | 'cp';
/** Setting of the heat physics that reads the curve, and the one that takes an expression in its place. */
const SETTINGS: Record<Prop, [string, string]> = { k: ['conductivityOfT', 'conductivity'], cp: ['heatCapacityOfT', 'heatCapacity'] };

/** k(T) by component; see libraryCurve. */
export const libraryConductivity = (lib: ConductivityLibrary, id: string): Record<string, KOfT> | null => libraryCurve(lib, id, 'k');

/** Property against temperature by component ('' = one value for all directions); null when the file does not have it or gives it as not available. */
export function libraryCurve(lib: ConductivityLibrary, id: string, prop: Prop): Record<string, KOfT> | null {
  const leaf = (lib.get?.(id) as { properties?: Record<string, Leaf> } | undefined)?.properties?.[prop];
  if (!leaf || leaf.value === 'N/A') return null;
  if (!leaf.tensor) return { '': curve(lib, id, prop, leaf, leaf) };
  if (leaf.tensor.symmetry !== 'uniaxial') return null;
  const out: Record<string, KOfT> = {};
  for (const [c, f] of Object.entries(leaf.tensor.components)) { if (f === 'N/A') return null; out[c] = curve(lib, id, prop, leaf, typeof f === 'number' ? { value: f } : f, c); }
  return out;
}

function curve(lib: ConductivityLibrary, id: string, prop: Prop, leaf: Leaf, form: Form, component?: string): KOfT {
  const instead = `state ${prop} as an expression in settings.${SETTINGS[prop][1]}`, label = `${prop}${component ? ` (${component})` : ''} of materials/${id}`;
  const at = (T?: number): number => lib.getProperty(id, prop, { ...(T !== undefined ? { T } : {}), ...(component ? { component } : {}) }).value as number;
  if (typeof form.value === 'number') { const v = at(); return { value: () => v, slope: () => 0, constant: true, label }; }
  let lo = -Infinity, hi = Infinity;
  const cut = (a: number, b: number): void => { lo = Math.max(lo, a); hi = Math.min(hi, b); };
  if (leaf.valid?.T?.range && leaf.valid.T.unit) cut(kelvin(leaf.valid.T.range[0], leaf.valid.T.unit), kelvin(leaf.valid.T.range[1], leaf.valid.T.unit));
  const tb = form.table, v = form.fit?.vars;
  if (tb) {
    if (tb.x !== 'T' || tb.interp === 'nodes') throw new Error(`${label}: the table is not a curve against temperature; ${instead}`);
    const x = tb.xs.map((q) => kelvin(q, tb.x_unit)); cut(x[0]!, x.at(-1)!);
    const log = tb.interp === 'loglog', in0 = x.map((q, i) => ({ T: q, i })).filter((q) => q.T >= lo * (1 - 1e-12) && q.T <= hi * (1 + 1e-12)).map((q) => q.T);
    if (in0.length < 2) throw new Error(`${label}: fewer than two table entries in the stated temperature range`);
    lo = Math.max(lo, in0[0]!); hi = Math.min(hi, in0.at(-1)!);
    const y = in0.map((q) => at(q)), f = (z: number) => (log ? Math.log(z) : z), X = in0.map(f), Y = y.map(f);
    const seg = (T: number): number => { let a = 0, b = X.length - 2; while (a < b) { const m = (a + b + 1) >> 1; if (in0[m]! <= T) a = m; else b = m - 1; } return a; };
    const s = X.slice(1).map((q, i) => (Y[i + 1]! - Y[i]!) / (q - X[i]!));
    const value = (T: number): number => { const i = seg(T), z = Y[i]! + s[i]! * (f(T) - X[i]!); return log ? Math.exp(z) : z; };
    return { value, slope: (T) => (log ? s[seg(T)]! * value(T) / T : s[seg(T)]!), range: [lo, hi], breaks: in0, label };
  }
  const tv = v?.find((q) => q.name === 'T');
  if (!tv || v!.length !== 1) throw new Error(`${label}: not a function of temperature alone; ${instead}`);
  cut(kelvin(tv.range[0], tv.unit), kelvin(tv.range[1], tv.unit));
  // the fit at 2049 equal steps, cubic in between (evaluating the library at every integration point is slow)
  const N = 2048, h = (hi - lo) / N, Y = Float64Array.from({ length: N + 1 }, (_, i) => at(i === 0 ? lo : i === N ? hi : lo + i * h));
  const base = (T: number): [number, number] => { const i = Math.min(N - 3, Math.max(0, Math.floor((T - lo) / h) - 1)); return [i, (T - lo) / h - i]; };
  return { label, range: [lo, hi],
    value: (T) => { const [i, s] = base(T); return -Y[i]! * (s - 1) * (s - 2) * (s - 3) / 6 + Y[i + 1]! * s * (s - 2) * (s - 3) / 2 - Y[i + 2]! * s * (s - 1) * (s - 3) / 2 + Y[i + 3]! * s * (s - 1) * (s - 2) / 6; },
    slope: (T) => { const [i, s] = base(T); return (-Y[i]! * (3 * s * s - 12 * s + 11) / 6 + Y[i + 1]! * (3 * s * s - 10 * s + 6) / 2 - Y[i + 2]! * (3 * s * s - 8 * s + 3) / 2 + Y[i + 3]! * (3 * s * s - 6 * s + 2) / 6) / h; } };
}

type MatNode = { id: string; ref?: string; override?: Record<string, unknown> };
/**
 * prepareRun hook: k(T) or cp(T) by material id for the heat physics with conductivityOfT or heatCapacityOfT. Notes that say the library value needs a
 * temperature are dropped for these materials, since it is read at the local one.
 */
export function heatConductivity(materials: readonly MatNode[], nodes: ReadonlyArray<{ type: string; settings?: unknown }>, libOf: (m: MatNode) => ConductivityLibrary | null, notes: string[], prop: Prop = 'k'): Record<string, Record<string, KOfT>> | undefined {
  const setting = SETTINGS[prop][0];
  if (!nodes.some((n) => n.type === 'heat' && (n.settings as Record<string, unknown> | undefined)?.[setting])) return undefined;
  const out: Record<string, Record<string, KOfT>> = {};
  for (const m of materials) {
    if (!m.ref || (m.override && prop in m.override)) continue;
    const id = m.ref.replace(/^materials\//, ''), lib = libOf(m);
    if (!lib) continue;
    if (typeof lib.get !== 'function') throw new Error(`materials.${m.id}: the injected material library has no get(), which ${setting} needs`);
    const k = libraryCurve(lib, id, prop); if (!k) continue;
    out[m.id] = k;
    const one = Object.entries(k).filter(([, v]) => v.constant).map(([c]) => (c ? `${prop} (${c})` : prop));
    if (one.length) notes.push(`materials.${m.id} (${m.ref}): the library gives one value of ${one.join(' and ')}, so it stays constant although ${setting} is set`);
    for (let i = notes.length - 1; i >= 0; i--) if (notes[i]!.startsWith(`materials.${m.id} (${m.ref}).${prop}:`)) notes.splice(i, 1);
  }
  return out;
}
