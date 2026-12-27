// SPDX-License-Identifier: GPL-3.0-or-later
// Physics registry hook and the engine source. A case runs on the engine when its spec is available and a
// `@amp/physics` module (C4) is registered for its physics entry; otherwise it is `pending` with the reason. A
// present but broken `@amp/physics` / `@amp/post` is an `error` (audit B2). Every engine case runs in its own
// worker_threads Worker (engine-worker.ts) with a wall-clock timeout and a heap cap (audit B1). Context building is
// L4's `prepareRun` (one object argument, or `(spec, caseCtx)` when it declares two parameters); sampling is
// `@amp/post` `sample(solution, field, points, {mesh, component})` with the level's mesh kept next to its Solution
// (audit B5). Targets are looked up by `metric_id` only (audit B3).

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PhysicsModule, RunContext, Solution } from './contract-shim.ts';
import type { Spec } from './contract-shim.ts';
import { parse as parseYamlText } from 'yaml';
import type { EvalCase, Extract, LoadedCase, Reference, SimOverride, SpecRef } from './loader.ts';
import { targetId } from './loader.ts';
import type { LevelObservation, TargetObservation } from './evaluate.ts';
import { REPO_ROOT } from './node-io.ts';
import { dimOf, type CaseObservation, type ObserveOptions, type Source, type SpeedRecord } from './source.ts';
import { Worker } from 'node:worker_threads';
import { importWorkspace } from './workspace.ts';
import { FRESH } from '@amp/spec/fresh';

/** dtFactor (convergence.dt_with_h): time-step scale for this level, hFactor^(space_order / time_order); 1 otherwise. */
export interface PrepareArgs { case: EvalCase; spec: Spec; physicsId: string; level: number; hFactor: number; dtFactor: number; signal: AbortSignal; studyId?: string; scaleSlices?: boolean; pockelsOutsideRange?: 'stop' | 'note' }
export type PrepareFn = ((args: PrepareArgs) => Promise<RunContext>) | ((spec: Spec, caseCtx: Omit<PrepareArgs, 'spec'>) => Promise<RunContext>);

/** Call prepareRun in either form: `(args)` (one object) or `(spec, caseCtx)` (two parameters, contract changelog 16:0x). */
export function callPrepare(prep: PrepareFn, a: PrepareArgs): Promise<RunContext> {
  if (prep.length >= 2) { const { spec, ...rest } = a; return (prep as (s: Spec, c: Omit<PrepareArgs, 'spec'>) => Promise<RunContext>)(spec, rest); }
  return (prep as (x: PrepareArgs) => Promise<RunContext>)(a);
}

export interface Registry {
  modules: Map<string, PhysicsModule>;
  prepare: PrepareFn | null;
  specRegistry?: unknown;   // @amp/spec Registry exported by @amp/physics (specRegistry), else the provisional wave-1 one
  origin: string;          // where the modules came from
  version: string;
  loadError?: string;      // present but broken @amp/physics or @amp/post (audit B2)
  sample?: SampleFn;       // @amp/post sample
  resultNames?: Record<string, { fields: string[]; scalars: string[] }>;
  /** @amp/physics study driver (C11, DevLog-031): every physics of a study in coupling order; one physics = module.run */
  runStudy?: (prep: RunContext) => Promise<Solution>;
  studyReadiness?: (spec: Spec, studyId?: string) => { ready: boolean; reasons: string[]; order: string[] };
}
export type SampleFn = (sol: Solution, field: string, points: number[][], o?: { mesh?: unknown; component?: number }) => ArrayLike<number>;

export function emptyRegistry(origin = 'none'): Registry {
  return { modules: new Map(), prepare: null, origin, version: '0.0.0' };
}

export function registerModule(reg: Registry, m: PhysicsModule): void {
  reg.modules.set(m.type, m);
}

function isModule(x: unknown): x is PhysicsModule {
  return !!x && typeof x === 'object' && typeof (x as PhysicsModule).type === 'string' && typeof (x as PhysicsModule).run === 'function';
}

/** Accepts `modules: PhysicsModule[]`, `registry: Map | Record`, or named PhysicsModule exports. */
export function registryFromExports(ex: Record<string, unknown>, origin: string, version: string): Registry {
  const reg = emptyRegistry(origin);
  reg.version = version;
  const add = (x: unknown) => { if (isModule(x)) registerModule(reg, x); };
  if (Array.isArray(ex.modules)) ex.modules.forEach(add);
  const r = ex.registry;
  if (r instanceof Map) r.forEach(add);
  else if (r && typeof r === 'object' && typeof (r as { get?: unknown }).get !== 'function') Object.values(r).forEach(add);
  for (const v of Object.values(ex)) add(v);
  const prep = ex.prepareRun ?? ex.buildRunContext;
  if (typeof prep === 'function') reg.prepare = prep as PrepareFn;
  // @amp/spec Registry (register/get/list): `specRegistry`, or `registry` when it is a spec Registry rather than a module map
  const isSpecReg = (x: unknown) => !!x && typeof x === 'object' && typeof (x as { get?: unknown }).get === 'function' && typeof (x as { list?: unknown }).list === 'function' && typeof (x as { register?: unknown }).register === 'function';
  if (isSpecReg(ex.specRegistry)) reg.specRegistry = ex.specRegistry;
  else if (isSpecReg(r)) reg.specRegistry = r;
  else if (typeof ex.physicsRegistry === 'function') {
    // L4: physicsRegistry() builds the @amp/spec Registry with L4's registrations over the provisional wave-1 seed
    try { const pr = (ex.physicsRegistry as () => unknown)(); if (isSpecReg(pr)) reg.specRegistry = pr; } catch { /* left to the provisional registry */ }
  }
  // L4: RESULT_NAMES[type] = {fields, scalars}; '<x>' segments are wildcards (e.g. 'C_<i>_<j>')
  if (ex.RESULT_NAMES && typeof ex.RESULT_NAMES === 'object') reg.resultNames = ex.RESULT_NAMES as Record<string, { fields: string[]; scalars: string[] }>;
  if (typeof ex.runStudy === 'function') reg.runStudy = ex.runStudy as Registry['runStudy'];
  if (typeof ex.studyReadiness === 'function') reg.studyReadiness = ex.studyReadiness as Registry['studyReadiness'];
  return reg;
}

