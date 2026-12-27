// SPDX-License-Identifier: GPL-3.0-or-later
// Semantic checks of the `models` block (structure is checked by schema.ts).

import type { MaterialDoc, CoefficientModel, ViscoelasticModel, PlasticityModel, Shift } from './schema.ts';
import type { Issue } from './validate.ts';
import { LAWS, type ModelKind } from './laws.ts';
import { lnShift, shiftRange, truePlasticTable } from './models.ts';
import { parseUnit, parseQuantity, sameDim } from './units.ts';

type Add = (path: string, message: string) => void;
const unitOk = (u: string, ref: string): boolean => { try { const p = parseUnit(u); return p.offset === 0 && sameDim(p.dim, parseUnit(ref).dim); } catch { return false; } };
const increasing = (v: readonly number[]): boolean => v.every((x, i) => i === 0 || x > (v[i - 1] as number));
const pressureOk = (p: { value: number; unit: string }): boolean => p.value >= 0 && unitOk(p.unit, 'Pa');

const PROVENANCE = ['value', 'basis', 'source', 'locator', 'accessed', 'uncertainty', 'conditions', 'fitted_to', 'derivation', 'analog_of', 'note', 'missing', 'needed_for', 'alternatives', 'id', 'use'];

function coefficient(add: Add, kind: ModelKind, m: CoefficientModel): void {
  const law = LAWS[m.law ?? ''];
  if (!law || law.kind !== kind) { add('law', `'${m.law}' is not a law of ${kind} (${Object.values(LAWS).filter((l) => l.kind === kind).map((l) => l.id).join(', ')})`); return; }
  for (const k of ['params', 'sets', 'rows'] as const) if ((m[k] !== undefined) !== (k === law.layout)) add(k, `law ${law.id} takes its coefficients in '${law.layout}'`);
  const vars = m.vars ?? {}, out = m.out ?? {};
  for (const [k, v] of Object.entries(law.vars)) {
    const e = vars[k];
    if (!e) { add(`vars.${k}`, 'missing: every input needs a unit and a range ({na: reason} when the source states none)'); continue; }
    if (!unitOk(e.unit, v.si)) add(`vars.${k}.unit`, `unit '${e.unit}' does not convert to ${v.si}`);
    else if (v.si === 'K' && e.unit !== 'K') add(`vars.${k}.unit`, 'temperatures of a law are in K');
    if ('range' in e && !(e.range[1] >= e.range[0])) add(`vars.${k}.range`, 'range must be [lo, hi] with hi >= lo');
    if ((law.layout === 'rows' && k === 'lambda') !== 'rows' in e) add(`vars.${k}`, law.layout === 'rows' && k === 'lambda' ? 'lambda takes {unit, rows: true}: rows are not interpolated' : 'only the wavelength of a row table takes rows');
  }
  for (const k of Object.keys(vars)) if (!law.vars[k]) add(`vars.${k}`, `law ${law.id} has no input '${k}'`);
  for (const [k, si] of Object.entries(law.out)) if (!unitOk(out[k] ?? '?', si)) add(`out.${k}`, `needs a unit that converts to ${si}`);
  for (const k of Object.keys(out)) if (!law.out[k]) add(`out.${k}`, `law ${law.id} has no output '${k}'`);
  const factorOf = (k: string): number | undefined => {
    const u = vars[k]?.unit ?? out[k], si = law.vars[k]?.si ?? law.out[k];
    return u !== undefined && si !== undefined && unitOk(u, si) ? parseUnit(u).factor : undefined;
  };
  for (const group of law.sameUnit ?? []) {
    const f = group.map(factorOf);
    if (f.every((v) => v !== undefined) && f.some((v) => Math.abs(v / (f[0] as number) - 1) > 1e-12)) add('vars', `${group.join(', ')} must use the same length and time units (the equation mixes them)`);
  }
  if (law.vars.rate) { const a = parseSafe(vars.rate?.unit), b = parseSafe(out.rate); if (a && b && a !== b) add('vars.rate.unit', 'must equal the unit of out.rate'); }

  const check = (path: string, c: Record<string, number | 'N/A'>): void => {
    for (const [k, p] of Object.entries(law.params)) {
      const v = c[k];
      if (v === undefined) { if (!p.optional) add(`${path}.${k}`, 'coefficient missing (use N/A with missing)'); }
      else if (v === 'N/A') { if (!m.missing) add(`${path}.${k}`, 'N/A coefficient needs `missing`'); }
      else if (!p.any && !(v > 0)) add(`${path}.${k}`, 'must be positive');
    }
    for (const k of Object.keys(c)) if (!law.params[k]) add(`${path}.${k}`, `law ${law.id} has no coefficient '${k}'`);
  };
  if (m.params) check('params', m.params);
  for (const [k, s] of Object.entries(m.sets ?? {})) check(`sets.${k}.params`, s.params);
  if (m.sets && !Object.keys(m.sets).length) add('sets', 'at least one set');
  if (m.rows && !Object.keys(m.rows).length) add('rows', 'at least one row');
  for (const [k, r] of Object.entries(m.rows ?? {})) { if (!(Number(k) > 0)) add(`rows.${k}`, 'row key must be the wavelength as a number'); check(`rows.${k}`, r); }
  for (const [i, l] of (m.row_limits ?? []).entries()) if (law.layout !== 'rows' || !law.out[l.out] || !['Ne', 'Nh'].includes(l.var) || !(l.max > 0)) add(`row_limits.${i}`, 'needs an output of the law, var Ne or Nh, and a positive max');
}
const parseSafe = (u: string | undefined): number | undefined => { try { return u === undefined ? undefined : parseUnit(u).factor; } catch { return undefined; } };

