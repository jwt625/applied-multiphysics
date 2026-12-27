// SPDX-License-Identifier: GPL-3.0-or-later
// Builds the model of one solve: file or inline text, then params, then `set` edits, then the paper's own hook.

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { evaluateExpression, resolveParams, units } from '@amp/spec';
import type { Mesh, Solution, Spec } from '@amp/spec/types';
import { REPO_ROOT } from '../node-io.ts';
import { applyOverrides, convertUnit, loadDefaultRegistry, setUnitsApi, specRuntime, type Registry } from '../registry.ts';
import { findFile, type ModelRef, type Value } from './setup.ts';

export type Json = Record<string, unknown>;
/** `params`: see `schema` of the setup (version 1: all model parameters in SI; version 0: as written in the setup).
 * `level`: element-size factor of this solve (an entry of mesh.levels). Absent only where nothing is solved. */
export interface HookContext { ids: string[]; params: Record<string, Value>; change: string | null; level?: number }
/** Functions a paper-specific module may export. Each use is reported as a gap. */
export interface Hook {
  /** change the model in place before it is checked and solved */
  edit?(model: Json, c: HookContext): void;
  /** value of a target or known answer with `extract: {kind: hook}`, in its unit */
  extract?(solution: Solution, c: HookContext & { id: string; unit: string; mesh: Mesh; materials: Record<string, Record<string, number>> }): number | Promise<number>;
  /** textbook estimate of a target in its unit, or null to use the entry `simple` */
  simple?(id: string, params: Record<string, number>): number | null;
}
export async function loadHook(dir: string, file: string | undefined): Promise<Hook | null> {
  return file ? (await import(pathToFileURL(findFile(dir, file)).href)) as Hook : null;
}

export interface Engine { registry: Registry; validate(data: Json): Spec }
/** Units of the engine, and `%` as 1/100. */
const parseUnit = (u: string): ReturnType<typeof units.parseUnit> => (u.trim() === '%' ? { ...units.parseUnit('1'), factor: 0.01 } : units.parseUnit(u));
export async function loadEngine(): Promise<Engine> {
  const { registry, reason } = await loadDefaultRegistry(REPO_ROOT);
  if (registry.loadError || !registry.prepare || !registry.runStudy || !registry.studyReadiness) throw new Error(`the engine does not load: ${registry.loadError ?? reason}`);
  const { rt, registry: reg, reason: r2 } = await specRuntime(REPO_ROOT, registry.specRegistry);
  if (!rt) throw new Error(`the model checker does not load: ${r2}`);
  setUnitsApi({ parseUnit, dimEq: units.dimEq });
  return {
    registry,
    validate(data) {
      const v = rt.validateSpec(data, reg);
      if (!v.ok || !v.spec) throw new Error(`the model is not valid:\n${rt.formatIssues(v.issues).split('\n').slice(0, 8).join('\n')}`);
      return v.spec;
    },
  };
}

/** Apply `{'materials.Si.override.C.components.C11': 165.64}`: list members are named by id, null removes the entry. */
export function applySet(model: Json, set: Record<string, unknown> | undefined): void {
  for (const [path, value] of Object.entries(set ?? {})) {
    const parts = path.split('.'), last = parts.pop()!;
    let at: unknown = model;
    const step = (o: unknown, k: string): string | number | null => {
      if (Array.isArray(o)) { const i = o.findIndex((x) => x && typeof x === 'object' && (x as Json).id === k); return i >= 0 ? i : /^\d+$/.test(k) && Number(k) < o.length ? Number(k) : null; }
      return o && typeof o === 'object' && Object.hasOwn(o, k) ? k : null;
    };
    const names = (o: unknown): string => (Array.isArray(o) ? o.map((x, i) => String((x as Json)?.id ?? i)) : o && typeof o === 'object' ? Object.keys(o) : []).join(', ') || 'nothing';
    for (const k of parts) {
      const s = step(at, k);
      if (s === null) throw new Error(`set '${path}': no '${k}' here (there is: ${names(at)})`);
      at = (at as Json)[s];
    }
    if (!at || typeof at !== 'object') throw new Error(`set '${path}': '${parts.join('.')}' is a single value, not a group`);
    const s = step(at, last);
    if (s === null && (Array.isArray(at) || value === null)) throw new Error(`set '${path}': no '${last}' here (there is: ${names(at)})`);
    if (value !== null) { (at as Json)[s ?? last] = structuredClone(value); continue; }
    if (Array.isArray(at)) at.splice(s as number, 1); else delete (at as Json)[last];
    const src = (model.provenance as { values?: Json } | undefined)?.values;
    for (const k of Object.keys(src ?? {})) if (k === path || k.startsWith(`${path}.`)) delete src![k];
  }
}