export async function loadDefaultRegistry(root = REPO_ROOT): Promise<{ registry: Registry; reason: string }> {
  const r = await importWorkspace('@amp/physics', root);
  let registry: Registry;
  if (!r.mod) {
    registry = emptyRegistry('@amp/physics unavailable');
    if (!r.absent) registry.loadError = r.reason;
  } else registry = registryFromExports(r.mod, `@amp/physics (${r.path})`, r.version ?? '0.0.0');
  const post = await importWorkspace<{ sample?: SampleFn }>('@amp/post', root);
  if (post.mod && typeof post.mod.sample === 'function') registry.sample = post.mod.sample;
  else if (!post.absent) registry.loadError = [registry.loadError, post.mod ? '@amp/post: no sample export' : post.reason].filter(Boolean).join('; ');
  return { registry, reason: registry.loadError ?? (r.mod ? 'ok' : r.reason) };
}

// ---- @amp/spec runtime (spec parsing / validation, affine-aware units), loaded lazily by file path ------------
interface SpecRuntime {
  parseSpecText(text: string, reg: unknown): { ok: boolean; spec: Spec | null; issues: Array<{ line?: number; col?: number; dotted: string; message: string }> };
  validateSpec(data: unknown, reg: unknown): { ok: boolean; spec: Spec | null; issues: Array<{ dotted: string; message: string }> };
  formatIssues(issues: unknown[]): string;
  units: { parseUnit(src: string): { dim: number[]; factor: number; offset: number }; dimEq(a: readonly number[], b: readonly number[]): boolean };
}
let specRt: { rt: SpecRuntime | null; reason: string; registry: unknown; root?: string } | null = null;
export async function specRuntime(root = REPO_ROOT, physicsRegistry?: unknown): Promise<{ rt: SpecRuntime | null; reason: string; registry: unknown }> {
  if (specRt && specRt.root === root) return specRt;
  unitsApi = null;
  const r = await importWorkspace<SpecRuntime>('@amp/spec', root);
  if (!r.mod) { specRt = { rt: null, reason: r.reason, registry: null, root }; return specRt; }
  let registry = physicsRegistry ?? null;
  if (!registry) {
    const pv = await importWorkspace<{ wave1Registry?: () => unknown }>('@amp/spec/provisional', root);
    registry = pv.mod?.wave1Registry?.() ?? null;
  }
  specRt = { rt: r.mod, reason: registry ? 'ok' : '@amp/spec registry unavailable', registry, root };
  return specRt;
}
/** for tests */
export function resetSpecRuntime(): void { specRt = null; }

const DIMLESS = new Set(['', '1', '-', 'dimensionless']);
/** A unit string may carry a note in parentheses after a dimensionless unit, e.g. `1 (c/a)`: read as `1` (DevLog-039 H2). */
export function unitCore(u: string | undefined): string {
  const s = (u ?? '').trim();
  const m = /^(\S*)\s+\([^()]*\)$/.exec(s);
  return m && DIMLESS.has(m[1]!) ? m[1]! : s;
}
let unitsApi: SpecRuntime['units'] | null = null;
export function setUnitsApi(u: SpecRuntime['units'] | null): void { unitsApi = u; }

/** Convert a value from unit `from` to unit `to`: equal strings, dimensionless aliases, or @amp/spec units (affine degC). */
export function convertUnit(value: number, from: string | undefined, to: string): { value: number } | { error: string } {
  const a = unitCore(from), b = unitCore(to);
  if (a === b || (DIMLESS.has(a) && DIMLESS.has(b))) return { value };
  if (!unitsApi) return { error: `unit mismatch: '${a}' vs '${b}' (no unit converter loaded)` };
  try {
    const ua = unitsApi.parseUnit(DIMLESS.has(a) ? '1' : a), ub = unitsApi.parseUnit(DIMLESS.has(b) ? '1' : b);
    if (!unitsApi.dimEq(ua.dim, ub.dim)) return { error: `unit mismatch: '${a}' and '${b}' have different dimensions` };
    return { value: (value * ua.factor + ua.offset - ub.offset) / ub.factor };
  } catch (e) { return { error: `unit conversion '${a}' -> '${b}': ${(e as Error).message}` }; }
}

/** Read one target value from a Solution (C5) by metric_id (audit B3); probe / field through @amp/post `sample`. */
/** Value of a results evaluation item (SI and its SI unit) on the level's solution: the web app's results adapter. */
export type ResultEvaluator = (node: string, o: { step?: number | 'first' | 'last'; point?: number }) => { si: number; siUnit: string } | { error: string };

