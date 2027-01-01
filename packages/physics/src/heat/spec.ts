// SPDX-License-Identifier: GPL-3.0-or-later
// Model entries of the heat physics beyond plain conduction (DevLog-074): settings, conditions, and their binding to the
// optional fields of HeatProblem.

import { covered } from '../common/parts.ts';
import { because } from '../common/missing.ts';
import * as z from 'zod';
import { classifyString, dimMatches, dimMismatchMessage, expressionRefs, field, quantity, resolveField, resolveParams, units, vector, type Registration, type Spec } from '@amp/spec';
import type { RunContext } from '@amp/spec/types';
import { compileExpression } from '@amp/core/expr';
import { nCells, cellMask, selectEntities } from '../common/mesh.ts';
import { bcsOf, cellProps, physicsNode, q as qty, qVec, specReadiness } from '../common/ctx.ts';
import { compileField, spaceOf, type FieldValue } from '../common/field.ts';
import { constantK, type ConductivityLaw, type HeatFlow, type KOfT } from './general.ts';
import type { HeatProblem, HeatResponse } from './index.ts';

const K_UNIT = 'W/(m*K)', ofT = 'a quantity, or an expression in the parameters and the local temperature T, such as "148[W/(m*K)]*(300[K]/T)^1.3"';
const curveOfT = (unit: string, what: string, title: string) => z.union([z.string().min(1).max(2000), z.strictObject({ value: z.union([z.number(), z.literal('N/A')]), unit: z.string() }), z.strictObject({ expr: z.string().min(1).max(2000), unit: z.string() })]).superRefine((v, ctx) => {
  const src = typeof v === 'string' ? (classifyString(v).kind === 'expr' ? v : null) : 'expr' in v ? v.expr : null;
  if (src === null) return;
  try { const bad = expressionRefs(src).filter((n) => ['x', 'y', 'z', 'r', 't'].includes(n)); if (bad.length) ctx.addIssue({ code: 'custom', message: `'${bad[0]}' is not available here: a ${what} depends on parameters and on the temperature T` }); }
  catch (e) { ctx.addIssue({ code: 'custom', message: (e as Error).message }); }
}).meta({ description: `${title}: ${unit}` });
const kOfT = curveOfT(ofT, 'conductivity', 'Conductivity'), cpOfT = curveOfT('a quantity, or an expression in the parameters and the local temperature T, such as "3[J/(kg*K)]*(T/1[K])^3"', 'heat capacity', 'Heat capacity');
const sel = z.array(z.string()).min(1), dir = z.array(z.number()).length(3);