/** Slices through the thickness of extruded layers as written in the model. */
const slices = (m: Json): string => JSON.stringify(((m.geometry as { features?: Array<{ settings?: { layers?: Array<{ nz?: unknown; dz?: unknown }> } }> } | undefined)?.features ?? []).map((f) => (f.settings?.layers ?? []).map((l) => [l.nz, l.dz])));

export interface BuildArgs { dir: string; model: ModelRef; study?: string; params?: Record<string, Value>; set?: Record<string, unknown>; version?: 1 }
export function buildModel(e: Engine, a: BuildArgs, hook: Hook | null, c: HookContext): { spec: Spec; study: string; physicsId: string; hookSlices: boolean; params: Record<string, Value> } {
  const text = typeof a.model === 'string' ? readFileSync(findFile(a.dir, a.model), 'utf8') : JSON.stringify(a.model);
  const o = applyOverrides(text, { sim: typeof a.model === 'string' ? a.model : 'inline', ...(a.params ? { params: a.params } : {}), ...(a.study ? { study: a.study } : {}) });
  if ('error' in o) throw new Error(o.error);
  applySet(o.data, a.set);
  const before = slices(o.data);
  const own = (params: unknown): Record<string, Value> => (a.version ? Object.fromEntries([...resolveParams(params ?? {}).scope].map(([k, v]) => [k, v.si])) : c.params);
  hook?.edit?.(o.data, a.version ? { ...c, params: own(o.data.params) } : c);
  const hookSlices = slices(o.data) !== before;
  if (!a.version) for (const k of (o.data.couplings ?? []) as Array<{ type?: string; settings?: Json }>) if (k.type === 'thermo-optic' && k.settings?.power !== undefined) k.settings.checkPower ??= false;
  const spec = e.validate(o.data);
  const studies = ((spec as { studies?: Array<{ id: string }> }).studies ?? []).map((s) => s.id);
  if (!a.study && studies.length !== 1) throw new Error(`the model has ${studies.length} studies (${studies.join(', ')}): name one with 'study'`);
  const study = a.study ?? studies[0]!;
  const rd = e.registry.studyReadiness!(spec, study);
  if (!rd.ready) throw new Error(`study '${study}' cannot run: ${rd.reasons.join('; ')}`);
  return { spec, study, physicsId: rd.order[0]!, hookSlices, params: own((spec as { params?: unknown }).params) };
}

export type Scope = ReturnType<typeof resolveParams>['scope'];
export const scopeOf = (spec: Spec): Scope => resolveParams((spec as { params?: unknown }).params ?? {}).scope;
/** A number, or an expression in the model parameters, in `unit` (null: SI). Plain numbers are already in `unit`. */
export function evalNumber(v: Value, scope: Scope, unit: string | null): number {
  if (typeof v === 'number') return v;
  const r = evaluateExpression(v, scope);
  if (unit === null) return r.si;
  const u = parseUnit(unit);
  if (!units.dimEq(r.dim, u.dim)) throw new Error(`'${v}' does not have the unit ${unit}`);
  return (r.si - u.offset) / u.factor;
}
/** An expression in named numbers; a pair [number, unit] carries its unit, a plain number has none. */
export function evalNames(expr: string, values: Record<string, number | readonly [number, string]>, unit: string | null = null): number {
  return evalNumber(expr, resolveParams(Object.fromEntries(Object.entries(values).map(([k, v]) => [k, typeof v === 'number' ? { value: v, unit: '1' } : { value: v[0], unit: v[1] }]))).scope, unit);
}
/** Points of `probe` and `reduce` (also inside the terms of `expr`) in m: each coordinate may be an expression. */
export function numericPoints<T>(x: T, scope: Scope): T {
  const e = x as { kind: string; point?: Value[]; points?: Value[][]; terms?: Record<string, unknown> }, at = (q: Value[]): number[] => q.map((c) => evalNumber(c, scope, 'm'));
  if (e.kind === 'probe' && e.point) return { ...e, point: at(e.point) } as T;
  if (e.kind === 'reduce' && e.points) return { ...e, points: e.points.map(at) } as T;
  if (e.kind === 'expr' && e.terms) return { ...e, terms: Object.fromEntries(Object.entries(e.terms).map(([k, t]) => [k, numericPoints(t, scope)])) } as T;
  return x;
}
export function toUnit(v: number, from: string, to: string): number {
  const c = convertUnit(v, from, to);
  if ('error' in c) throw new Error(c.error);
  return c.value;
}
