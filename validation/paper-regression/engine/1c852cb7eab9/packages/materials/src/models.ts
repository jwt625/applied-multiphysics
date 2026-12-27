// SPDX-License-Identifier: GPL-3.0-or-later
// Access to the `models` block of a material: coefficients, units, ranges and source of one set, and its evaluation.
// Inputs and outputs are SI; the coefficients stay in the units their source printed and the law is evaluated there.
// Outside a stated range evaluate() throws unless {extrapolate: true}.

import type { MaterialDoc, CoefficientModel, ViscoelasticModel, PlasticityModel, PlasticSet, Shift, Uncertainty, Conditions } from './schema.ts';
import { LAWS, pronyRelative, pronyAbsolute, wlfLnShift, arrheniusLnShift, bilinearFlow, voceFlow, trueFromEngineering, type ModelKind } from './laws.ts';
import { MaterialNAError, MaterialRangeError, inRange } from './errors.ts';
import { parseUnit } from './units.ts';

export interface ModelOptions {
  /** Named alternative instead of the default set. */
  alternative?: string;
  /** Named set of a law with one set per carrier or dopant (e.g. 'phosphorus'); may be left out when `carrier` picks one. */
  set?: string;
  carrier?: 'electron' | 'hole';
}
export interface ModelEvalOptions { extrapolate?: boolean }
export interface ModelResult {
  /** Outputs in SI. */
  values: Record<string, number>;
  /** SI unit of each output. */
  units: Record<string, string>;
  extrapolated?: boolean;
  /** Inputs for which the source states no range. */
  unstated?: string[];
}
export interface ModelRange { unit: string; range?: [number, number]; rows?: number[]; na?: string }

export interface MaterialModel {
  material: string;
  kind: ModelKind;
  law: string;
  alternative?: string;
  set?: string;
  /** Coefficients as printed; for rows, by wavelength; absent for viscoelastic and plasticity (see `data`). */
  params?: Record<string, number>;
  rows?: Record<string, Record<string, number>>;
  /** Input units and ranges as printed. */
  vars: Record<string, ModelRange>;
  /** The stored entry, for a solver that needs the coefficients themselves. */
  data: CoefficientModel | ViscoelasticModel | PlasticityModel;
  source: string;
  sourceKeys: string[];
  basis: string;
  locator: string;
  accessed: string;
  fittedTo: string;
  conditions?: Conditions;
  uncertainty?: Uncertainty;
  /** Inputs in SI by name, e.g. {T: 300}, {stress: 1e7, T: 398.15}, {t: 1, T: 310}, {strain: 0.01, T: 300}. */
  evaluate(inputs: Record<string, number>, opts?: ModelEvalOptions): ModelResult;
}

type Entry = CoefficientModel | ViscoelasticModel | PlasticityModel;
type Eval = (x: Record<string, number>, o: ModelEvalOptions) => ModelResult;
interface Built { vars: Record<string, ModelRange>; evaluate: Eval; params?: Record<string, number>; rows?: Record<string, Record<string, number>>; set?: string }