export function extractFromSolution(
  sol: Solution, r: Reference, o: { mesh?: unknown; sample?: SampleFn; points?: number[][]; result?: ResultEvaluator } = {},
): { value: number | number[] | { values: number[] } } | { pending: string } | { error: string } {
  const ex = r.extract ?? { kind: 'scalar' as const };
  const conv = (v: number, from: string | undefined): number | { error: string } => { const c = convertUnit(v, from, r.unit); return 'error' in c ? c : c.value; };
  if (ex.kind === 'result') {
    if (!ex.node) return { error: "extract kind 'result' needs node" };
    if (!o.result) return { pending: "extract kind 'result' needs the results adapter (apps/web/src/lib/results/adapter.ts, not loaded)" };
    const v = o.result(ex.node, { ...(ex.step !== undefined ? { step: ex.step } : {}), ...(ex.index !== undefined ? { point: ex.index } : {}) });
    if ('error' in v) return { error: `results node '${ex.node}': ${v.error}` };
    const c = conv(v.si, v.siUnit);
    return typeof c === 'number' ? { value: c } : c;
  }
  if (ex.kind === 'scalar') {
    const name = ex.name ?? r.metric_id;
    if (!name) return { pending: 'no metric_id: targets are looked up by metric_id only' };
    const s = sol.scalars?.[name];
    if (!s) return { pending: `module produced no metric '${name}' (has: ${Object.keys(sol.scalars ?? {}).join(', ') || 'none'})` };
    const v = conv(s.value, s.unit);
    return typeof v === 'number' ? { value: v } : v;
  }
  if (ex.kind === 'eigen' || ex.kind === 'steps') {
    if (!sol.steps) return { error: 'Solution.steps absent' };
    if (ex.kind === 'eigen' && sol.steps.kind !== 'eigen') return { error: `Solution.steps.kind is '${sol.steps.kind}', not 'eigen'` };
    const out: number[] = [];
    for (const v of sol.steps.values) { const c = conv(v, sol.steps.unit); if (typeof c !== 'number') return c; out.push(c); }
    return { value: out };
  }
  if (ex.kind === 'reduce' || ex.kind === 'expr') {
    const t = termSI(sol, ex, o);
    if ('pending' in t || 'error' in t) return t;
    if (!unitsApi) return { error: `extract kind '${ex.kind}' needs the units API (@amp/spec)` };
    let tu;
    const ru = unitCore(r.unit);
    try { tu = unitsApi.parseUnit(DIMLESS.has(ru) ? '1' : ru); } catch (e) { return { error: `target unit '${r.unit}': ${(e as Error).message}` }; }
    if (!unitsApi.dimEq(t.dim, tu.dim)) return { error: `${ex.kind} result has dimension [${t.dim.join(',')}], target unit '${r.unit}' has [${tu.dim.join(',')}]` };
    return { ...FRESH, value: (t.si - tu.offset) / tu.factor };
  }
  // probe / field: values at points from @amp/post, with the level's mesh
  if (!o.sample) return { pending: `extract kind '${ex.kind}' needs @amp/post sample (not available)` };
  const pts = ex.kind === 'probe' ? (ex.point ? [ex.point] : null) : (o.points ?? ex.points ?? null);
  if (!pts) return { error: `extract kind '${ex.kind}' has no sample points` };
  // several fields (tensor components) or several components of one vector field, concatenated component-major
  const parts: Array<{ field: string; component?: number }> = ex.fields
    ? ex.fields.map((f) => ({ field: f, ...(ex.component !== undefined ? { component: ex.component } : {}) }))
    : ex.components ? ex.components.map((k) => ({ field: (ex.field ?? ex.name)!, component: k }))
      : [{ field: (ex.field ?? ex.name)!, ...(ex.component !== undefined ? { component: ex.component } : {}) }];
  const out: number[] = [];
  for (const part of parts) {
    if (!part.field) return { error: `extract kind '${ex.kind}' needs field` };
    const fd = sol.fields?.find((f) => f.name === part.field);
    if (!fd) return { pending: `module produced no field '${part.field}' (has: ${(sol.fields ?? []).map((f) => f.name).join(', ') || 'none'})` };
    let vals: ArrayLike<number>;
    try { vals = o.sample(sol, part.field, pts, { ...(o.mesh !== undefined ? { mesh: o.mesh } : {}), ...(part.component !== undefined ? { component: part.component } : {}) }); }
    catch (e) { return { error: `sample(${part.field}): ${(e as Error).message}` }; }
    // a dimensionless target unit on a field target names a relative metric (e.g. relative L2): samples stay in the
    // engine's SI field unit, like the evaluator's; a dimensional target unit converts the samples to it
    const relField = ex.kind === 'field' && DIMLESS.has(unitCore(r.unit));
    for (const v of Array.from(vals)) { const c = Number.isFinite(v) && !relField ? conv(v, fd.unit) : v; if (typeof c !== 'number') return c; out.push(c); }
  }
  return ex.kind === 'probe' ? { ...FRESH, value: out[0]! } : { value: { values: out } };
}

/** Constants an expr / combine extract may use without a term (as @amp/spec BUILTIN_SCOPE): pi. */
const BUILTIN_CONST = new Map<string, { si: number; dim: number[] }>([['pi', { si: Math.PI, dim: [0, 0, 0, 0, 0, 0, 0] }]]);
type TermResult = { si: number; dim: number[] } | { pending: string } | { error: string };
let compileExpr: ((src: string, scope: { resolve(n: string): unknown }) => { dim: number[]; constant: { re: number; im: number } | null }) | null = null;
/** @amp/core/expr compileExpression, set by the worker (or tests) before expr extracts are evaluated. */
export function setExpressionCompiler(f: typeof compileExpr): void { compileExpr = f; }

/** SI value and dimension of a term: constant {value, unit}, scalar, probe, reduce or a nested expr. */
/** The extract reads a results evaluation item, itself or in a (nested) expr term (the worker then loads the adapter). */
export function usesResult(ex: Extract | undefined): boolean {
  if (!ex) return false;
  if (ex.kind === 'result') return true;
  return ex.kind === 'expr' && Object.values(ex.terms ?? {}).some((t) => !!t && typeof t === 'object' && 'kind' in t && usesResult(t as Extract));
}

