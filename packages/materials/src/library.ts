// SPDX-License-Identifier: GPL-3.0-or-later
// Materials library: property evaluation at temperature / wavelength / frequency, conversion to SI, tensors
// (DevLog-013 s.1.2). Values come only from validated amp-material/0 documents; nothing is defaulted here.
// The one derivation rule: sigma = 1 / rho_e when a material gives rho_e and no sigma (stated in the result).

import type { MaterialDoc, Leaf, AltLeaf, Table, Fit, Component, Uncertainty, Conditions, Valid } from './schema.ts';
import { PROPERTY_BY_NAME, tensorMatrix, type Symmetry } from './properties.ts';
import { FORMULAS } from './formulas.ts';
import { parseUnit, toSI, fromSI, parseQuantity } from './units.ts';
import { MaterialNAError, MaterialRangeError, inRange } from './errors.ts';
import { resolveModel, modelNA, type MaterialModel, type ModelOptions } from './models.ts';
import type { ModelKind } from './laws.ts';
import { FRESH } from '@amp/spec/fresh';

export { MaterialNAError, MaterialRangeError } from './errors.ts';

export interface EvalOptions {
  /** Temperature in K. */
  T?: number;
  /** Vacuum wavelength in m. */
  lambda?: number;
  /** Frequency in Hz. */
  f?: number;
  /** Return one tensor component as a scalar (e.g. 'C11', 'perp', 'r33'). */
  component?: string;
  /** Use a named alternative instead of the default leaf. */
  alternative?: string;
  /** Evaluate tables / fits outside their valid range (linear extrapolation for tables); flagged in the result. */
  extrapolate?: boolean;
}

export interface PropertyValue {
  material: string;
  property: string;
  /** SI value in `unit`: a number, or the independent tensor components. */
  value: number | Record<string, number>;
  /** SI reference unit of the property. */
  unit: string;
  symmetry?: Symmetry;
  /** Full tensor (Voigt 6x6 for C, 3x3 for uniaxial, 6x3 for trigonal-3m r). */
  matrix?: number[][];
  /** Citation(s) of the source(s) with DOI / URL, joined by '; '. */
  source: string;
  sourceKeys: string[];
  basis: string;
  locator: string;
  accessed: string;
  conditions?: Conditions;
  uncertainty?: Uncertainty;
  alternative?: string;
  derived?: string;
  analogOf?: string;
  cteKind?: 'instantaneous' | 'secant' | 'unstated';
  /** Reference temperature of a secant CTE, K. */
  T_ref?: number;
  extrapolated?: boolean;
  /** Set above the temperature range of the leaf, where a second source continues it (`above_T`): how, and its note. */
  combined?: { from: number; unit: string; note: string };
  /** Validity range of the leaf as stored (per variable {unit, range} or {na}). */
  valid?: Valid;
  /** Uncertainty converted to SI (abs and range in `unit`; rel unchanged), when the stored one has numbers. */
  uncertaintySI?: { abs?: number; rel?: number; range?: [number, number] };
  /** Refractive-index data: medium of the source (air: converted here to vacuum wavelength and n relative to vacuum). */
  nMedium?: 'air' | 'vacuum' | 'unstated';
  /** Index of air used for the conversion (air.n at the query wavelength). */
  airIndex?: number;
}

const VAR_SI: Record<string, keyof EvalOptions> = { T: 'T', lambda: 'lambda', f: 'f' };

interface Ctx { mat: string; prop: string; opts: EvalOptions; extrapolated: boolean }

function query(ctx: Ctx, v: string): number {
  const q = ctx.opts[VAR_SI[v] as 'T' | 'lambda' | 'f'];
  if (typeof q !== 'number' || !Number.isFinite(q)) throw new Error(`${ctx.mat}.${ctx.prop} depends on ${v}: pass {${v}} in SI (${v === 'T' ? 'K' : v === 'lambda' ? 'm' : 'Hz'})`);
  return q;
}

function checkValid(ctx: Ctx, v: Valid | undefined): void {
  if (!v) return;
  for (const k of ['T', 'lambda', 'f'] as const) {
    const e = v[k];
    const q = ctx.opts[k];
    if (!e || !('unit' in e) || typeof q !== 'number') continue;
    const x = fromSI(q, parseUnit(e.unit));
    if (!inRange(x, e.range[0], e.range[1])) {
      if (!ctx.opts.extrapolate) throw new MaterialRangeError(`${ctx.mat}.${ctx.prop}: ${k} = ${x} ${e.unit} outside the stated validity [${e.range[0]}, ${e.range[1]}] ${e.unit}${v.note ? ` (${v.note})` : ''}; pass {extrapolate: true} to use it anyway`);
      ctx.extrapolated = true;
    }
  }
}