/** Optional settings of the heat physics. */
export const HEAT_SETTINGS = {
  order: z.union([z.literal(1), z.literal(2)]).optional().meta({ description: 'element degree, 2 by default; 1 only in a model whose one physics is heat' }),
  conductivityOfT: z.boolean().optional().meta({ description: 'read the library conductivity at the local temperature instead of one temperature per material; a k override stays as given' }),
  conductivity: z.array(z.strictObject({
    select: sel,
    k: kOfT.optional().meta({ description: `one conductivity for all directions: ${ofT}` }),
    along: z.array(kOfT).min(2).max(3).optional().meta({ description: 'conductivity along each axis: x, y (2D), r, z (axisymmetric), x, y, z (3D), each a quantity or an expression in T' }),
    rotation: quantity('1').optional().meta({ description: 'turns the axes of `along` counterclockwise about the normal of the section, in 3D about z (angle with unit, e.g. "30 deg")' }),
    axes: z.array(dir).length(2).optional().meta({ description: '3D: directions of the first two axes of `along`; the third is normal to both' }),
    axis: dir.optional().meta({ description: 'direction (x, y, z) of the special axis of a material whose k is given as perp and par' }),
  })).min(1).optional().meta({ description: 'conductivity per domain; stands in place of the material value' }),
  heatCapacityOfT: z.boolean().optional().meta({ description: 'read the library heat capacity cp at the local temperature instead of one temperature per material; a cp override stays as given. Time study: the stored heat is the integral of cp over the temperature; frequency study: cp at the mean temperature; a stationary study does not use cp' }),
  heatCapacity: z.array(z.strictObject({ select: sel, cp: cpOfT })).min(1).optional().meta({ description: 'heat capacity cp per domain, a value or an expression in the local temperature T; stands in place of the material value. The density stays that of the material' }),
  balance: z.boolean().optional().meta({ description: 'report the power into the body by path (P_source, P_flux, P_convection, P_radiation, P_exchange, P_flow, P_fixed, P_stored; with several fixed temperatures also P_fixed_<condition>), over a time study also the energy (E_in, E_stored), and what does not close (P_error, E_error)' }),
  response: z.array(z.strictObject({
    id: z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/), select: sel, take: z.enum(['mean', 'max', 'min']).optional(),
    fractions: z.array(z.number().gt(0).lt(1)).min(1).optional().meta({ description: 'time to reach these fractions of the change; 0.1 and 0.9 also give rise_<id>. With growing steps set dtMax: without it the steps near the level can be so long that the time comes out late or early' }),
    final: z.enum(['last', 'steady']).optional().meta({ description: 'end value of the change: last value of the run, or the stationary solution' }),
    T: z.array(quantity('K', { ge: 0 })).min(1).optional().meta({ description: 'time to reach these temperatures' }),
  }).superRefine((v, ctx) => {
    if (!v.fractions && !v.T) ctx.addIssue({ code: 'custom', message: 'state fractions or T' });
    if (v.fractions && !v.final) ctx.addIssue({ code: 'custom', message: "fractions need final: 'last' or 'steady'" });
    if (new Set(v.select.map((s) => s.slice(0, 4))).size !== 1 || !/^(dom|bnd):/.test(v.select[0]!)) ctx.addIssue({ code: 'custom', message: 'select domains or boundaries, not both' });
  })).min(1).superRefine((list, ctx) => {
    list.forEach((v, k) => { const j = list.findIndex((x) => x.id === v.id); if (j < k) ctx.addIssue({ code: 'custom', path: [k, 'id'], message: `duplicate id '${v.id}': used by response ${j + 1} and by response ${k + 1}` }); });
  }).optional().meta({ description: 'time study: follow a temperature through every step and give the time at which it reaches a level' }),
};