function termSI(sol: Solution, t: Extract | { value: number; unit: string }, o: { mesh?: unknown; sample?: SampleFn; result?: ResultEvaluator }): TermResult {
  if (!unitsApi) return { error: 'derived extracts need the units API (@amp/spec)' };
  const si = (v: number, unit: string | undefined): TermResult => {
    try { const u = unitsApi!.parseUnit(DIMLESS.has((unit ?? '').trim()) ? '1' : unit!); return { si: v * u.factor + u.offset, dim: u.dim }; }
    catch (e) { return { error: `unit '${unit}': ${(e as Error).message}` }; }
  };
  if (!('kind' in t)) return si(t.value, t.unit);
  if (t.kind === 'scalar') {
    const s = t.name ? sol.scalars?.[t.name] : undefined;
    if (!s) return { pending: `module produced no metric '${t.name}' (has: ${Object.keys(sol.scalars ?? {}).join(', ') || 'none'})` };
    return si(s.value, s.unit);
  }
  if (t.kind === 'probe' || t.kind === 'reduce') {
    if (!o.sample) return { pending: `term kind '${t.kind}' needs @amp/post sample (not available)` };
    const field = t.field ?? t.name;
    const fd = field ? sol.fields?.find((f) => f.name === field) : undefined;
    if (!field || !fd) return { pending: `module produced no field '${field}'` };
    const pts = t.kind === 'probe' ? (t.point ? [t.point] : null) : (t.points ?? null);
    if (!pts) return { error: `term kind '${t.kind}' has no points` };
    let vals: number[];
    try { vals = Array.from(o.sample(sol, field, pts, { ...(o.mesh !== undefined ? { mesh: o.mesh } : {}), ...(t.component !== undefined ? { component: t.component } : {}) })); }
    catch (e) { return { error: `sample(${field}): ${(e as Error).message}` }; }
    let v: number;
    if (t.kind === 'probe') v = vals[0]!;
    else if (vals.some((x) => !Number.isFinite(x))) v = NaN;   // fails downstream (audit S1)
    else {
      const op = t.op ?? 'max';
      v = op === 'max' ? Math.max(...vals) : op === 'min' ? Math.min(...vals) : op === 'absmax' ? Math.max(...vals.map(Math.abs))
        : op === 'absmin' ? Math.min(...vals.map(Math.abs)) : vals.reduce((a, b) => a + b, 0) / vals.length;
    }
    return si(v, fd.unit);
  }
  if (t.kind === 'result') {
    if (!t.node) return { error: "term kind 'result' needs node" };
    if (!o.result) return { pending: "term kind 'result' needs the results adapter (apps/web/src/lib/results/adapter.ts, not loaded)" };
    const v = o.result(t.node, { ...(t.step !== undefined ? { step: t.step } : {}), ...(t.index !== undefined ? { point: t.index } : {}) });
    if ('error' in v) return { error: `results node '${t.node}': ${v.error}` };
    return si(v.si, v.siUnit);
  }
  if (t.kind === 'expr') {
    if (!compileExpr) return { error: 'expr extracts need @amp/core/expr (not loaded)' };
    if (!t.expr || !t.terms) return { error: 'expr needs expr and terms' };
    const scope = new Map<string, { si: number; dim: number[] }>();
    for (const [k, sub] of Object.entries(t.terms)) {
      const r = termSI(sol, sub, o);
      if ('pending' in r || 'error' in r) return 'pending' in r ? { pending: `term ${k}: ${r.pending}` } : { error: `term ${k}: ${r.error}` };
      scope.set(k, r);
    }
    try {
      const c = compileExpr(t.expr, { resolve: (n: string) => { const v = scope.get(n) ?? BUILTIN_CONST.get(n); return v ? { kind: 'const', re: v.si, dim: v.dim } : null; } });
      if (!c.constant) return { error: `expr "${t.expr}" is not constant over its terms` };
      if (c.constant.im !== 0) return { error: `expr "${t.expr}" is complex` };
      return { ...FRESH, si: c.constant.re, dim: c.dim };
    } catch (e) { return { error: `expr "${t.expr}": ${(e as Error).message}` }; }
  }
  return { error: `term kind '${t.kind}' not supported (scalar, probe, reduce, expr, result)` };
}

const ISO_OFFSET = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?([+-]\d{2}:\d{2}|Z)$/;
/** C5 / A5 run-record check (audit S4): required keys and formats; returns the problems. */
export function checkRunRecord(run: unknown, meshHash?: string): string[] {
  const p: string[] = [];
  const r = (run ?? {}) as Record<string, unknown>;
  for (const k of ['engine', 'specHash', 'meshHash']) if (typeof r[k] !== 'string' || !(r[k] as string).length) p.push(`${k} missing`);
  if (typeof r.startedAt !== 'string' || !ISO_OFFSET.test(r.startedAt)) p.push('startedAt not ISO 8601 with offset');
  const pl = r.platform as { runtime?: unknown } | undefined;
  if (!pl || (pl.runtime !== 'node' && pl.runtime !== 'browser')) p.push('platform.runtime missing');
  if (r.fidelity !== 'rigorous' && r.fidelity !== 'realtime') p.push('fidelity not rigorous | realtime');
  if (meshHash !== undefined && typeof r.meshHash === 'string' && r.meshHash !== meshHash) p.push(`run.meshHash ${r.meshHash} != Solution.meshHash ${meshHash}`);
  return p;
}

/** dt scale per level (Follow-up 4): dt_factor = h_factor^(space_order / time_order) with convergence.dt_with_h. */
export function dtFactorsFor(c: EvalCase, hf: number[]): number[] {
  const cv = c.convergence;
  if (!cv?.dt_with_h) return hf.map(() => 1);
  const ps = cv.space_order ?? cv.expected_order, pt = cv.time_order;
  if (!ps || !pt) return hf.map(() => 1);
  return hf.map((f) => Math.pow(f, ps / pt));
}

export function hFactorsFor(c: EvalCase): number[] {
  const conv = c.convergence;
  if (conv?.h_factors?.length) return conv.h_factors;
  const n = Math.max(1, conv?.levels_min ?? 1);
  const ratio = Math.max(conv?.ratio_min ?? 2, 1.5);
  return Array.from({ length: n }, (_, i) => Math.pow(ratio, -i));
}

async function resolveSpec(c: EvalCase, root: string, physicsRegistry: unknown): Promise<{ spec: Spec } | { pending: string } | { error: string }> {
  const s = c.spec;
  if (s && typeof s === 'object' && 'status' in s && s.status === 'pending') return { pending: `spec pending: ${s.reason}` };
  const { rt, reason, registry } = await specRuntime(root, physicsRegistry);
  if (!rt || !registry) return { pending: `@amp/spec not loadable (${reason})` };
  unitsApi ??= rt.units;
  if (typeof s === 'string') {
    const p = join(root, s);
    if (!existsSync(p)) return { error: `spec file ${s} not found` };
    const r = rt.parseSpecText(readFileSync(p, 'utf8'), registry);
    if (!r.ok || !r.spec) return { error: `spec ${s}: ${rt.formatIssues(r.issues).split('\n').slice(0, 5).join(' | ')}` };
    return { spec: r.spec };
  }
  if (isSimOverride(s)) {
    const p = join(root, s.sim);
    if (!existsSync(p)) return { error: `spec file ${s.sim} not found` };
    const o = applyOverrides(readFileSync(p, 'utf8'), s);
    if ('error' in o) return { error: `spec ${s.sim}: ${o.error}` };
    const r = rt.validateSpec(o.data, registry);
    if (!r.ok || !r.spec) return { error: `spec ${s.sim} with overrides: ${rt.formatIssues(r.issues).split('\n').slice(0, 5).join(' | ')}` };
    return { spec: r.spec };
  }
  if (s && typeof s === 'object') {
    const r = rt.validateSpec(s, registry);
    if (!r.ok || !r.spec) return { error: `embedded spec: ${rt.formatIssues(r.issues).split('\n').slice(0, 5).join(' | ')}` };
    return { spec: r.spec };
  }
  return { error: 'spec missing' };
}