function evalTable(ctx: Ctx, t: Table): number {
  const x = fromSI(query(ctx, t.x), parseUnit(t.x_unit));
  const xs = t.xs, ys = t.ys, n = xs.length;
  const lo = xs[0] as number, hi = xs[n - 1] as number;
  if (!inRange(x, lo, hi)) {
    if (!ctx.opts.extrapolate) throw new MaterialRangeError(`${ctx.mat}.${ctx.prop}: ${t.x} = ${x} ${t.x_unit} outside the table range [${lo}, ${hi}] ${t.x_unit}`);
    ctx.extrapolated = true;
  }
  if (t.interp === 'nodes') {
    const j = xs.findIndex((xi) => Math.abs(xi - x) <= 1e-9 * Math.max(Math.abs(xi), 1e-300));
    if (j < 0) throw new MaterialRangeError(`${ctx.mat}.${ctx.prop}: table holds values only at ${t.x} = ${xs.join(', ')} ${t.x_unit} (scattered data, not interpolated); got ${x}`);
    return ys[j] as number;
  }
  let i = 0;
  while (i < n - 2 && x > (xs[i + 1] as number)) i++;
  const x0 = xs[i] as number, x1 = xs[i + 1] as number, y0 = ys[i] as number, y1 = ys[i + 1] as number;
  if (t.interp === 'loglog') {
    const s = (Math.log(x) - Math.log(x0)) / (Math.log(x1) - Math.log(x0));
    return Math.exp(Math.log(y0) + s * (Math.log(y1) - Math.log(y0)));
  }
  return y0 + (x - x0) / (x1 - x0) * (y1 - y0);
}

function evalFit(ctx: Ctx, f: Fit): number {
  const fm = FORMULAS[f.formula];
  if (!fm) throw new Error(`unknown formula ${f.formula}`);
  const x: Record<string, number> = {};
  for (const v of f.vars) {
    const xv = fromSI(query(ctx, v.name), parseUnit(v.unit));
    if (!inRange(xv, v.range[0], v.range[1])) {
      if (!ctx.opts.extrapolate) throw new MaterialRangeError(`${ctx.mat}.${ctx.prop}: ${v.name} = ${xv} ${v.unit} outside the fit range [${v.range[0]}, ${v.range[1]}] ${v.unit}`);
      ctx.extrapolated = true;
    }
    x[v.name] = xv;
  }
  return fm.evaluate(x, f.coeffs);
}

/** Evaluate a value form to SI (number), using the leaf unit. */
function evalForm(ctx: Ctx, l: { value?: number | 'N/A'; table?: Table; fit?: Fit }, unit: string, missing: string | undefined): number {
  const u = parseUnit(unit);
  if (l.value === 'N/A') throw new MaterialNAError(ctx.mat, ctx.prop, missing ?? 'N/A');
  if (typeof l.value === 'number') return toSI(l.value, u);
  if (l.table) return toSI(evalTable(ctx, l.table), u);
  if (l.fit) return toSI(evalFit(ctx, l.fit), u);
  throw new Error(`${ctx.mat}.${ctx.prop}: no value form`);
}

function evalComponent(ctx: Ctx, c: Component, unit: string, missing: string | undefined): number {
  if (c === 'N/A') throw new MaterialNAError(ctx.mat, ctx.prop, missing ?? 'tensor component N/A');
  if (typeof c === 'number') return toSI(c, parseUnit(unit));
  return evalForm(ctx, c, unit, missing);
}

export interface Library {
  ids(): string[];
  get(id: string): MaterialDoc | undefined;
  getProperty(materialId: string, prop: string, opts?: EvalOptions): PropertyValue;
  /** Coefficient set of the `models` block with its evaluation (SI in, SI out); throws when it is absent or N/A. */
  getModel(materialId: string, kind: ModelKind, opts?: ModelOptions): MaterialModel;
  /** Properties stored as N/A (and N/A tensor components), with their `missing` text. */
  listNA(): Array<{ material: string; property: string; missing: string }>;
}