const own = { owner: '@amp/physics', for: ['heat'] } as const;
/** Sinusoidal part of a condition, read by the frequency study (harmonic.ts). `unit`: that of the value it belongs to. */
const sine = (unit: string, of: string) => ({
  amplitude: field(unit, { vars: 'space' }).optional().meta({ description: `frequency study: peak amplitude of a sinusoidal change of ${of} about its value, which is then the mean${unit === 'K' ? ' (a difference in K)' : ''}` }),
  phase: quantity('1').optional().meta({ description: 'phase of the amplitude against cos(2 pi f t), angle with unit, e.g. "90 deg"; default 0' }),
});
const sineCheck = (n: { settings?: unknown }): Array<{ path: Array<string | number>; message: string }> => {
  const s = (n.settings ?? {}) as { amplitude?: unknown; phase?: unknown };
  if (s.phase !== undefined && s.amplitude === undefined) return [{ path: ['settings', 'phase'], message: 'phase belongs to amplitude: state the amplitude as well' }];
  return s.amplitude !== undefined && /deg[CF]|\u00b0[CF]/.test(JSON.stringify(s.amplitude)) ? [{ path: ['settings', 'amplitude'], message: 'an amplitude is a temperature difference: give it in K, not in degC or degF' }] : [];
};
export const HEAT_CONDITIONS: Registration[] = [
  { kind: 'bc', type: 'temperature', ...own, select: ['bnd', 'pnt'], description: 'Given temperature', settings: z.strictObject({ T: field('K', { bounds: { ge: 0 } }), ...sine('K', 'T') }), check: sineCheck },
  { kind: 'bc', type: 'heat-flux', ...own, select: ['bnd'], description: 'Inward heat flux', settings: z.strictObject({ q: field('W/m^2'), ...sine('W/m^2', 'q') }), check: sineCheck },
  { kind: 'bc', type: 'convection', ...own, select: ['bnd'], description: 'q = h (T_ext - T)', settings: z.strictObject({ h: field('W/(m^2*K)', { bounds: { ge: 0 } }), T_ext: field('K', { bounds: { ge: 0 } }), ...sine('K', 'T_ext') }), check: sineCheck },
  { kind: 'bc', type: 'heat-source', ...own, select: ['dom'], settings: z.strictObject({ Q: field('W/m^3'), ...sine('W/m^3', 'Q') }), check: sineCheck },
  { kind: 'bc', type: 'heat-exchange', ...own, select: ['dom'], description: 'Heat exchange per volume h (T_ext - T); the same term as a first-order reaction', settings: z.strictObject({ h: quantity('W/(m^3*K)', { ge: 0 }), T_ext: field('K', { bounds: { ge: 0 } }) }) },
  { kind: 'bc', type: 'flow', ...own, select: ['dom'], description: 'The domain moves with velocity u and carries heat (rho cp u . grad T); u must conserve mass. An outlet needs no condition',
    settings: z.strictObject({ u: vector('m/s', undefined, undefined, 'space').meta({ description: 'velocity: x, y (2D), r, z (axisymmetric), x, y, z (3D)' }), stabilization: z.enum(['auto', 'off']).optional().meta({ description: 'auto (default): streamline-upwind term in cells that are too coarse for the flow' }) }) },
  { kind: 'bc', type: 'inlet', ...own, select: ['bnd'], description: 'The flow enters with temperature T; heat conducted back is carried in again', settings: z.strictObject({ T: field('K', { bounds: { ge: 0 } }) }) },
];
export const HEAT_SCALARS = [...['source', 'flux', 'convection', 'radiation', 'exchange', 'flow', 'fixed', 'stored', 'error'].map((x) => `P_${x}`), 'P_fixed_<b>', 'E_in', 'E_stored', 'E_error', 'start_<r>', 'final_<r>', 'rise_<r>', 'time_<r>_<k>',
  'T_mean_max', 'T_mean_min', ...['freq', 'T_abs_max', 'cellsPerDepth'].flatMap((x) => [x, `${x}_<s>`])];

interface Entry { select: string[]; k?: unknown; along?: unknown[]; rotation?: unknown; axes?: number[][]; axis?: number[] }
interface Settings { order?: 1 | 2; conductivityOfT?: boolean; conductivity?: Entry[]; heatCapacityOfT?: boolean; heatCapacity?: Array<{ select: string[]; cp: unknown }>; balance?: boolean; response?: Array<{ id: string; select: string[]; take?: 'mean' | 'max' | 'min'; fractions?: number[]; final?: 'last' | 'steady'; T?: unknown[] }> }
const settingsOf = (spec: Spec, id: string): Settings => ((physicsNode(spec, id) as { settings?: Settings }).settings ?? {});