export function isSimOverride(s: unknown): s is SimOverride {
  return !!s && typeof s === 'object' && typeof (s as { sim?: unknown }).sim === 'string';
}

/** Parse a sims file and apply the params overrides of a {sim, params} reference (H1): a number replaces the value
 *  (unit kept), a string replaces the value expression (unit dropped: the expression carries its own). */
export function applyOverrides(text: string, s: SimOverride): { data: Record<string, unknown> } | { error: string } {
  let data: unknown;
  try { data = parseYamlText(text); } catch (e) { return { error: `YAML: ${(e as Error).message.split('\n')[0]}` }; }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: 'not a mapping' };
  const d = data as Record<string, unknown>;
  const params = (d.params ?? {}) as Record<string, unknown>;
  for (const [k, v] of Object.entries(s.params ?? {})) {
    if (!(k in params)) return { error: `params override '${k}': no such param (has: ${Object.keys(params).join(', ') || 'none'})` };
    const old = params[k];
    const base = old && typeof old === 'object' && !Array.isArray(old) ? { ...(old as Record<string, unknown>) } : {};
    if (typeof v === 'string') delete base.unit;
    params[k] = { ...base, value: v };
  }
  d.params = params;
  if (s.study !== undefined) {
    const st = (d.studies ?? []) as Array<{ id?: unknown }>;
    if (!st.some((x) => x && x.id === s.study)) return { error: `study '${s.study}' not in the file (has: ${st.map((x) => String(x?.id)).join(', ')})` };
  }
  return { data: d };
}

/** Study of a multiphysics case: the reference's study, else the case's study type, else the first non-parametric study, else the first. */
function caseStudy(spec: Spec, c: EvalCase, studyId?: string): { id: string } | undefined {
  const st = ((spec as { studies?: Array<{ id: string; type: string }> }).studies ?? []);
  if (studyId !== undefined) return st.find((x) => x.id === studyId);
  const want = (((c as { study?: { type?: string } }).study?.type) ?? '').replace('transient', 'time');
  return st.find((x) => x.type === want) ?? st.find((x) => x.type !== 'parametric') ?? st[0];
}

function physicsEntries(spec: Spec): Array<{ id: string; type: string }> {
  const ph = (spec as { physics?: unknown }).physics;
  if (!Array.isArray(ph)) return [];
  return ph.filter((p) => p && typeof p === 'object').map((p) => ({ id: String((p as { id?: unknown }).id ?? ''), type: String((p as { type?: unknown }).type ?? '') }));
}

/** A result name is declared when it matches an entry of RESULT_NAMES (fields or scalars); each '<x>' segment of an
 *  entry is a wildcard for one or more characters other than '_' (e.g. 'C_<i>_<j>', 'S<i><j>_abs_<s>'). */
export function nameDeclared(names: string[], x: string): boolean {
  return names.some((n) => new RegExp(`^${n.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/<[^>]+>/g, '[^_]+')}$`).test(x));
}

export interface EngineOptions { timeoutS?: number; timeoutCapS?: number; maxOldMb?: number }

/** Wall-clock limit of a case (audit B1): 20 x budget_s (native, else browser) per level, at least 30 s per level,
 *  60 s per level without a budget; x 7 runs per level with --speed; capped (default 600 s); --timeout overrides. */
export function caseTimeoutMs(c: EvalCase, levels: number, speed: boolean, o: EngineOptions = {}): number {
  if (o.timeoutS !== undefined) return o.timeoutS * 1000;
  const b = c.speed?.budget_s?.native ?? c.speed?.budget_s?.browser ?? null;
  const per = b ? Math.max(30, 20 * b) : 60;
  return Math.min(per * levels * (speed ? 7 : 1), o.timeoutCapS ?? 600) * 1000;
}

export interface WorkerTarget { tid: string; ref: Reference; points?: number[][] }
export interface WorkerResult {
  ok: true;
  targets: Record<string, TargetObservation | { pending: string } | { error: string }>;
  levels: Array<{ level: number; timing: 'cold'; prepare_ms: number; run_ms: number; hFactor: number; dtFactor: number; dof: number; meshHash: string; run: unknown; wall_ms: number; stages: Record<string, number>; iterations?: number }>;
  speed?: SpeedRecord;
}

export class EngineSource implements Source {
  name = 'engine';
  reg: Registry;
  regReason: string;
  root: string;
  opts: EngineOptions;
  constructor(reg: Registry, regReason = 'ok', root = REPO_ROOT, opts: EngineOptions = {}) { this.reg = reg; this.regReason = regReason; this.root = root; this.opts = opts; }

  describe(): string {
    const types = [...this.reg.modules.keys()];
    return `engine: ${this.reg.origin}; modules: ${types.join(', ') || 'none'}${this.regReason !== 'ok' ? ` (${this.regReason})` : ''}; prepare: ${this.reg.prepare ? 'yes' : 'no'}; sample: ${this.reg.sample ? 'yes' : 'no'}; isolation: worker per case`;
  }

