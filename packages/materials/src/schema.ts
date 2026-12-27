// SPDX-License-Identifier: GPL-3.0-or-later
// Schema `amp-material/0` (DevLog-013 s.1.1): one YAML per material under materials/<id>.yaml. The zod definition is
// the single source of the static types and of the exported JSON Schema; semantic checks (units vs property
// dimension, source keys, monotonic tables, formula coefficients, tensor components) live in validate.ts.

import * as z from 'zod';

export const SCHEMA_ID = 'amp-material/0';

/** Basis vocabulary: APA DevLog-010 A6 plus `standard` and `reference_correlation` (DevLog-013 s.1.1). */
export const BASIS = ['measured', 'handbook', 'datasheet', 'paper_model_input', 'derived', 'standard', 'reference_correlation'] as const;
export const ACCESS = ['open', 'vendor_open', 'paywalled', 'local_cache'] as const;
export const CLASSES = ['metal', 'gas', 'liquid', 'semiconductor', 'glass', 'crystal', 'polymer', 'ceramic', 'piezoelectric', 'dielectric_film'] as const;
export const VARIABLES = ['T', 'lambda', 'f'] as const;
export const SYMMETRIES = ['cubic', 'uniaxial', 'trigonal-3m', 'hexagonal-6mm', 'tetragonal-4mm'] as const;
export const STAGES = ['geometry', 'mesh', 'solution', 'plots', 'eval'] as const;

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ID = /^[a-z0-9][a-z0-9._-]{0,127}$/;
const KEY = /^[a-z0-9][a-z0-9_.-]{0,63}$/;