/** cp as a function of T from a setting. */
export function heatCapacityOf(spec: Spec, v: unknown, what: string): KOfT {
  const c = conductivityOf(spec, v, what, 'J/(kg*K)');
  if (c.constant && !(c.value(0) > 0)) throw new Error(`${what}: the heat capacity must be positive`);
  return c;
}
/** k (or another property, by its unit) as a function of T from a setting. */
export function conductivityOf(spec: Spec, v: unknown, what: string, unit = K_UNIT): KOfT {
  const scope = resolveParams(spec.params ?? {}).scope;
  const src = v && typeof v === 'object' && 'expr' in v ? (v as { expr: string }).expr : typeof v === 'string' && classifyString(v).kind === 'expr' ? v : null;
  const uses = src !== null && expressionRefs(src).includes('T');
  if (uses && scope.has('T')) throw new Error(`${what}: a parameter is named T, so the local temperature cannot be used here. Rename the parameter`);
  const dimK = units.parseUnit('K').dim, r = resolveField(v, scope, uses ? new Map([['T', dimK]]) : new Map());
  if (r.na) throw new Error(`${what} is N/A`);
  if (!dimMatches(r.dim, unit)) throw new Error(`${what}: ${dimMismatchMessage(r.dim, unit)}`);
  if (r.si !== null) { if (!(r.si >= 0)) throw new Error(`${what}: the ${unit === K_UNIT ? 'conductivity' : 'value'} must not be negative`); return constantK(r.si, what); }
  const u = units.parseUnit(typeof v === 'object' ? (v as { unit: string }).unit : '1');
  const c = compileExpression(src!, { resolve: (name: string) => { const p = scope.get(name); return p ? { kind: 'const', re: p.si, dim: p.dim } : name === 'T' ? { kind: 'field', key: 'T', dim: dimK, complex: false, continuous: true } : null; } });
  const buf = { re: new Float64Array(1), im: null }, ctx = { n: 1, get: () => buf };
  const value = (T: number): number => { buf.re[0] = T; return (c.run(ctx) as { re: Float64Array }).re[0]! * u.factor; };
  // one run of the expression for T, T + h and T - h of all points
  const many = (T: Float64Array, v: Float64Array, s: Float64Array): void => {
    const n = T.length, t = new Float64Array(3 * n), step = (x: number): number => 1e-5 * Math.max(Math.abs(x), 1);
    for (let i = 0; i < n; i++) { const h = step(T[i]!); t[i] = T[i]!; t[n + i] = T[i]! + h; t[2 * n + i] = T[i]! - h; }
    const y = (c.run({ n: 3 * n, get: () => ({ re: t, im: null }) }) as { re: Float64Array }).re;
    for (let i = 0; i < n; i++) { v[i] = y[i]! * u.factor; s[i] = (y[n + i]! * u.factor - y[2 * n + i]! * u.factor) / (2 * step(T[i]!)); }
  };
  return { value, slope: (T) => { const h = 1e-5 * Math.max(Math.abs(T), 1); return (value(T + h) - value(T - h)) / (2 * h); }, many, label: what };
}

const unit = (v: readonly number[], what: string): number[] => { const l = Math.hypot(...v); if (!(l > 0) || !Number.isFinite(l)) throw new Error(`${what}: not a direction`); return v.map((x) => x / l); };

function lawOf(spec: Spec, e: Entry, at: string, dim: number, axisym: boolean, tensor: (what: string) => { perp: KOfT; par: KOfT }): ConductivityLaw {
  const n = [e.k, e.along, e.axis].filter((v) => v !== undefined).length;
  if (n !== 1) throw new Error(`${at}: state exactly one of k, along, axis`);
  if ((e.rotation !== undefined || e.axes) && !e.along) throw new Error(`${at}: rotation and axes belong to along`);
  if (e.k !== undefined) return { k: [conductivityOf(spec, e.k, `${at}.k`)] };
  if (e.along) {
    if (e.along.length !== dim) throw new Error(`${at}.along: ${dim} values expected (${dim === 3 ? 'x, y, z' : axisym ? 'r, z' : 'x, y'}), got ${e.along.length}`);
    const k = e.along.map((v, i) => conductivityOf(spec, v, `${at}.along[${i}]`));
    if (e.axes) {
      if (dim !== 3 || e.rotation !== undefined) throw new Error(`${at}.axes: only in 3D and without rotation`);
      const a = unit(e.axes[0]!, `${at}.axes`), b = unit(e.axes[1]!, `${at}.axes`);
      if (Math.abs(a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!) > 1e-9) throw new Error(`${at}.axes: the two axes are not at a right angle`);
      return { k, axes: Float64Array.from([...a, ...b, a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]) };
    }
    if (e.rotation === undefined) return { k };
    const w = qty(spec, e.rotation, `${at}.rotation`), c = Math.cos(w), s = Math.sin(w);
    return { k, axes: Float64Array.from(dim === 2 ? [c, s, -s, c] : [c, s, 0, -s, c, 0, 0, 0, 1]) };
  }
  // uniaxial: perp I + (par - perp) a a^T. In a section only the part in the plane matters, since T is constant along
  // its normal (axisymmetric: the axis must be z, or the body is not axisymmetric)
  const a = unit(e.axis!, `${at}.axis`), { perp, par } = tensor(at);
  if (dim === 3) {
    const h = Math.abs(a[0]!) < 0.9 ? [1, 0, 0] : [0, 1, 0], b = unit([a[1]! * h[2]! - a[2]! * h[1]!, a[2]! * h[0]! - a[0]! * h[2]!, a[0]! * h[1]! - a[1]! * h[0]!], at);
    return { k: [par, perp, perp], axes: Float64Array.from([...a, ...b, a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!]) };
  }
  if (axisym) { if (Math.abs(Math.abs(a[2]!) - 1) > 1e-9) throw new Error(`${at}.axis: in an axisymmetric model the special axis of the material must be [0, 0, 1], the axis of the body`); return { k: [perp, par] }; }
  const s2 = a[0]! ** 2 + a[1]! ** 2;
  if (s2 < 1e-18) return { k: [perp] };
  const along: KOfT = s2 > 1 - 1e-15 ? par : { value: (T) => perp.value(T) + (par.value(T) - perp.value(T)) * s2, slope: (T) => perp.slope(T) + (par.slope(T) - perp.slope(T)) * s2, label: par.label,
    ...(perp.constant && par.constant ? { constant: true } : {}), ...(perp.range || par.range ? { range: [Math.max(perp.range?.[0] ?? 0, par.range?.[0] ?? 0), Math.min(perp.range?.[1] ?? Infinity, par.range?.[1] ?? Infinity)] as [number, number] } : {}) };
  const l = Math.sqrt(s2), c = a[0]! / l, s = a[1]! / l;
  return { k: [along, perp], axes: Float64Array.from([c, s, -s, c]) };
}