  private async select(lc: LoadedCase, specRef?: SpecRef): Promise<{ module: PhysicsModule; spec: Spec; physicsId: string; studyId?: string; order?: string[]; types?: string[] } | { pending: string } | { error: string }> {
    const c = lc.data!;
    const sp = specRef ?? c.spec;
    if (this.reg.loadError) return { error: `engine load failed: ${this.reg.loadError}` };
    if (sp && typeof sp === 'object' && 'status' in sp && sp.status === 'pending') return { pending: `spec pending: ${sp.reason}` };
    if (!this.reg.modules.size) return { pending: `no physics modules registered (${this.regReason})` };
    const rs = await resolveSpec({ ...c, spec: sp }, this.root, this.reg.specRegistry);
    if (!('spec' in rs)) return rs;
    const entries = physicsEntries(rs.spec);
    if (!entries.length) return { error: 'spec has no physics entries' };
    if (entries.length > 1) {
      // multiphysics (C11): the @amp/physics study driver orders and runs the study's physics (DevLog-031)
      if (!this.reg.studyReadiness || !this.reg.runStudy) return { pending: `spec has ${entries.length} physics entries; @amp/physics exports no study driver (runStudy, studyReadiness)` };
      const st = caseStudy(rs.spec, c, isSimOverride(sp) ? sp.study : undefined);
      if (!st) return { error: 'spec has no study' };
      const rd = this.reg.studyReadiness(rs.spec, st.id);
      if (!rd.ready) return { pending: `study '${st.id}' not ready: ${rd.reasons.join('; ')}` };
      if (!this.reg.prepare) return { pending: 'no prepareRun hook to build the RunContext (mesh)' };
      const types = rd.order.map((id) => entries.find((x) => x.id === id)?.type ?? '');
      const m0 = this.reg.modules.get(types[0] ?? '');
      if (!m0) return { pending: `no physics module registered for '${types[0]}'` };
      return { module: m0, spec: rs.spec, physicsId: rd.order[0]!, studyId: st.id, order: rd.order, types };
    }
    const e = entries[0]!;
    const m = this.reg.modules.get(e.type);
    if (!m) return { pending: `no physics module registered for '${e.type}' (registered: ${[...this.reg.modules.keys()].join(', ')})` };
    const rd = m.readiness(rs.spec, e.id);
    if (!rd.ready) return { pending: `module '${e.type}' not ready: ${rd.reasons.join('; ')}` };
    if (!this.reg.prepare) return { pending: `module '${e.type}' registered but no prepareRun hook to build the RunContext (mesh)` };
    const sid = isSimOverride(sp) ? sp.study : undefined;
    return { module: m, spec: rs.spec, physicsId: e.id, ...(sid ? { studyId: sid } : {}) };
  }

  /** Targets grouped by their effective spec (target `spec`, else the case-level one; Follow-up 3 item 3). */
  private groups(lc: LoadedCase): Array<{ spec: SpecRef; refs: Reference[]; label: string }> {
    const c = lc.data!;
    const m = new Map<string, { spec: SpecRef; refs: Reference[]; label: string }>();
    for (const r of c.references) {
      if (r.extract?.kind === 'combine') continue;   // computed from other targets after the groups ran (H3)
      const sp = r.spec ?? c.spec;
      const key = JSON.stringify(sp);
      const g = m.get(key) ?? { spec: sp, refs: [], label: typeof sp === 'string' ? sp : isSimOverride(sp) ? specLabel(sp) : r.spec ? `target spec of ${targetId(r)}` : 'case spec' };
      g.refs.push(r);
      m.set(key, g);
    }
    return [...m.values()];
  }

  async plan(lc: LoadedCase): Promise<{ runnable: boolean; reason: string; error?: boolean }> {
    const gs = this.groups(lc);
    const parts: Array<{ runnable: boolean; reason: string; error?: boolean }> = [];
    for (const g of gs) {
      const s = await this.select(lc, g.spec);
      parts.push('module' in s ? { runnable: true, reason: `run ${s.order ? `study '${s.studyId}' (${s.order.join(' -> ')})` : `'${s.module.type}'`} on ${hFactorsFor(lc.data!).length} level(s) in a worker` } : 'pending' in s ? { runnable: false, reason: s.pending } : { runnable: false, reason: s.error, error: true });
    }
    if (!gs.length) return { runnable: false, reason: 'no target runs on a spec (combine targets only)' };
    if (gs.length === 1) return parts[0]!;
    return { runnable: parts.some((p) => p.runnable), reason: parts.map((p, i) => `[${gs[i]!.label}] ${p.reason}`).join('; '), ...(parts.some((p) => p.error) ? { error: true } : {}) };
  }

  async observe(lc: LoadedCase, opts: ObserveOptions): Promise<CaseObservation> {
    const o = await this.observeGroups(lc, opts);
    const combos = lc.data!.references.filter((r) => r.extract?.kind === 'combine');
    if (!combos.length || o.kind !== 'observed') return o;
    if (!unitsApi) { const { rt } = await specRuntime(this.root, this.reg.specRegistry); unitsApi ??= rt?.units ?? null; }
    const ce = await importWorkspace<{ compileExpression?: Parameters<typeof setExpressionCompiler>[0] }>('@amp/core/expr', this.root);
    for (const r of combos) o.targets[targetId(r)] = combineTarget(r, lc.data!.references, o.targets, ce.mod?.compileExpression ?? null);
    return o;
  }

  private async observeGroups(lc: LoadedCase, opts: ObserveOptions): Promise<CaseObservation> {
    const gs = this.groups(lc);
    if (!gs.length) return { kind: 'pending', reason: 'no target runs on a spec (combine targets only)' };
    if (gs.length === 1) return this.observeGroup(lc, gs[0]!.spec, gs[0]!.refs, opts);
    // several specs: one worker run per spec; a group's pending / error / timeout applies to its targets only
    const targets: Record<string, TargetObservation | { pending: string } | { error: string } | { timeout: string }> = {};
    const levelRuns: Array<{ level: number; timing?: 'cold'; dof: number; meshHash: string; wall_ms: number; prepare_ms?: number; run_ms?: number; spec?: string; informative?: boolean }> = [];
    let run: Record<string, unknown> | null = null, speed: SpeedRecord | undefined, dim: number | undefined;
    let gateWall = 0, infoWall = 0;
    for (const g of gs) {
      const o = await this.observeGroup(lc, g.spec, g.refs, opts);
      if (o.kind === 'observed') {
        Object.assign(targets, o.targets);
        for (const l of o.levelRuns ?? []) levelRuns.push({ ...l, spec: g.label });
        gateWall += o.caseWallColdMs ?? 0; infoWall += o.informativeWallColdMs ?? 0;
        run ??= o.run as Record<string, unknown>;
        if (!speed && o.speed) speed = { ...o.speed, budget_note: [o.speed.budget_note, `warm repeats timed on ${g.label} (first gated spec group)`].filter(Boolean).join('; ') };
        dim ??= o.dim;
      } else {
        const v = o.kind === 'pending' ? { pending: `[${g.label}] ${o.reason}` } : o.kind === 'timeout' ? { timeout: `[${g.label}] ${o.reason}` } : { error: `[${g.label}] ${o.reason}` };
        for (const r of g.refs) targets[targetId(r)] = v;
      }
    }
    return { kind: 'observed', targets, run: run ?? { engine: 'none', note: 'no spec group ran' }, levelRuns, caseWallColdMs: gateWall, ...(infoWall ? { informativeWallColdMs: infoWall } : {}), ...(dim !== undefined ? { dim } : {}), ...(speed ? { speed } : {}) };
  }