function input(where: string, x: Record<string, number>, name: string): number {
  const v = x[name];
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${where}: pass {${name}} in SI`);
  return v;
}
function onlyInputs(where: string, x: Record<string, number>, names: readonly string[]): void {
  for (const k of Object.keys(x)) if (!names.includes(k)) throw new Error(`${where}: unknown input '${k}' (takes ${names.join(', ')})`);
}
/** True when x is outside [lo, hi] and extrapolation was asked for; throws when it was not. */
function outside(where: string, name: string, x: number, lo: number, hi: number, unit: string, o: ModelEvalOptions): boolean {
  if (inRange(x, lo, hi)) return false;
  if (!o.extrapolate) throw new MaterialRangeError(`${where}: ${name} = ${x} ${unit} outside [${lo}, ${hi}] ${unit}; pass {extrapolate: true} to use it anyway`);
  return true;
}
const result = (values: Record<string, number>, units: Record<string, string>, extrapolated: boolean, unstated: string[]): ModelResult =>
  ({ values, units, ...(extrapolated ? { extrapolated } : {}), ...(unstated.length ? { unstated } : {}) });

function numbers(where: string, c: Record<string, number | 'N/A'>, missing: string | undefined): Record<string, number> {
  for (const [k, v] of Object.entries(c)) if (v === 'N/A') throw new MaterialNAError(where, k, missing ?? 'N/A');
  return c as Record<string, number>;
}

function buildCoefficient(where: string, m: CoefficientModel, opts: ModelOptions): Built {
  const law = LAWS[m.law as string];
  if (!law) throw new Error(`${where}: unknown law '${m.law}'`);
  const vars = m.vars ?? {}, outUnits = m.out ?? {};
  const factor: Record<string, number> = {};
  for (const [k, v] of Object.entries(vars)) factor[k] = parseUnit(v.unit).factor;
  const outFactor: Record<string, number> = {}, units: Record<string, string> = {};
  for (const [k, si] of Object.entries(law.out)) { outFactor[k] = parseUnit(outUnits[k] as string).factor; units[k] = si; }
  for (const [k, d] of Object.entries(law.derivedOut ?? {})) { outFactor[k] = d.from.reduce((f, n) => f * (outFactor[n] ?? factor[n] as number), 1); units[k] = d.si; }

  let set = opts.set;
  let params: Record<string, number> | undefined, rows: Record<string, Record<string, number>> | undefined;
  if (law.layout === 'sets') {
    const sets = m.sets ?? {};
    const fit = Object.keys(sets).filter((k) => (set === undefined || k === set) && (opts.carrier === undefined || sets[k]?.carrier === opts.carrier));
    if (fit.length !== 1) throw new Error(`${where}: choose one set (have ${Object.entries(sets).map(([k, s]) => `${k}: ${s.carrier}`).join(', ')})`);
    set = fit[0] as string;
    params = numbers(`${where}.${set}`, sets[set]?.params ?? {}, m.missing);
  } else {
    if (set !== undefined || opts.carrier !== undefined) throw new Error(`${where}: law ${law.id} has no named sets`);
    if (law.layout === 'rows') rows = Object.fromEntries(Object.entries(m.rows ?? {}).map(([k, c]) => [k, numbers(`${where}.${k}`, c, m.missing)]));
    else params = numbers(where, m.params ?? {}, m.missing);
  }

  const ranges: Record<string, ModelRange> = {};
  for (const [k, v] of Object.entries(vars)) ranges[k] = 'rows' in v ? { unit: v.unit, rows: Object.keys(rows ?? {}).map(Number).sort((a, b) => a - b) } : v;
  const inputs = Object.keys(law.vars).filter((k) => !law.vars[k]?.limit);
  const state = law.derivedOut?.s ? ['s'] : [];
  const evaluate: Eval = (si, o) => {
    onlyInputs(where, si, [...inputs, ...state]);
    let extrapolated = false;
    const unstated: string[] = [], x: Record<string, number> = {};
    let row = params;
    for (const k of inputs) {
      const v = vars[k] as (typeof vars)[string];
      const q = input(where, si, k) / (factor[k] as number);
      if (k === 'stress' && q < 0) throw new Error(`${where}: stress is the equivalent stress and cannot be negative`);
      if ('range' in v) extrapolated = outside(where, k, q, v.range[0], v.range[1], v.unit, o) || extrapolated;
      else if ('na' in v) unstated.push(k);
      else {
        const key = Object.keys(rows ?? {}).find((r) => Math.abs(Number(r) - q) <= 1e-9 * q);
        if (key === undefined) throw new MaterialRangeError(`${where}: rows exist only at ${k} = ${ranges[k]?.rows?.join(', ')} ${v.unit} and are not interpolated; got ${q}`);
        row = rows?.[key];
      }
      x[k] = q;
    }
    if (si.s !== undefined && state.length) {
      x.s = si.s / (factor.stress as number);
      if (!(x.s > 0)) throw new Error(`${where}: s must be positive`);
    }
    for (const l of m.row_limits ?? []) {
      if ((x.lambda as number) < l.lambda_min * (1 - 1e-9)) continue;
      extrapolated = outside(where, `${l.var} (limit of ${l.out})`, x[l.var] as number, 0, l.max, vars[l.var]?.unit ?? '', o) || extrapolated;
    }
    const y = law.evaluate(x, row as Record<string, number>);
    const values: Record<string, number> = {};
    for (const [k, v] of Object.entries(y)) {
      if (!Number.isFinite(v)) throw new Error(`${where}: ${k} is not finite at these inputs`);
      const siv = v * (outFactor[k] as number), lim = law.vars[k]?.limit ? vars[k] : undefined;
      if (lim && 'range' in lim) extrapolated = outside(where, k, siv / (factor[k] as number), lim.range[0], lim.range[1], lim.unit, o) || extrapolated;
      else if (lim) unstated.push(k);
      values[k] = siv;
    }
    return result(values, units, extrapolated, unstated);
  };
  return { vars: ranges, evaluate, ...(params ? { params } : {}), ...(rows ? { rows } : {}), ...(set !== undefined ? { set } : {}) };
}

/** Temperature range of a shift law, K. */
export function shiftRange(s: Shift): [number, number] {
  if (s.law === 'table') return [s.T[0] as number, s.T.at(-1) as number];
  if (s.law === 'piecewise') return [shiftRange(s.below)[0], shiftRange(s.above)[1]];
  return s.range_K;
}
const interpolate = (xs: readonly number[], ys: readonly number[], x: number): number => {
  let i = 0;
  while (i < xs.length - 2 && x > (xs[i + 1] as number)) i++;
  const x0 = xs[i] as number, y0 = ys[i] as number;
  return y0 + (x - x0) / ((xs[i + 1] as number) - x0) * ((ys[i + 1] as number) - y0);
};
/** ln a_T at T (K); no range test. */
export function lnShift(s: Shift, T: number): number {
  switch (s.law) {
    case 'wlf': return wlfLnShift(T, s);
    case 'arrhenius': return arrheniusLnShift(T, s);
    case 'table': return interpolate(s.T, s.log_aT, T) * (s.log_base === 'e' ? 1 : Math.log(s.log_base));
    case 'piecewise': return lnShift(T < s.T_switch ? s.below : s.above, T);
  }
}

type Prony = Pick<ViscoelasticModel, 'form' | 'M0' | 'M_inf' | 'terms'>;
/** Modulus in Pa of a Prony set at reduced time t (s). */
export function relaxationModulus(p: Prony, t: number): number {
  const terms = p.terms ?? [], base = (p.form === 'absolute' ? p.M_inf : p.M0) as { value: number; unit: string }, f = parseUnit(base.unit).factor;
  return f * (p.form === 'absolute' ? pronyAbsolute(base.value, terms as Array<{ tau: number; M: number }>, t) : pronyRelative(base.value, terms as Array<{ tau: number; g: number }>, t));
}

function buildViscoelastic(where: string, m: ViscoelasticModel): Built {
  const shift = m.shift as Shift, win = m.window as { time_s: [number, number]; T_K: [number, number] };
  // measured times at the coldest and hottest measured temperature span the master curve
  const t0 = win.time_s[0] * Math.exp(-lnShift(shift, win.T_K[0])), t1 = win.time_s[1] * Math.exp(-lnShift(shift, win.T_K[1]));
  const reduced: [number, number] = [Math.min(t0, t1), Math.max(t0, t1)];
  const second = typeof m.bulk === 'object' ? m.bulk : undefined;
  return {
    vars: { t: { unit: 's', range: win.time_s }, T: { unit: 'K', range: win.T_K }, reduced_time: { unit: 's', range: reduced } },
    evaluate: (x, o) => {
      onlyInputs(where, x, ['t', 'T']);
      const t = input(where, x, 't'), T = input(where, x, 'T');
      if (t < 0) throw new Error(`${where}: t cannot be negative`);
      let ex = outside(where, 'T', T, win.T_K[0], win.T_K[1], 'K', o);
      const lnA = lnShift(shift, T), xi = t * Math.exp(-lnA);
      if (!Number.isFinite(lnA)) throw new Error(`${where}: the shift law has no value at T = ${T} K`);
      ex = outside(where, 'reduced time', xi, reduced[0], reduced[1], 's', o) || ex;
      const values: Record<string, number> = { [m.modulus as string]: relaxationModulus(m, xi), ln_aT: lnA, reduced_time: xi };
      const units: Record<string, string> = { [m.modulus as string]: 'Pa', ln_aT: '1', reduced_time: 's' };
      if (second) { values.K = relaxationModulus(second, xi); units.K = 'Pa'; }
      return result(values, units, ex, []);
    },
  };
}

/** Hardening table as true stress (file unit) against true plastic strain. */
export function truePlasticTable(m: PlasticityModel, s: PlasticSet): { strain: number[]; stress: number[] } {
  const strain = s.strain as number[], stress = s.stress as number[];
  if (m.measure !== 'engineering') return { strain, stress };
  const E = (m.E as { value: number; unit: string }).value * parseUnit((m.E as { unit: string }).unit).factor / parseUnit(m.unit as string).factor;
  const pts = strain.map((e, i) => trueFromEngineering(e, stress[i] as number, E));
  // at zero plastic strain the conversion leaves a remainder of order (stress/E)^2: the first point is zero by definition
  return { strain: pts.map((p, i) => i === 0 ? 0 : p.strain), stress: pts.map((p) => p.stress) };
}

function buildPlasticity(where: string, m: PlasticityModel): Built {
  const sets = m.sets as PlasticSet[], f = parseUnit(m.unit as string).factor;
  const Ts = sets.map((s) => s.T), Tr: [number, number] = [Ts[0] as number, Ts.at(-1) as number];
  const tables = m.law === 'table' ? sets.map((s) => truePlasticTable(m, s)) : [];
  // between two temperatures only the strain range both tables cover
  const er: [number, number] | undefined = m.law === 'table' ? [0, Math.min(...tables.map((t) => t.strain.at(-1) as number))] : m.strain && 'range' in m.strain ? m.strain.range : undefined;
  const flow = (i: number, e: number): number => {
    const s = sets[i] as PlasticSet, t = tables[i];
    return t ? interpolate(t.strain, t.stress, e) : m.law === 'voce' ? voceFlow(e, s as { sigma_y: number; Q: number; b: number }) : bilinearFlow(e, s as { sigma_y: number; H: number });
  };
  return {
    vars: { strain: er ? { unit: '1', range: er } : { unit: '1', na: m.strain && 'na' in m.strain ? m.strain.na : 'N/A' }, T: { unit: 'K', range: Tr } },
    evaluate: (x, o) => {
      onlyInputs(where, x, ['strain', 'T']);
      const e = input(where, x, 'strain'), T = input(where, x, 'T');
      if (e < 0) throw new Error(`${where}: strain is the equivalent plastic strain and cannot be negative`);
      let ex = outside(where, 'T', T, Tr[0], Tr[1], 'K', o);
      if (er) ex = outside(where, 'strain', e, er[0], er[1], '', o) || ex;
      const y = sets.map((_, i) => flow(i, e));
      // linear in T between the two neighbouring sets; a single set holds at its own temperature
      return result({ flow_stress: f * (y.length === 1 ? y[0] as number : interpolate(Ts, y, T)) }, { flow_stress: 'Pa' }, ex, er ? [] : ['strain']);
    },
  };
}

export function resolveModel(d: MaterialDoc, kind: ModelKind, opts: ModelOptions, cite: (keys: string[]) => string): MaterialModel {
  const block = d.models?.[kind];
  if (!block) throw new Error(`${d.id} has no model '${kind}' (have ${Object.keys(d.models ?? {}).join(', ') || 'none'})`);
  let m: Entry = block;
  if (opts.alternative !== undefined) {
    const a = block.alternatives.find((q) => q.id === opts.alternative);
    if (!a) throw new Error(`${d.id}.${kind}: no alternative '${opts.alternative}' (have ${block.alternatives.map((q) => q.id).join(', ') || 'none'})`);
    m = a;
  }
  const where = `${d.id}.${kind}`;
  if (m.value === 'N/A') throw new MaterialNAError(d.id, kind, m.missing ?? 'N/A');
  if (kind === 'viscoelastic' || kind === 'plasticity') if (opts.set !== undefined || opts.carrier !== undefined) throw new Error(`${where}: no named sets`);
  const b = kind === 'viscoelastic' ? buildViscoelastic(where, m as ViscoelasticModel) : kind === 'plasticity' ? buildPlasticity(where, m as PlasticityModel) : buildCoefficient(where, m as CoefficientModel, opts);
  const keys = m.source === undefined ? [] : ([] as string[]).concat(m.source);
  return {
    material: d.id, kind, law: m.law as string, data: m,
    ...(opts.alternative !== undefined ? { alternative: opts.alternative } : {}),
    ...(b.set !== undefined ? { set: b.set } : {}),
    ...(b.params ? { params: b.params } : {}),
    ...(b.rows ? { rows: b.rows } : {}),
    vars: b.vars,
    source: cite(keys), sourceKeys: keys, basis: m.basis ?? 'N/A', locator: m.locator ?? 'N/A', accessed: m.accessed ?? 'N/A', fittedTo: m.fitted_to ?? 'N/A',
    ...(m.conditions ? { conditions: m.conditions } : {}),
    ...(m.uncertainty ? { uncertainty: m.uncertainty } : {}),
    evaluate: (x, o = {}) => b.evaluate(x, o),
  };
}

/** N/A models and N/A coefficients of the default sets, for Library.listNA. */
export function modelNA(d: MaterialDoc): Array<{ property: string; missing: string }> {
  const out: Array<{ property: string; missing: string }> = [];
  for (const [kind, m] of Object.entries(d.models ?? {})) {
    if (!m) continue;
    const missing = m.missing ?? '';
    if (m.value === 'N/A') { out.push({ property: `models.${kind}`, missing }); continue; }
    if (kind === 'viscoelastic' || kind === 'plasticity') continue;
    const c = m as CoefficientModel;
    const groups: Array<[string, Record<string, number | 'N/A'>]> = [['', c.params ?? {}], ...Object.entries(c.sets ?? {}).map(([k, s]): [string, Record<string, number | 'N/A'>] => [`${k}.`, s.params]), ...Object.entries(c.rows ?? {}).map(([k, r]): [string, Record<string, number | 'N/A'>] => [`${k}.`, r])];
    for (const [pre, ps] of groups) for (const [k, v] of Object.entries(ps)) if (v === 'N/A') out.push({ property: `models.${kind}.${pre}${k}`, missing });
  }
  return out;
}