/** Strip a spec reference "materials/<id>" to the id. */
export const materialIdFromRef = (ref: string): string => ref.replace(/^materials\//, '');

export function createLibrary(docs: readonly MaterialDoc[]): Library {
  const byId = new Map<string, MaterialDoc>();
  for (const d of docs) {
    if (byId.has(d.id)) throw new Error(`duplicate material id '${d.id}'`);
    byId.set(d.id, d);
  }

  function citation(d: MaterialDoc, keys: string[]): string {
    return keys.map((k) => {
      const s = d.sources[k];
      if (!s) return k;
      return [s.citation, s.doi ? `doi:${s.doi}` : s.url].filter(Boolean).join(', ');
    }).join('; ');
  }

  function evalLeaf(d: MaterialDoc, prop: string, l: Leaf | AltLeaf, opts: EvalOptions, alt?: string): PropertyValue {
    const def = PROPERTY_BY_NAME.get(prop);
    if (!def) throw new Error(`unknown property '${prop}'`);
    let airIndex: number | undefined;
    let o = opts;
    let airExtrapolated = false;
    if (l.n_medium === 'air' && typeof opts.lambda === 'number') {
      // Source data are in air: lambda_air = lambda_vacuum / n_air; n relative to vacuum = n_rel_air x n_air.
      if (!byId.has('air')) throw new Error(`${d.id}.${prop} is air-referenced and needs materials/air (property n) for the conversion`);
      const a = lib.getProperty('air', 'n', { lambda: opts.lambda, extrapolate: true });
      airIndex = a.value as number;
      airExtrapolated = a.extrapolated === true;
      o = { ...opts, lambda: opts.lambda / airIndex };
    }
    // above the leaf's temperature range a second source may continue it: the leaf is read at the top of its range
    const vT = l.above_T && l.valid?.T && 'range' in l.valid.T ? l.valid.T : undefined;
    const above = vT !== undefined && typeof opts.T === 'number' && fromSI(opts.T, parseUnit(vT.unit)) > vT.range[1] && !inRange(fromSI(opts.T, parseUnit(vT.unit)), vT.range[0], vT.range[1]);
    const Ttop = above ? toSI(vT!.range[1], parseUnit(vT!.unit)) : undefined;
    const ctx: Ctx = { mat: d.id, prop, opts: above ? { ...o, T: Ttop! } : o, extrapolated: false };
    checkValid(ctx, l.valid);
    const ref = parseUnit(def.unit);
    const scale = (prop === 'n' || prop === 'kappa') && airIndex !== undefined ? airIndex : 1;
    const toRef = (si: number): number => fromSI(si, ref) * scale;
    let value: number | Record<string, number>;
    let matrix: number[][] | undefined;
    let symmetry: Symmetry | undefined;
    if (l.tensor) {
      symmetry = l.tensor.symmetry as Symmetry;
      if (opts.component !== undefined) {
        const c = l.tensor.components[opts.component];
        if (c === undefined) throw new Error(`${d.id}.${prop}: no component '${opts.component}' (have ${Object.keys(l.tensor.components).join(', ')})`);
        value = toRef(evalComponent(ctx, c, l.unit, l.missing));
      } else {
        const comps: Record<string, number> = {};
        for (const [k, c] of Object.entries(l.tensor.components)) comps[k] = toRef(evalComponent(ctx, c, l.unit, l.missing));
        value = comps;
        matrix = tensorMatrix(symmetry, comps, prop);
      }
    } else {
      if (opts.component !== undefined) throw new Error(`${d.id}.${prop} is a scalar; 'component' does not apply`);
      value = toRef(evalForm(ctx, l, l.unit, l.missing));
      if (above) {
        const a = l.above_T!, up: Ctx = { ...ctx, prop: `${prop} above ${vT!.range[1]} ${vT!.unit}`, opts: o };
        const u = parseUnit(l.unit), v = toRef(toSI(evalFit(up, a.fit), u));
        value = a.rule === 'value' ? v : value + v - toRef(toSI(evalFit({ ...up, opts: { ...o, T: Ttop! } }, a.fit), u));
        ctx.extrapolated ||= up.extrapolated;
      }
    }
    const keys = l.source === undefined ? [] : ([] as string[]).concat(l.source);
    if (above && !keys.includes(l.above_T!.source)) keys.push(l.above_T!.source);
    const out: PropertyValue = {
      ...FRESH, material: d.id, property: prop, value, unit: def.unit,
      source: citation(d, keys), sourceKeys: keys,
      basis: l.basis ?? 'N/A', locator: `${l.locator ?? 'N/A'}${above ? `; above ${vT!.range[1]} ${vT!.unit}: ${l.above_T!.locator}` : ''}`, accessed: l.accessed ?? 'N/A',
    };
    if (symmetry) out.symmetry = symmetry;
    if (matrix) out.matrix = matrix;
    if (l.conditions) out.conditions = l.conditions;
    const unc = above ? undefined : l.uncertainty;   // the stated uncertainty belongs to the leaf's own range
    if (unc) out.uncertainty = unc;
    if (above) out.combined = { ...FRESH, from: vT!.range[1], unit: vT!.unit, note: l.above_T!.note };
    if (alt) out.alternative = alt;
    if (l.derivation) out.derived = l.derivation;
    if (l.analog_of) out.analogOf = l.analog_of;
    if (l.cte_kind) out.cteKind = l.cte_kind;
    if (l.T_ref) out.T_ref = (parseQuantity(l.T_ref) as { si: number }).si;
    if (ctx.extrapolated || airExtrapolated) out.extrapolated = true;
    if (l.valid) out.valid = l.valid;
    if (l.n_medium) out.nMedium = l.n_medium;
    if (airIndex !== undefined) out.airIndex = airIndex;
    const u = unc;
    if (u && !('na' in u)) {
      const uu = parseUnit(u.unit ?? l.unit);
      const si: { abs?: number; rel?: number; range?: [number, number] } = {};
      if (u.abs !== undefined) si.abs = u.abs * uu.factor / ref.factor;
      if (u.rel !== undefined) si.rel = u.rel;
      if (u.range) si.range = [fromSI(toSI(u.range[0], uu), ref), fromSI(toSI(u.range[1], uu), ref)];
      out.uncertaintySI = si;
    }
    return out;
  }

  const lib: Library = {
    ids: () => [...byId.keys()].sort(),
    get: (id) => byId.get(materialIdFromRef(id)),
    getProperty(materialId, prop, opts = {}) {
      const id = materialIdFromRef(materialId);
      const d = byId.get(id);
      if (!d) throw new Error(`unknown material '${materialId}' (have ${[...byId.keys()].sort().join(', ')})`);
      const leaf = d.properties[prop];
      if (!leaf) {
        if (prop === 'sigma' && d.properties.rho_e && d.properties.rho_e.value !== 'N/A') {
          const r = lib.getProperty(id, 'rho_e', opts);
          const derived = `sigma = 1 / rho_e (package rule); rho_e from ${r.locator}`;
          const out: PropertyValue = { ...r, property: 'sigma', unit: 'S/m', value: 1 / (r.value as number), basis: 'derived', derived: r.derived ? `${derived}; ${r.derived}` : derived };
          delete out.uncertainty;
          delete out.uncertaintySI;
          if (r.uncertaintySI?.rel !== undefined) out.uncertaintySI = { ...FRESH, rel: r.uncertaintySI.rel };
          return out;
        }
        throw new Error(`${id} has no property '${prop}' (have ${Object.keys(d.properties).join(', ')})`);
      }
      if (opts.alternative !== undefined) {
        const a = leaf.alternatives.find((x) => x.id === opts.alternative);
        if (!a) throw new Error(`${id}.${prop}: no alternative '${opts.alternative}' (have ${leaf.alternatives.map((x) => x.id).join(', ') || 'none'})`);
        return evalLeaf(d, prop, a, opts, a.id);
      }
      return evalLeaf(d, prop, leaf, opts);
    },
    getModel(materialId, kind, opts = {}) {
      const d = byId.get(materialIdFromRef(materialId));
      if (!d) throw new Error(`unknown material '${materialId}' (have ${[...byId.keys()].sort().join(', ')})`);
      return resolveModel(d, kind, opts, (keys) => citation(d, keys));
    },
    listNA() {
      const out: Array<{ material: string; property: string; missing: string }> = [];
      for (const d of [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) {
        for (const [p, l] of Object.entries(d.properties)) {
          if (l.value === 'N/A') out.push({ material: d.id, property: p, missing: l.missing ?? '' });
          else if (l.tensor) for (const [k, c] of Object.entries(l.tensor.components)) if (c === 'N/A' || (typeof c === 'object' && c.value === 'N/A')) out.push({ material: d.id, property: `${p}.${k}`, missing: l.missing ?? '' });
        }
      }
      for (const d of [...byId.values()].sort((a, b) => (a.id < b.id ? -1 : 1))) for (const n of modelNA(d)) out.push({ material: d.id, ...n });
      return out;
    },
  };
  return lib;
}