  private async observeGroup(lc: LoadedCase, specRef: SpecRef, refs: Reference[], opts: ObserveOptions): Promise<CaseObservation> {
    const c = lc.data!;
    const s = await this.select(lc, specRef);
    if ('pending' in s) return { kind: 'pending', reason: s.pending };
    if ('error' in s) return { kind: 'error', reason: s.error };
    const factors = hFactorsFor(c);
    const targets: WorkerTarget[] = [];
    const pre: Record<string, { pending: string }> = {};
    // result vocabulary: the module's, or for a study of several physics the union over its physics, bare and `<pid>.`-prefixed
    const rn0 = this.reg.resultNames;
    const rn = !s.order ? rn0?.[s.module.type] : rn0 && s.types!.every((t) => rn0[t]) ? {
      fields: s.order.flatMap((id, i) => rn0[s.types![i]!]!.fields.flatMap((n) => [n, `${id}.${n}`])),
      scalars: s.order.flatMap((id, i) => rn0[s.types![i]!]!.scalars.flatMap((n) => [n, `${id}.${n}`])),
    } : undefined;
    const known = nameDeclared;
    for (const r of refs) {
      if (!r.metric_id && !r.extract?.name) { pre[targetId(r)] = { pending: 'no metric_id: targets are looked up by metric_id only' }; continue; }
      // B3: the metric must be one the module declares (RESULT_NAMES), else pending with the reason
      const kind = r.extract?.kind ?? 'scalar';
      if (rn && (kind === 'scalar' || kind === 'probe' || kind === 'field' || kind === 'reduce' || kind === 'resonance')) {
        // every engine name the target needs: the scalar (resonance: the per-step scalar), or each field (`fields` lists several)
        const sc = kind === 'scalar' || kind === 'resonance';
        const names = sc ? [r.extract?.name ?? r.metric_id!] : r.extract?.fields?.length ? r.extract.fields : [r.extract?.field ?? r.extract?.name ?? ''];
        const list = sc ? rn.scalars : rn.fields;
        const missing = names.filter((n) => !known(list, n));
        if (missing.length) { pre[targetId(r)] = { pending: `module '${s.module.type}' does not produce ${sc ? 'scalar' : 'field'}${missing.length > 1 ? 's' : ''} ${missing.map((n) => `'${n}'`).join(', ')} (declares: ${list.join(', ') || 'none'})` }; continue; }
      }
      const pts = r.extract?.kind === 'field' ? (r.extract.points ?? samplePoints(lc.expected, r.extract.samples_key)) : undefined;
      targets.push({ tid: targetId(r), ref: r, ...(pts ? { points: pts } : {}) });
    }
    // per-target levels: the group runs the union of its targets' levels (default all)
    const levelIdx = [...new Set(refs.flatMap((r) => r.levels ?? factors.map((_, i) => i)))].filter((i) => i < factors.length).sort((a, b) => a - b);
    // informative-only group (every target gate: false): never warm-timed, its cold time is reported apart
    const informative = refs.every((r) => r.gate === false);
    const speed = !!opts.speed && !informative;
    const timeoutMs = caseTimeoutMs(c, levelIdx.length, speed, this.opts);
    opts.log?.(`${c.id}: worker${informative ? ' (informative targets only)' : ''}, level(s) ${levelIdx.map((i) => i + 1).join(',')}, timeout ${(timeoutMs / 1000).toFixed(0)} s, heap cap ${this.opts.maxOldMb ?? 1536} MB`);
    const res = await runWorker({ root: this.root, caseData: c, spec: s.spec, physicsId: s.physicsId, ...(s.studyId ? { studyId: s.studyId } : {}), type: s.module.type, factors, levelIdx, speed, targets, timeoutMs }, timeoutMs, this.opts.maxOldMb ?? 1536);
    if (res.kind === 'timeout') { opts.log?.(`${c.id}: TIMEOUT after ${(timeoutMs / 1000).toFixed(1)} s, worker terminated`); return { kind: 'timeout', reason: `timeout after ${(timeoutMs / 1000).toFixed(1)} s (worker terminated)` }; }
    if (res.kind === 'error') { opts.log?.(`${c.id}: ${res.reason}`); return { kind: 'error', reason: res.reason }; }
    const w = res.result;
    // S4: run record of every level
    const rrProblems = w.levels.flatMap((l) => checkRunRecord(l.run, l.meshHash).map((p) => `level ${l.level + 1}: ${p}`));
    if (rrProblems.length) return { kind: 'error', reason: `run record invalid (A5/C5): ${rrProblems.slice(0, 4).join('; ')}` };
    // S1 (M2 audit): the dimension of the solved model, not the case label (levels carry h = hFactor anyway)
    const sdim = (s.spec as { geometry?: { dim?: unknown } }).geometry?.dim;
    const dim = typeof sdim === 'number' ? sdim : dimOf(c.dimension);
    return {
      kind: 'observed', targets: { ...pre, ...w.targets }, run: w.levels[w.levels.length - 1]!.run as Record<string, unknown>,
      levelRuns: w.levels.map((l) => ({ level: l.level, timing: 'cold' as const, dof: l.dof, meshHash: l.meshHash, wall_ms: l.wall_ms, prepare_ms: l.prepare_ms, run_ms: l.run_ms, ...(informative ? { informative: true } : {}) })),
      ...(informative ? { informativeWallColdMs: res.wall_ms } : { caseWallColdMs: res.wall_ms }),
      ...(dim !== undefined ? { dim } : {}), ...(w.speed ? { speed: w.speed } : {}),
    };
  }
}

