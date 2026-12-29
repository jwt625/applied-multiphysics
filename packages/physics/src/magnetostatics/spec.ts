// SPDX-License-Identifier: GPL-3.0-or-later
// Registrations and result names of the magnetic-field physics beyond axisymmetric magnetostatics (DevLog-070): planar
// form, frequency study with eddy currents, solid turns with a given net current, superconductors.

import * as z from 'zod';
import { field, quantity, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics' } as const;
const netCurrent = z.boolean().optional().meta({ description: 'true: every connected body of the coil is one solid turn that carries the stated net current, with skin and proximity effect; the turns are in series. false: fine strands with uniform current density. A frequency study needs the choice where the coil has a conductivity' });

export const MAGNETOSTATICS_SETTINGS = z.strictObject({
  inductance: z.boolean().optional().meta({ description: 'inductance matrix of the coils (frequency study: also the resistance matrix)' }),
  model: z.enum(['axisym', 'planar']).optional().meta({ description: 'planar: currents along z, results per metre of length; absent = from the geometry' }),
  netCurrent,
});

/** Same condition in electrostatics (registrations.ts). */
export const FORCE_TEXT = 'Result only, it changes nothing in the field: total force of the field on a body, from the stress of the field around it (F_<id>_x, _y, _z; 2D: per metre, axisymmetric: along the axis). Select the domains of the body, or the boundaries of a body that is left out. The body needs air or another solved domain without current on all sides';
const FOR = { ...own, for: ['magnetostatics'] } as const;
export const MAGNETOSTATICS_REGISTRATIONS: Registration[] = [
  { kind: 'physics', type: 'magnetostatics', ...own, dims: ['2d', '2d-axisym'], description: 'Magnetic field of currents, A_phi (axisymmetric) or A_z (planar, per metre); eddy currents in a frequency study; resistance and inductance of coils; superconductors by their penetration depth',
    settings: MAGNETOSTATICS_SETTINGS,
    check: (n, ctx) => {
      const model = (n.settings as { model?: string } | undefined)?.model;
      return model && ctx.space && (model === 'axisym') !== (ctx.space === '2d-axisym') ? [{ path: ['settings', 'model'], message: `model '${model}' does not match geometry ${ctx.space}` }] : [];
    } },
  { kind: 'bc', type: 'coil-current', ...FOR, select: ['dom'], description: 'Coil: turns in series, each with the stated current (peak value in a frequency study)',
    settings: z.strictObject({ turns: z.number().int().min(1), current: field('A', { vars: 'time' }), netCurrent }) },
  { kind: 'bc', type: 'return-conductor', ...FOR, select: ['dom'], description: 'Planar: takes the current that the coils do not close themselves; all return conductors are at one voltage. Cut by a symmetry plane with magnetic-insulation (half of a model with opposite currents in the other half): zero voltage, and the plane closes the rest of the current. In an external field only for conductors cut by such a plane' },
  { kind: 'bc', type: 'external-field', ...FOR, select: ['bnd'], description: 'Uniform applied field, set on a far outer boundary (peak value in a frequency study)',
    settings: z.strictObject({ Bx: quantity('T').optional(), By: quantity('T').optional(), Bz: quantity('T').optional() }) },
  { kind: 'bc', type: 'superconducting-film', ...FOR, select: ['bnd'], description: 'Thin superconducting film on an outer boundary, field on one side only: sheet inductance mu0 lambda coth(d / lambda)',
    settings: z.strictObject({
      london_depth: quantity('m', { gt: 0 }), thickness: quantity('m', { gt: 0 }),
      current: quantity('A').optional().meta({ description: 'net current of each connected film; absent = return conductor, at zero voltage' }),
    }) },
  { kind: 'bc', type: 'magnet', ...FOR, select: ['dom'], description: 'Permanent magnet with a straight curve: B = mu0 mu_r H + Br, mu_r = permeability of the material (recoil permeability). Stationary studies',
    settings: z.strictObject({
      remanence: quantity('T').optional().meta({ description: 'remanence Br; absent = property remanence of the material' }),
      direction: z.tuple([z.number(), z.number()]).refine((d) => Math.hypot(...d) > 0, 'direction: not both zero').optional().meta({ description: 'direction of the magnetisation, any length: [x, y], or [r, z] in axisymmetric models; absent = [0, 1]' }),
    }) },
  { kind: 'property', type: 'remanence', ...own, unit: 'T', bounds: { ge: 0 }, description: 'Remanence of a permanent magnet: flux density at zero field' },
  { kind: 'bc', type: 'force-calculation', ...FOR, select: ['dom', 'bnd'], description: FORCE_TEXT },
  { kind: 'property', type: 'london_depth', ...own, unit: 'm', bounds: { gt: 0 }, description: 'Magnetic penetration depth of a superconductor' },
];

const PER_STEP = ['P_loss', 'W_m', 'cellsPerDepth', 'R_<coil>', 'L_<coil>', 'Rdc_<coil>', 'R_<i>_<j>', 'L_<i>_<j>', 'I_<return>_re', 'I_<return>_im', 'R', 'L', 'Rdc', 'L_kin', 'L_film', 'R_per_m', 'L_per_m', 'Rdc_per_m', 'Lkin_per_m', 'Lfilm_per_m', 'freq'];
const parts = (n: string) => [`${n}_re`, `${n}_im`];
export const RESULT_NAMES_EDDY = {
  fields: ['A_z', 'Bx', 'By', 'J', ...['A_phi', 'A_z', 'Br', 'Bz', 'Bx', 'By', 'J'].flatMap(parts), 'normJ', 'Q'],
  scalars: ['F_<id>_x', 'F_<id>_y', 'F_<id>_z', ...PER_STEP, ...PER_STEP.map((n) => `${n}_<s>`)],
};
