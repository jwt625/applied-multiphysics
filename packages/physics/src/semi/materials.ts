// SPDX-License-Identifier: GPL-3.0-or-later
// Material side of the physics type `semiconductor`: temperature and laws of the `models` block. prepareRun attaches a
// SemiMaterials table to the run context (the library is not available later); index.ts turns it into the problem.
// Every coefficient comes from the material file or from the model; nothing is defaulted here.

import { LAWS, parseUnit } from '@amp/materials';
import type { MaterialModel, ModelKind, ModelOptions } from '@amp/materials';
import type { SemiMobility } from './device.ts';

export interface SemiMaterial {
  /** K; undefined = neither the material nor the run states one */
  T?: number;
  ref?: string;
  /** law of the material file; throws when there is none */
  model?: (kind: ModelKind, o?: ModelOptions) => MaterialModel;
}
export type SemiMaterials = Record<string, SemiMaterial>;

/** Called by prepareRun when the study solves a semiconductor physics. */
export function semiMaterials(mats: ReadonlyArray<{ id: string; ref?: string }>, lib: unknown, T: (id: string) => number | undefined): SemiMaterials {
  const L = lib as { getModel?: (id: string, kind: ModelKind, o?: ModelOptions) => MaterialModel } | null;
  return Object.fromEntries(mats.map((m) => {
    const t = T(m.id), id = m.ref?.replace(/^materials\//, '');
    return [m.id, { ...(t !== undefined ? { T: t } : {}), ...(m.ref ? { ref: m.ref } : {}), ...(id && L?.getModel ? { model: (kind: ModelKind, o: ModelOptions = {}) => L.getModel!(id, kind, o) } : {}) }];
  }));
}

export interface MobilitySettings { kind: 'constant' | 'low-field' | 'field'; alternative?: string; fieldAlternative?: string; donor?: string; mu_n?: number; mu_p?: number }

/** Set of a carrier; several electron sets (one per donor) need the donor named. */
function lawOf(m: SemiMaterial, id: string, kind: ModelKind, carrier: 'electron' | 'hole', alternative: string | undefined, donor: string | undefined): MaterialModel {
  if (!m.model) throw new Error(`semiconductor: material '${id}' has no library file with a mobility law; use mobility {kind: constant, mu_n, mu_p}`);
  const o = { ...(alternative !== undefined ? { alternative } : {}) };
  try { return m.model(kind, { ...o, carrier }); } catch (e) {
    if (carrier === 'hole' || !/choose one set/.test((e as Error).message)) throw e;
    if (!donor) throw new Error("semiconductor: the mobility law has one electron set per donor; state mobility.donor (phosphorus or arsenic)");
    return m.model(kind, { ...o, set: donor });
  }
}

const inside = (r: { range?: [number, number] } | undefined, x: number): boolean => !r?.range || (x >= r.range[0] * (1 - 1e-9) && x <= r.range[1] * (1 + 1e-9));

export function mobilityOf(s: MobilitySettings, m: SemiMaterial, id: string, T: number, notes: Set<string>): SemiMobility {
  if (s.kind === 'constant') {
    if (s.mu_n === undefined || s.mu_p === undefined) throw new Error('semiconductor: mobility of kind constant needs mu_n and mu_p');
    if (s.alternative ?? s.fieldAlternative ?? s.donor) throw new Error('semiconductor: mobility of kind constant takes mu_n and mu_p only');
    return { low: () => [s.mu_n!, s.mu_p!] };
  }
  if (s.mu_n !== undefined || s.mu_p !== undefined) throw new Error(`semiconductor: mu_n and mu_p belong to mobility of kind constant, not ${s.kind}`);
  if (s.fieldAlternative !== undefined && s.kind !== 'field') throw new Error('semiconductor: fieldAlternative belongs to mobility of kind field');
  const low = (['electron', 'hole'] as const).map((c) => lawOf(m, id, 'mobility_low_field', c, s.alternative, s.donor));
  const checkT = (x: MaterialModel) => { if (!inside(x.vars.T, T)) throw new Error(`semiconductor: the mobility law ${x.law} of '${id}' is stated for ${x.vars.T!.range!.join(' to ')} K, the material is at ${T} K. Use mobility {kind: constant, mu_n, mu_p} with values for that temperature`); };
  low.forEach(checkT);
  const out: SemiMobility = { low: (N) => low.map((l) => {
    const r = l.evaluate({ N, T }, { extrapolate: true });
    if (r.extrapolated) notes.add(`semiconductor: the mobility law is stated for total doping ${l.vars.N!.range!.map((v) => v.toExponential(1)).join(' to ')} ${l.vars.N!.unit}; parts of the model lie outside and use its continuation`);
    return r.values.mu!;
  }) as [number, number] };
  if (s.kind === 'field') {
    // evaluated once per mesh edge and iteration: the bare law, with the units of the file
    const fast = (x: MaterialModel) => {
      checkT(x);
      const law = LAWS[x.law]!, c = x.params!, r = x.vars.F!.range, u = { mu: parseUnit(x.vars.mu0!.unit).factor, F: parseUnit(x.vars.F!.unit).factor };
      return (mu0: number, F: number): number => {
        if (r && F / u.F > r[1]) notes.add(`semiconductor: fields above ${r[1].toExponential(1)} ${x.vars.F!.unit}, the end of the stated range of the high-field mobility law, occur; its continuation is used there`);
        return mu0 > 0 ? law.evaluate({ mu0: mu0 / u.mu, F: F / u.F, T }, c).mu! * u.mu / mu0 : 1;
      };
    };
    const vs = (c: 'electron' | 'hole') => { const x = lawOf(m, id, 'mobility_field', c, s.fieldAlternative, s.donor), v = x.params?.vsat; return typeof v === 'number' ? v * parseUnit(x.vars.mu0!.unit).factor * parseUnit(x.vars.F!.unit).factor : NaN; };
    const v = [vs('electron'), vs('hole')] as [number, number];
    if (v.every((x) => x > 0)) out.vsat = v;
    out.field = { n: fast(lawOf(m, id, 'mobility_field', 'electron', s.fieldAlternative, s.donor)), p: fast(lawOf(m, id, 'mobility_field', 'hole', s.fieldAlternative, s.donor)) };
  }
  return out;
}
