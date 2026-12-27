// SPDX-License-Identifier: GPL-3.0-or-later
// Spec registrations and result names of the physics type `semiconductor` (DevLog-069; agreed in DevLog-083, step 0).

import * as z from 'zod';
import { quantity, field, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics' } as const;
const alternative = z.string().min(1).optional().meta({ description: 'id of an alternative coefficient set of the material; absent = its default set' });

export const SEMI_REGISTRATIONS: Registration[] = [
  { kind: 'physics', type: 'semiconductor', ...own, dims: ['2d', '2d-axisym'], description: 'Potential, electrons and holes in a semiconductor (drift and diffusion, steady state). Boltzmann statistics, all dopants ionized, no band-gap narrowing: not for regions above a few 1e18 1/cm^3 where these matter. No Auger or radiative recombination, avalanche, tunnelling or self-heating: reverse bias runs on past the breakdown of a real diode (checked against DEVSIM down to -100 V). C_<contact> is the capacitance seen at the contact at low frequency, Q_<contact> the stored charge',
    settings: z.strictObject({
      doping: z.array(z.strictObject({ select: z.array(z.string()).min(1), type: z.enum(['donor', 'acceptor']), N: field('1/m^3', { bounds: { ge: 0 }, vars: 'space' }) })).optional()
        .meta({ description: 'Added up where entries overlap. Domains named here are semiconductor (N = 0 for undoped); the other domains of the physics are insulators' }),
      ni: quantity('1/m^3', { gt: 0 }).optional().meta({ description: 'intrinsic density; absent = the law of the material at its temperature' }),
      mobility: z.strictObject({
        kind: z.enum(['constant', 'low-field', 'field']).meta({ description: 'constant: mu_n and mu_p; low-field: doping law of the material; field: the same with velocity saturation' }), alternative,
        fieldAlternative: z.string().min(1).optional().meta({ description: 'alternative set of the high-field law (kind field)' }),
        donor: z.enum(['phosphorus', 'arsenic']).optional().meta({ description: 'donor species, for laws with one electron set per species' }),
        mu_n: quantity('m^2/(V*s)', { gt: 0 }).optional(), mu_p: quantity('m^2/(V*s)', { gt: 0 }).optional(),
      }).optional().meta({ description: 'needed as soon as the contacts are at different voltages' }),
      recombination: z.array(z.strictObject({ kind: z.enum(['srh']), alternative, tau_n: quantity('s', { gt: 0 }).optional(), tau_p: quantity('s', { gt: 0 }).optional(),
        Et: quantity('V').optional().meta({ description: 'trap level from the intrinsic level, as a voltage; absent = 0' }) })).max(1).optional()
        .meta({ description: 'absent = no recombination. No default lifetime: tau_n and tau_p are stated or come from a named set' }),
      constants: z.strictObject({ q: quantity('C', { gt: 0 }).optional(), kB: quantity('J/K', { gt: 0 }).optional(), eps0: quantity('F/m', { gt: 0 }).optional() }).optional().meta({ description: 'only to repeat a published benchmark that states its own constants' }),
    }) },
  { kind: 'bc', type: 'contact', ...own, for: ['semiconductor'], select: ['bnd'], description: 'Ohmic contact at voltage V', settings: z.strictObject({ V: quantity('V') }) },
  { kind: 'bc', type: 'gate', ...own, for: ['semiconductor'], select: ['bnd'], description: 'Conductor on an insulator at voltage V. workFunctionShift: metal work function over q minus the one of the undoped semiconductor',
    settings: z.strictObject({ V: quantity('V'), workFunctionShift: quantity('V').optional() }) },
];

export const RESULT_NAMES_SEMI = {
  semiconductor: { fields: ['psi', 'n', 'p', 'phi_n', 'phi_p', 'N_net', 'rho', 'E'], scalars: ['V_<contact>', 'psi_<contact>', 'I_<contact>', 'Q_<contact>', 'C_<contact>', 'E_max', 'n_i', 'V_t'] },
};