function prony(add: Add, path: string, m: Pick<ViscoelasticModel, 'form' | 'M0' | 'M_inf' | 'terms'>): void {
  const abs = m.form === 'absolute', key = abs ? 'M' : 'g', base = abs ? m.M_inf : m.M0;
  if (!m.form) add(`${path}form`, 'required: relative_to_unrelaxed or absolute');
  if (!base || !pressureOk(base)) add(`${path}${abs ? 'M_inf' : 'M0'}`, `the ${m.form ?? 'relative'} form needs a non-negative modulus here`);
  if (abs ? m.M0 : m.M_inf) add(path + (abs ? 'M0' : 'M_inf'), 'belongs to the other form');
  if (!m.terms) { add(`${path}terms`, 'required'); return; }
  if (!(increasing(m.terms.map((t) => t.tau)) && (m.terms[0]?.tau ?? 0) > 0)) add(`${path}terms`, 'tau must be positive and strictly increasing');
  if (m.terms.some((t) => !((t[key] ?? 0) > 0) || t[abs ? 'g' : 'M'] !== undefined)) add(`${path}terms`, `every term needs a positive ${key} and nothing else`);
  if (!abs && m.terms.reduce((s, t) => s + (t.g ?? 0), 0) > 1 + 1e-9) add(`${path}terms`, 'the sum of g exceeds 1');
}

function shift(add: Add, path: string, s: Shift): void {
  if (s.law === 'piecewise') {
    shift(add, `${path}.below`, s.below);
    shift(add, `${path}.above`, s.above);
    if (s.below.T_ref !== s.above.T_ref) add(path, 'both parts need the same T_ref: one master curve has one reference temperature');
    if (shiftRange(s.below)[1] < s.T_switch || shiftRange(s.above)[0] > s.T_switch) add(`${path}.T_switch`, 'both parts must reach T_switch');
    return;
  }
  if (s.law === 'table') {
    if (s.T.length !== s.log_aT.length || !increasing(s.T)) add(path, 'T must be strictly increasing and as long as log_aT');
    else if (s.T_ref >= (s.T[0] as number) && s.T_ref <= (s.T.at(-1) as number) && Math.abs(lnShift(s, s.T_ref)) > 1e-6) add(path, 'log_aT must be 0 at T_ref');
    return;
  }
  if (!(s.range_K[1] > s.range_K[0] && s.range_K[0] > 0)) add(`${path}.range_K`, 'range must be [lo, hi] in K');
  if (s.law === 'wlf' && !(s.C1 > 0 && s.C2 > 0)) add(path, 'C1 and C2 must be positive');
  if (s.law === 'wlf' && s.range_K[0] <= s.T_ref - s.C2) add(`${path}.range_K`, 'reaches the pole of the WLF law at T_ref - C2');
  if (s.law === 'arrhenius' && !(s.Q_over_R > 0)) add(path, 'Q_over_R must be positive (K)');
}

function viscoelastic(add: Add, m: ViscoelasticModel): void {
  if (m.law !== 'prony') { add('law', 'required: prony'); return; }
  if (!m.modulus) add('modulus', 'required: E, G or K');
  prony(add, '', m);
  if (!m.bulk) add('bulk', 'required: constant_nu, constant_K or a second Prony set');
  else if (typeof m.bulk === 'object') { prony(add, 'bulk.', m.bulk); if (m.modulus === 'K') add('bulk', 'the relaxing modulus is already K'); }
  if (!m.window) add('window', 'required: measured time (s) and temperature (K) ranges');
  else if (!(m.window.time_s[0] > 0 && m.window.time_s[1] > m.window.time_s[0] && m.window.T_K[0] > 0 && m.window.T_K[1] >= m.window.T_K[0])) add('window', 'ranges must be positive with hi > lo');
  if (!m.shift) { add('shift', 'required'); return; }
  shift(add, 'shift', m.shift);
  const r = shiftRange(m.shift);
  if (m.window && (m.window.T_K[0] < r[0] - 1e-9 || m.window.T_K[1] > r[1] + 1e-9)) add('window.T_K', `reaches outside the shift range ${r[0]}..${r[1]} K`);
}