function specLabel(s: SimOverride): string {
  const ps = Object.entries(s.params ?? {}).map(([k, v]) => `${k}=${v}`).join(',');
  return `${s.sim}${ps ? ` [${ps}]` : ''}${s.study ? ` study ${s.study}` : ''}`;
}

type TargetObs = TargetObservation | { pending: string } | { error: string } | { timeout: string };
/** H3: a target computed per mesh level from other targets' observed values (each in its own target unit, with that
 *  unit's dimension), so one target can span several specs. Levels are matched by hFactor. */
export function combineTarget(r: Reference, refs: Reference[], obs: Record<string, TargetObs>, compile: typeof compileExpr): TargetObs {
  const ex = r.extract!;
  if (!ex.expr || !ex.targets) return { error: "extract kind 'combine' needs expr and targets" };
  if (!compile) return { error: 'combine needs @amp/core/expr (not loaded)' };
  if (!unitsApi) return { error: 'combine needs the units API (@amp/spec)' };
  const parsed = (u: string) => { const c = unitCore(u); return unitsApi!.parseUnit(DIMLESS.has(c) ? '1' : c); };
  const inputs: Array<{ name: string; levels: LevelObservation[]; u: { dim: number[]; factor: number; offset: number } }> = [];
  for (const [name, tid] of Object.entries(ex.targets)) {
    const o = obs[tid];
    const src = refs.find((x) => targetId(x) === tid);
    if (!o || !src) return { pending: `combine input '${tid}' was not observed` };
    if ('pending' in o) return { pending: `combine input '${tid}': ${o.pending}` };
    if ('error' in o) return { error: `combine input '${tid}': ${o.error}` };
    if ('timeout' in o) return { timeout: `combine input '${tid}': ${o.timeout}` };
    try { inputs.push({ name, levels: o.levels, u: parsed(src.unit) }); } catch (e) { return { error: `combine input '${tid}' unit '${src.unit}': ${(e as Error).message}` }; }
  }
  let tu;
  try { tu = parsed(r.unit); } catch (e) { return { error: `target unit '${r.unit}': ${(e as Error).message}` }; }
  const levels: LevelObservation[] = [];
  for (const l0 of inputs[0]!.levels) {
    const row = inputs.map((inp) => inp.levels.find((l) => l.h === l0.h));
    if (row.some((l) => !l || typeof l.value !== 'number')) continue;
    const scope = new Map(inputs.map((inp, k) => [inp.name, { si: (row[k]!.value as number) * inp.u.factor + inp.u.offset, dim: inp.u.dim }]));
    let v: number;
    try {
      const c = compile(ex.expr, { resolve: (n: string) => { const x = scope.get(n) ?? BUILTIN_CONST.get(n); return x ? { kind: 'const', re: x.si, dim: x.dim } : null; } });
      if (!c.constant || c.constant.im !== 0) return { error: `combine expr "${ex.expr}" is not a real constant over its targets` };
      if (!unitsApi.dimEq(c.dim, tu.dim)) return { error: `combine expr has dimension [${c.dim.join(',')}], target unit '${r.unit}' has [${tu.dim.join(',')}]` };
      v = (c.constant.re - tu.offset) / tu.factor;
    } catch (e) { return { error: `combine expr "${ex.expr}": ${(e as Error).message}` }; }
    const dof = row.reduce((a, l) => a + (l!.dof ?? 0), 0);
    const wall = row.reduce((a, l) => a + (l!.wall_ms ?? 0), 0);
    levels.push({ value: v, ...(l0.h !== undefined ? { h: l0.h } : {}), ...(dof ? { dof } : {}), ...(wall ? { wall_ms: wall } : {}) });
  }
  if (!levels.length) return { pending: 'combine: no mesh level observed for every input target' };
  return { levels };
}

function samplePoints(expected: unknown, key: string | undefined): number[][] | undefined {
  if (!key) return undefined;
  let cur: unknown = expected;
  for (const part of key.split('.')) cur = cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[part] : undefined;
  const pts = (cur as { points?: unknown } | undefined)?.points;
  return Array.isArray(pts) ? (pts as number[][]) : undefined;
}

/** Run one case in a Worker. A hang, a busy loop or a never-settling promise ends as `timeout` or `error`. */
export function runWorker(data: Record<string, unknown>, timeoutMs: number, maxOldMb: number): Promise<{ kind: 'result'; result: WorkerResult; wall_ms: number } | { kind: 'timeout' } | { kind: 'error'; reason: string }> {
  const t0 = performance.now();
  return new Promise((resolve) => {
    let done = false;
    const finish = (v: Parameters<typeof resolve>[0]) => { if (!done) { done = true; clearTimeout(timer); resolve(v); } };
    const w = new Worker(new URL('./engine-worker.ts', import.meta.url), { workerData: data, resourceLimits: { maxOldGenerationSizeMb: maxOldMb } });
    const timer = setTimeout(() => { void w.terminate(); finish({ kind: 'timeout' }); }, timeoutMs);
    w.on('message', (m: WorkerResult | { ok: false; error: string }) => {
      finish(m.ok ? { kind: 'result', result: m, wall_ms: performance.now() - t0 } : { kind: 'error', reason: m.error });
      void w.terminate();
    });
    w.on('error', (e: Error & { code?: string }) => finish({ kind: 'error', reason: e.code === 'ERR_WORKER_OUT_OF_MEMORY' ? `out of memory (heap cap ${maxOldMb} MB)` : `worker error: ${e.message}` }));
    w.on('exit', (code) => finish({ kind: 'error', reason: `worker exited (code ${code}) without a result: a never-settling promise or an exit inside the module` }));
  });
}