export type HeatExtrasContext = RunContext & { /** k(T) of library materials, bound by prepareRun (library.ts) */ conductivityOfT?: Record<string, Record<string, KOfT>>; /** cp(T), the same way */ heatCapacityOfT?: Record<string, Record<string, KOfT>> };
type Fields = Pick<HeatProblem, 'conductivity' | 'capacity' | 'exchange' | 'flow' | 'balance' | 'response'>;

/** Optional fields of the problem and the material values that remain to be read; null when the model uses none. */
export function heatExtras(ctx: HeatExtrasContext): { fields: Fields; props(transient: boolean): ReturnType<typeof cellProps> } | null {
  const spec = ctx.spec as Spec, m = ctx.mesh, id = ctx.physicsId, s = settingsOf(spec, id), sp = spaceOf(m), nc = nCells(m);
  const bcs = bcsOf(spec, id), extra = bcs.filter((b) => b.type === 'flow' || b.type === 'heat-exchange');
  if (!s.conductivity && !s.conductivityOfT && !s.heatCapacity && !s.heatCapacityOfT && !s.balance && !s.response && !extra.length) return null;
  const fields: Fields = {}, cell = new Int32Array(nc).fill(-1), laws: ConductivityLaw[] = [], byDomain = new Map<number, number>();
  const mats = spec.materials ?? [], matOf = (d: number) => mats.find((q) => selectEntities(m.entities, 'domains', q.select).includes(d));
  const name = (d: number): string => m.entities.domains[d]!.id, mine = new Set(selectEntities(m.entities, 'domains', physicsNode(spec, id).select));
  (s.conductivity ?? []).forEach((e, i) => {
    const at = `${id}.conductivity[${i}]`, doms = selectEntities(m.entities, 'domains', e.select);
    const groups = new Map<string, number>();   // `axis` reads the material of each domain
    for (const d of doms) {
      if (!mine.has(d)) throw new Error(`${at}: ${name(d)} is not part of the heat physics`);
      if (byDomain.has(d)) throw new Error(`${at}: ${name(d)} already has a conductivity in this list`);
      const mat = matOf(d)?.id ?? '', key = e.axis ? mat : '';
      let l = groups.get(key);
      if (l === undefined) {
        l = laws.length; groups.set(key, l);
        laws.push(lawOf(spec, e, at, m.dim, !!m.axisym, () => {
          const lib = ctx.conductivityOfT?.[mat], rec = ctx.materials[mat] ?? {};
          const get = (c: 'perp' | 'par'): KOfT => { const v = rec[`k.${c}`]; if (s.conductivityOfT && lib?.[c]) return lib[c]!; if (typeof v !== 'number') throw new Error(`${at}.axis: material '${mat}' does not give k as perp and par; use along instead`); return constantK(v, `k (${c}) of ${mat}`); };
          return { perp: get('perp'), par: get('par') };
        }));
      }
      byDomain.set(d, l);
    }
  });
  if (s.conductivityOfT) for (const d of mine) {
    const mat = matOf(d)?.id, k = mat !== undefined ? ctx.conductivityOfT?.[mat]?.[''] : undefined;
    if (byDomain.has(d) || !k) continue;
    let l = laws.findIndex((q) => q.k.length === 1 && q.k[0] === k); if (l < 0) l = laws.push({ k: [k] }) - 1;
    byDomain.set(d, l);
  }
  if (laws.length) { for (let c = 0; c < nc; c++) cell[c] = byDomain.get(m.cells.domain[c]!) ?? -1; fields.conductivity = { cell, laws }; }
  // heat capacity: a curve per domain, or a constant in place of the material value
  const cps = new Map<number, KOfT>();
  (s.heatCapacity ?? []).forEach((e, i) => {
    const at = `${id}.heatCapacity[${i}]`, c = heatCapacityOf(spec, e.cp, `${at}.cp`);
    for (const d of selectEntities(m.entities, 'domains', e.select)) {
      if (!mine.has(d)) throw new Error(`${at}: ${name(d)} is not part of the heat physics`);
      if (cps.has(d)) throw new Error(`${at}: ${name(d)} already has a heat capacity in this list`);
      cps.set(d, c);
    }
  });
  if (s.heatCapacityOfT) for (const d of mine) { const mat = matOf(d)?.id, c = mat !== undefined ? ctx.heatCapacityOfT?.[mat]?.[''] : undefined; if (c && !cps.has(d)) cps.set(d, c); }
  const f = (v: unknown, what: string, vars: 'space' | 'spacetime'): FieldValue => compileField(spec, v, sp, what, vars);
  for (const b of extra) {
    const st = b.settings ?? {}, mask = cellMask(m, b.select);
    if (b.type === 'heat-exchange') { (fields.exchange ??= []).push({ mask, h: qty(spec, st.h, `${b.id}.h`), T_ext: f(st.T_ext, `${b.id}.T_ext`, 'spacetime') }); continue; }
    const v = st.u, comp: FieldValue[] = Array.isArray(v) ? v.map((q, i) => f(q, `${b.id}.u[${i}]`, 'space')) : qVec(spec, v, `${b.id}.u`);
    if (comp.length !== m.dim) throw new Error(`${b.id}.u: ${m.dim} components expected, got ${comp.length}`);
    for (const o of fields.flow ?? []) for (let c = 0; c < nc; c++) if (o.mask[c] && mask[c]) throw new Error(`${b.id}: a domain has two flow conditions`);
    const flow: HeatFlow = { mask, u: (x, out) => { for (let d = 0; d < comp.length; d++) { const q = comp[d]!; out[d] = typeof q === 'number' ? q : q(x, 0); } }, ...(st.stabilization === 'off' ? { stabilize: false } : {}) };
    (fields.flow ??= []).push(flow);
  }
  if (fields.flow && (ctx.study.settings as { solver?: string } | undefined)?.solver === 'amg-pcg') throw new Error(`study '${ctx.study.id}': the iterative solver amg-pcg needs a symmetric matrix, which a flow does not give. Remove the solver setting`);
  if (s.balance) fields.balance = true;
  if (s.response) fields.response = s.response.map((r): HeatResponse => ({ id: r.id, ...(r.select[0]!.startsWith('dom:') ? { domains: r.select } : { boundaries: r.select }), take: r.take ?? 'mean',
    ...(r.fractions ? { fractions: r.fractions } : {}), ...(r.final ? { final: r.final } : {}), ...(r.T ? { levels: r.T.map((v, i) => qty(spec, v, `response.${r.id}.T[${i}]`)) } : {}) }));
  // cp of the cells: constants into values.cp, curves into fields.capacity (values.cp is then 0)
  const capacity = (mask: Uint8Array, values: Record<string, Float64Array>): void => {
    const cp = values.cp = new Float64Array(nc).fill(NaN), at = new Map<number, number>(), of = new Map<number, number>(), list: NonNullable<Fields['capacity']>['laws'] = [];
    for (let c = 0; c < nc; c++) {
      if (!mask[c]) continue;
      const d = m.cells.domain[c]!, curve = cps.get(d);
      if (!at.has(d)) {
        const mat = matOf(d)!, v = ctx.materials[mat.id]?.cp;
        if (curve && !curve.constant) { at.set(d, 0); of.set(d, list.push({ cp: curve, rho: values.rho![c]! }) - 1); }
        else if (curve) at.set(d, curve.value(0));
        else if (typeof v === 'number' && Number.isFinite(v)) at.set(d, v);
        else throw new Error(`material '${mat.id}' has no value for 'cp'${because(ctx, mat.id, 'cp')}`);
      }
      cp[c] = at.get(d)!;
    }
    if (list.length) fields.capacity = { cell: Int32Array.from(m.cells.domain, (d, c) => (mask[c] ? of.get(d) ?? -1 : -1)), laws: list };
  };
  return { fields, props: (transient) => {
    const heat = transient || !!fields.flow, need = heat ? (cps.size ? ['rho'] : ['rho', 'cp']) : [], { mask, values } = cellProps(ctx, need);
    if (heat && cps.size) capacity(mask, values);
    const k = new Float64Array(nc).fill(NaN), at = new Map<number, number>();
    for (const d of mine) {
      if (byDomain.has(d)) continue;
      const mat = matOf(d); if (!mat) continue;   // cellProps has reported it
      const rec = ctx.materials[mat.id] ?? {}, v = rec.k;
      if (typeof v !== 'number' && Object.keys(rec).some((q) => q.startsWith('k.'))) throw new Error(`material '${mat.id}' conducts differently along its special axis: state the direction of that axis in ${name(d)} with settings.conductivity: [{select: [${name(d)}], axis: [x, y, z]}]`);
      if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`material '${mat.id}' has no value for 'k'${because(ctx, mat.id, 'k')}`);
      at.set(d, v);
    }
    for (let c = 0; c < nc; c++) if (mask[c] && cell[c]! < 0) k[c] = at.get(m.cells.domain[c]!)!;
    return { mask, values: { ...values, k } };
  } };
}