const SET_KEYS = { bilinear: ['sigma_y', 'H'], voce: ['sigma_y', 'Q', 'b'], table: ['strain', 'stress'] } as const;
function plasticity(add: Add, m: PlasticityModel): void {
  if (!m.law) { add('law', 'required: bilinear, table or voce'); return; }
  if (!m.hardening) add('hardening', 'required: isotropic, kinematic, or unstated when the source does not say');
  if (!m.measure) add('measure', 'required: true_stress or engineering');
  if (!m.yield_definition) add('yield_definition', 'required (offset or proportional limit), or say that the source does not give it');
  const unit = unitOk(m.unit ?? '?', 'Pa');
  if (!unit) add('unit', 'needs a stress unit');
  let E = true;
  if (m.measure === 'engineering') {
    if (m.law !== 'table') add('measure', 'only a table can be converted from engineering to true stress');
    if (!m.E || !(m.E.value > 0) || !pressureOk(m.E)) { E = false; add('E', 'engineering data need the modulus used for the conversion'); }
  }
  if (m.law === 'table' ? m.strain !== undefined : m.strain === undefined) add('strain', m.law === 'table' ? 'a table sets its own strain range' : 'required: {range} of equivalent plastic strain, or {na: reason}');
  if (m.strain && 'range' in m.strain && !(m.strain.range[0] >= 0 && m.strain.range[1] > m.strain.range[0])) add('strain.range', 'range must be [lo, hi] with hi > lo >= 0');
  if (!m.sets) { add('sets', 'required: one set per temperature (K)'); return; }
  if (!increasing(m.sets.map((s) => s.T)) || !((m.sets[0]?.T ?? 0) > 0)) add('sets', 'T must be in K and strictly increasing');
  m.sets.forEach((s, i) => {
    const want: readonly string[] = SET_KEYS[m.law as keyof typeof SET_KEYS];
    const have = Object.keys(s).filter((k) => k !== 'T');
    if (want.some((k) => !have.includes(k)) || have.some((k) => !want.includes(k))) { add(`sets.${i}`, `law ${m.law} takes T, ${want.join(', ')}`); return; }
    if (m.law !== 'table') { if (!((s.sigma_y as number) > 0) || (s.H ?? 0) < 0 || (s.Q ?? 0) < 0 || (s.b ?? 1) <= 0) add(`sets.${i}`, 'sigma_y and b must be positive, H and Q not negative'); return; }
    const e = s.strain as number[], y = s.stress as number[];
    if (e.length !== y.length || e[0] !== 0 || !increasing(e) || y.some((v) => !(v > 0))) { add(`sets.${i}`, 'strain starts at 0 and increases strictly; stress is positive and as long'); return; }
    if (m.measure === 'engineering' && unit && E) {
      const t = truePlasticTable(m, s);
      if (!increasing(t.strain) || t.stress.some((v, j) => j > 0 && v < (t.stress[j - 1] as number))) add(`sets.${i}`, 'true stress falls or strain does not increase after conversion: leave out the points past necking');
    }
  });
}

export function checkModels(issues: Issue[], d: MaterialDoc): void {
  for (const [kind, block] of Object.entries(d.models ?? {})) {
    if (!block) continue;
    const one = (path: string, m: CoefficientModel | ViscoelasticModel | PlasticityModel): void => {
      const add: Add = (p, message) => { issues.push({ path: `${path}.${p}`, message }); };
      if (m.value === 'N/A') {
        if (!m.missing) add('missing', 'N/A model needs `missing` (why, and what source would fill it)');
        const extra = Object.keys(m).filter((k) => !PROVENANCE.includes(k));
        if (extra.length) add(extra[0] as string, 'an N/A model holds no law or coefficients');
        return;
      }
      if (kind === 'viscoelastic') viscoelastic(add, m as ViscoelasticModel);
      else if (kind === 'plasticity') plasticity(add, m as PlasticityModel);
      else coefficient(add, kind as ModelKind, m as CoefficientModel);
      const p = (m as CoefficientModel).params;
      const allNA = p !== undefined && Object.values(p).length > 0 && Object.values(p).every((v) => v === 'N/A');
      if (!allNA) for (const k of ['basis', 'source', 'locator', 'accessed', 'uncertainty', 'conditions', 'fitted_to'] as const) if (m[k] === undefined) add(k, `${k} required for a model with values`);
      for (const s of m.source === undefined ? [] : ([] as string[]).concat(m.source)) if (!Object.hasOwn(d.sources, s)) add('source', `source '${s}' not in sources`);
      for (const [k, q] of Object.entries(m.conditions ?? {})) if (k !== 'text') try { parseQuantity(q as string); } catch (e) { add(`conditions.${k}`, (e as Error).message); }
    };
    one(`models.${kind}`, block);
    const seen = new Set<string>();
    for (const a of block.alternatives) {
      if (seen.has(a.id)) issues.push({ path: `models.${kind}.alternatives.${a.id}`, message: `duplicate alternative id '${a.id}'` });
      seen.add(a.id);
      one(`models.${kind}.alternatives.${a.id}`, a);
    }
  }
  const creep = d.models?.creep;
  if (d.models?.plasticity && creep && [creep, ...creep.alternatives].some((m) => m.law === 'anand')) issues.push({ path: 'models.plasticity', message: 'anand already contains hardening: it cannot stand together with plasticity' });
}