const text = (max = 4000) => z.string().min(1).max(max);
const isoDate = z.string().regex(ISO_DATE, { message: 'ISO date YYYY-MM-DD' });
const NA = z.literal('N/A');
const quantityString = z.string().regex(/^(N\/A|[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?\s*\S*.*)$/, { message: 'quantity "<number> <unit>"' });
const finite = z.number().refine(Number.isFinite, { message: 'finite number' });

export const uncertaintySchema = z.union([
  z.strictObject({
    abs: finite.optional(),
    rel: finite.optional(),
    range: z.tuple([finite, finite]).optional(),
    unit: text(64).optional(),
    note: text().optional(),
  }).refine((u) => u.abs !== undefined || u.rel !== undefined || u.range !== undefined, { message: 'uncertainty needs abs, rel or range (or {na: reason})' }),
  z.strictObject({ na: text() }),
]).meta({ description: 'Uncertainty or range as stated by the source ({abs, unit} | {rel} | {range}); {na: reason} when the source states none' });

export const conditionsSchema = z.strictObject({
  T: quantityString.optional(),
  p: quantityString.optional(),
  lambda: quantityString.optional(),
  f: quantityString.optional(),
  text: text().optional(),
}).meta({ description: 'Conditions of the value (temperature, pressure, wavelength, frequency, free text)' });

export const tableSchema = z.strictObject({
  x: z.enum(VARIABLES),
  x_unit: text(32),
  xs: z.array(finite).min(2),
  ys: z.array(finite).min(2),
  interp: z.enum(['linear', 'loglog', 'nodes']).optional(),
}).meta({ description: 'Tabulated y(x); x strictly increasing; valid range = table span; linear interpolation unless loglog; nodes = values only at the tabulated x (no interpolation, for scattered data)' });

export const validVarSchema = z.union([
  z.strictObject({ unit: text(32), range: z.tuple([finite, finite]) }),
  z.strictObject({ na: text() }),
]);

export const validSchema = z.strictObject({
  T: validVarSchema.optional(),
  lambda: validVarSchema.optional(),
  f: validVarSchema.optional(),
  note: text().optional(),
}).meta({ description: 'Validity range per variable ({unit, range}; a point range [x, x] when only the measurement condition is known) or {na: reason} when the source states none; getProperty throws outside it unless extrapolate' });

export const N_MEDIA = ['air', 'vacuum', 'unstated'] as const;

export const fitSchema = z.strictObject({
  formula: text(64),
  vars: z.array(z.strictObject({ name: z.enum(VARIABLES), unit: text(32), range: z.tuple([finite, finite]) })).min(1),
  coeffs: z.record(z.string(), z.union([finite, z.array(finite)])),
}).meta({ description: 'Fit with a formula id implemented in @amp/materials/formulas; vars carry unit and validity range' });

const valueForms = {
  value: z.union([finite, NA]).optional(),
  table: tableSchema.optional(),
  fit: fitSchema.optional(),
};

/** What kind of text the value was read from, and the label a reader may see (measured only when the original was read). */
export const readingSchema = z.strictObject({
  kind: z.enum(['original', 'report', 'compilation', 'database', 'abstract', 'second_hand', 'datasheet', 'standard', 'correlation']),
  status: z.enum(['measured', 'calculated', 'quoted']),
  note: text(400),
  checked: isoDate,
}).meta({ description: 'How the source was read: kind of text, label shown (measured | calculated | quoted) and a remark for readers' });

export const componentSchema = z.union([
  finite,
  NA,
  z.strictObject({
    ...valueForms,
    locator: text().optional(),
    uncertainty: uncertaintySchema.optional(),
    note: text().optional(),
  }),
]);

export const tensorSchema = z.strictObject({
  symmetry: z.enum(SYMMETRIES),
  components: z.record(z.string(), componentSchema),
}).meta({ description: 'Tensor property: independent components for the symmetry (cubic C11 C12 C44; uniaxial perp par; trigonal-3m r13 r22 r33 r51 for r_eo, C11 C12 C13 C14 C33 C44 for C, e15 e22 e31 e33 for e_piezo; hexagonal-6mm C11 C12 C13 C33 C44 for C, e15 e31 e33 for e_piezo; tetragonal-4mm as 6mm with C66)' });

const provenance = {
  unit: text(64),
  basis: z.enum(BASIS).optional(),
  source: z.union([text(64), z.array(text(64)).min(1)]).optional(),
  locator: text().optional(),
  reading: readingSchema.optional(),
  accessed: isoDate.optional(),
  uncertainty: uncertaintySchema.optional(),
  conditions: conditionsSchema.optional(),
  cte_kind: z.enum(['instantaneous', 'secant', 'unstated']).optional(),
  valid: validSchema.optional(),
  n_medium: z.enum(N_MEDIA).optional(),
  n_medium_note: text().optional(),
  T_ref: quantityString.optional(),
  derivation: text().optional(),
  analog_of: text(200).optional(),
  note: text().optional(),
  missing: text().optional(),
  needed_for: z.array(z.enum(STAGES)).optional(),
};

/**
 * Continuation above the upper end of `valid.T`, from a second source (contracts C6b, 2026-12-26). rule 'change': the
 * leaf at the top of its range plus the change of this fit from there; 'value': the value of this fit.
 */
export const aboveTSchema = z.strictObject({
  rule: z.enum(['change', 'value']),
  fit: fitSchema,
  source: text(64),
  locator: text(),
  accessed: isoDate,
  uncertainty: uncertaintySchema,
  note: text(),
});

const leafShape = { ...valueForms, tensor: tensorSchema.optional(), above_T: aboveTSchema.optional(), ...provenance };

export const alternativeSchema = z.strictObject({
  id: z.string().regex(KEY),
  use: text(400),
  ...leafShape,
});

export const leafSchema = z.strictObject({
  ...leafShape,
  alternatives: z.array(alternativeSchema),
}).meta({ description: 'Property leaf: exactly one of value | table | fit | tensor; value N/A needs missing' });

export const sourceSchema = z.strictObject({
  citation: text(),
  doi: text(200).optional(),
  url: text(1000).optional(),
  access: z.enum(ACCESS),
  read: text(),
  via: text().optional(),
  licence: text(400).optional(),
});

// ---- models block: coefficient sets that only mean something together with their law (contracts, 2026-12-26) ----

export const CARRIERS = ['electron', 'hole'] as const;
const coeffs = z.record(z.string(), z.union([finite, NA]));
export const modelVarSchema = z.union([
  z.strictObject({ unit: text(32), range: z.tuple([finite, finite]) }),
  z.strictObject({ unit: text(32), rows: z.literal(true) }),
  z.strictObject({ unit: text(32), na: text() }),
]).meta({ description: 'Input of a law: unit the coefficients assume, and its range; {na: reason} when the source states no range; rows = only the tabulated values' });

const modelProvenance = {
  value: NA.optional(),
  basis: provenance.basis,
  source: provenance.source,
  locator: provenance.locator,
  accessed: provenance.accessed,
  uncertainty: provenance.uncertainty,
  conditions: provenance.conditions,
  fitted_to: text().optional(),
  derivation: provenance.derivation,
  analog_of: provenance.analog_of,
  note: provenance.note,
  missing: provenance.missing,
  needed_for: provenance.needed_for,
};
const withAlternatives = <S extends z.ZodRawShape>(shape: S) => z.strictObject({
  ...shape,
  alternatives: z.array(z.strictObject({ id: z.string().regex(KEY), use: text(400), ...shape })),
});

const coefficientModel = {
  law: text(64).optional(),
  vars: z.record(z.string(), modelVarSchema).optional(),
  out: z.record(z.string(), text(32)).optional(),
  params: coeffs.optional(),
  sets: z.record(z.string().regex(KEY), z.strictObject({ carrier: z.enum(CARRIERS), params: coeffs, note: text().optional() })).optional(),
  rows: z.record(z.string(), coeffs).optional(),
  row_limits: z.array(z.strictObject({ lambda_min: finite, out: text(32), var: text(32), max: finite })).optional(),
  ...modelProvenance,
};

const pressure = z.strictObject({ value: finite, unit: text(32) });
const logBase = z.union([z.literal(10), z.literal('e')]);
const span = z.tuple([finite, finite]);
const simpleShifts = [
  z.strictObject({ law: z.literal('wlf'), T_ref: finite, C1: finite, C2: finite, log_base: logBase, range_K: span }),
  z.strictObject({ law: z.literal('arrhenius'), T_ref: finite, Q_over_R: finite, range_K: span }),
  z.strictObject({ law: z.literal('table'), T_ref: finite, T: z.array(finite).min(2), log_aT: z.array(finite).min(2), log_base: logBase }),
] as const;
const simpleShift = z.discriminatedUnion('law', [...simpleShifts]);
export const shiftSchema = z.discriminatedUnion('law', [
  ...simpleShifts,
  z.strictObject({ law: z.literal('piecewise'), T_switch: finite, below: simpleShift, above: simpleShift }),
]).meta({ description: 'Time-temperature shift: reduced time = t / a_T; temperatures in K; log_base states the logarithm of the printed law' });
const pronyShape = {
  form: z.enum(['relative_to_unrelaxed', 'absolute']).optional(),
  M0: pressure.optional(),
  M_inf: pressure.optional(),
  terms: z.array(z.strictObject({ tau: finite, g: finite.optional(), M: finite.optional() })).min(1).optional(),
};
const viscoelasticModel = {
  law: z.literal('prony').optional(),
  modulus: z.enum(['E', 'G', 'K']).optional(),
  ...pronyShape,
  bulk: z.union([z.enum(['constant_nu', 'constant_K']), z.strictObject(pronyShape)]).optional(),
  shift: shiftSchema.optional(),
  window: z.strictObject({ time_s: span, T_K: span }).optional(),
  ...modelProvenance,
};

const plasticityModel = {
  law: z.enum(['bilinear', 'table', 'voce']).optional(),
  hardening: z.enum(['isotropic', 'kinematic', 'unstated']).optional(),
  measure: z.enum(['true_stress', 'engineering']).optional(),
  yield_definition: text(400).optional(),
  unit: text(32).optional(),
  E: pressure.optional(),
  strain: z.union([z.strictObject({ range: span }), z.strictObject({ na: text() })]).optional(),
  sets: z.array(z.strictObject({
    T: finite, sigma_y: finite.optional(), H: finite.optional(), Q: finite.optional(), b: finite.optional(),
    strain: z.array(finite).min(2).optional(), stress: z.array(finite).min(2).optional(),
  })).min(1).optional(),
  ...modelProvenance,
};

const coefficientModelSchema = withAlternatives(coefficientModel);
export const modelsSchema = z.strictObject({
  intrinsic_density: coefficientModelSchema.optional(),
  mobility_low_field: coefficientModelSchema.optional(),
  mobility_field: coefficientModelSchema.optional(),
  srh: coefficientModelSchema.optional(),
  plasma_dispersion: coefficientModelSchema.optional(),
  viscoelastic: withAlternatives(viscoelasticModel).optional(),
  creep: coefficientModelSchema.optional(),
  plasticity: withAlternatives(plasticityModel).optional(),
}).meta({ description: 'Coefficient sets with their law (laws.ts), units, ranges and source; value N/A needs missing' });

export const materialSchema = z.strictObject({
  schema: z.literal(SCHEMA_ID),
  id: z.string().regex(ID),
  name: text(200),
  class: z.enum(CLASSES),
  description: text(),
  verified_on: isoDate,
  frame: text().optional(),
  sources: z.record(z.string().regex(KEY), sourceSchema),
  properties: z.record(z.string(), leafSchema),
  models: modelsSchema.optional(),
  missing: z.array(z.strictObject({ property: z.string().optional(), what: text(), needed_for: z.array(z.enum(STAGES)).optional() })).optional(),
  assumptions: z.array(z.strictObject({ id: z.string().regex(KEY), text: text() })).optional(),
});

export type MaterialDoc = z.infer<typeof materialSchema>;
export type Leaf = z.infer<typeof leafSchema>;
export type AltLeaf = z.infer<typeof alternativeSchema>;
export type Table = z.infer<typeof tableSchema>;
export type Fit = z.infer<typeof fitSchema>;
export type Tensor = z.infer<typeof tensorSchema>;
export type Component = z.infer<typeof componentSchema>;
export type Uncertainty = z.infer<typeof uncertaintySchema>;
export type Conditions = z.infer<typeof conditionsSchema>;
export type Valid = z.infer<typeof validSchema>;
export type Models = z.infer<typeof modelsSchema>;
export type CoefficientModel = Omit<NonNullable<Models['creep']>, 'alternatives'>;
export type ViscoelasticModel = Omit<NonNullable<Models['viscoelastic']>, 'alternatives'>;
export type PlasticityModel = Omit<NonNullable<Models['plasticity']>, 'alternatives'>;
export type Shift = z.infer<typeof shiftSchema>;
export type PlasticSet = NonNullable<PlasticityModel['sets']>[number];

export function materialJsonSchema(): Record<string, unknown> {
  const js = z.toJSONSchema(materialSchema, { target: 'draft-2020-12', unrepresentable: 'any', reused: 'ref' }) as Record<string, unknown>;
  return { $id: 'urn:amp-material:0', title: SCHEMA_ID, ...js };
}