/** Readiness: expressions that do not compile, and materials without k that no entry of `conductivity` covers. */
export function heatReasons(spec: Spec, id: string): string[] {
  const s = settingsOf(spec, id), out: string[] = [], given = (s.conductivity ?? []).filter((e) => !e.axis).flatMap((e) => e.select), mine = physicsNode(spec, id).select ?? [];
  const free = { ...spec, materials: (spec.materials ?? []).filter((m) => !covered(spec, m.select, given, mine)) } as Spec;
  out.push(...specReadiness(free, id, { props: ['k'] }).filter((r) => r.startsWith('materials.')));
  if (s.order === 1 && (spec.physics ?? []).length > 1) out.push(`${id}.order: linear elements are only available when heat is the one physics of the model; the mesh is shared`);
  (s.conductivity ?? []).forEach((e, i) => { for (const [k, v] of [['k', e.k], ...(e.along ?? []).map((q, j) => [`along[${j}]`, q])] as Array<[string, unknown]>) if (v !== undefined) { try { conductivityOf(spec, v, `${id}.conductivity[${i}].${k}`); } catch (x) { out.push((x as Error).message); } } });
  (s.heatCapacity ?? []).forEach((e, i) => { try { heatCapacityOf(spec, e.cp, `${id}.heatCapacity[${i}].cp`); } catch (x) { out.push((x as Error).message); } });
  return out;
}
