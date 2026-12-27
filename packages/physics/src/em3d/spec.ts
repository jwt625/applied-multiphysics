// SPDX-License-Identifier: GPL-3.0-or-later
// Registrations and result names of the driven 3D waves (`emw` with a frequency study).

import * as z from 'zod';
import { quantity, vector, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics (em3d)', for: ['emw'] } as const;
const symmetry = z.strictObject({ symmetry: z.boolean().optional().meta({ description: 'true: this plane cuts a symmetric model in half (the far field, gain and cross-sections are those of the whole model; powers and S parameters those of the solved part). Without it a flat wall that reaches the open boundary is a real ground plane' }) });

export const EM3D_REGISTRATIONS: Registration[] = [
  { kind: 'bc', type: 'pec', ...own, select: ['bnd'], description: 'Perfect electric conductor, n x E = 0; also on a face inside the model (a metal sheet without thickness)', settings: symmetry },
  { kind: 'bc', type: 'pmc', ...own, select: ['bnd'], description: 'Perfect magnetic conductor, n x H = 0 (also the behaviour of an outer face without a condition)', settings: symmetry },
  { kind: 'bc', type: 'impedance', ...own, select: ['bnd'], description: 'Wall of surface impedance Zs = R + j X, or a good conductor of conductivity sigma (Zs = (1 + j) sqrt(omega mu0 / (2 sigma))); outer faces of the solved domains, frequency study',
    settings: z.strictObject({ R: quantity('ohm').optional(), X: quantity('ohm').optional(), sigma: quantity('S/m', { gt: 0 }).optional() }),
    check: (n) => { const s = (n.settings ?? {}) as { R?: unknown; X?: unknown; sigma?: unknown }; return (s.R !== undefined || s.X !== undefined) === (s.sigma !== undefined) ? [{ path: ['settings'], message: 'impedance: give R (and optionally X), or sigma' }] : []; } },
  { kind: 'bc', type: 'scattering', ...own, select: ['bnd'], description: 'First-order absorbing boundary n x curl E = j k E_t: exact for a plane wave that leaves along the normal; frequency study' },
  { kind: 'bc', type: 'pml', ...own, select: ['dom'], description: 'Matched layer by complex stretching: slabs, edges and corners around a box, a ring with floor and lid around a cylinder, or a spherical shell; a dielectric may run into it; frequency study',
    settings: z.strictObject({ shape: z.enum(['box', 'cylinder', 'sphere']).optional().meta({ description: 'box: layers outside a box, normal to x, y and z (default). cylinder: a ring around a vertical cylinder (axis z through the center) with floor and lid. sphere: a shell' }), center: vector('m', 3).optional().meta({ description: 'Centre of a spherical shell, or a point on the axis of a cylinder; default the origin' }), R0: quantity('1', { gt: 0, lt: 1 }).optional().meta({ description: 'Reflection of the layer at normal incidence without mesh error; default 1e-6' }), order: z.number().int().min(0).max(4).optional() }) },
  { kind: 'bc', type: 'plane-wave', ...own, select: ['dom'], description: 'Incident plane wave, scattered-field formulation; select = the background domains (one lossless medium up to the open boundary)',
    settings: z.strictObject({ direction: vector('1', 3), polarization: vector('1', 3).meta({ description: 'Direction of the incident electric field, normal to the direction of travel' }), amplitude: quantity('V/m', { gt: 0 }) }) },
  { kind: 'bc', type: 'port', ...own, select: ['bnd'], description: 'Port with S parameters. rectangular (default): modes of a rectangular guide, TE10 along the narrow side first; coaxial: TEM mode of a circular line; numeric: modes computed on the section (microstrip, dielectric guide, several materials); lumped: voltage across a gap with a reference impedance. The first listed port is port 1',
    settings: z.strictObject({
      mode: z.enum(['rectangular', 'coaxial', 'numeric', 'lumped']).optional().meta({ description: 'lumped: a resistive sheet of Z0 times width / height per square, driven evenly across the gap; S comes from the mean voltage. The sheet also takes power from the uneven part of the field: P_rest_<port>, part of the accepted power P_accepted = P_in - P_ports. Gain = 4 pi U / P_accepted counts it as a loss; realized gain = 4 pi U / P_in' }),
      nModes: z.number().int().min(1).max(16).optional().meta({ description: 'Modes reported in S (those that propagate), default 1' }),
      excite: z.boolean().optional().meta({ description: 'Drives the field output; several ports together with their power and phase. None: the first port' }),
      excitedMode: z.number().int().min(0).optional().meta({ description: 'Which of the nModes is driven, counted from 0' }),
      power: quantity('W', { gt: 0 }).optional(), phase: quantity('1').optional(),
      shift: quantity('m').optional().meta({ description: 'Moves the reference plane of S by this length into the model (rectangular, coaxial, numeric)' }),
      neff: z.number().positive().optional().meta({ description: 'numeric: effective index near which modes are searched; absent = the modes of largest index' }),
      direction: z.enum(['x', 'y', 'z', 'radial']).optional().meta({ description: 'lumped: direction of the voltage across the gap' }),
      Z0: quantity('ohm', { gt: 0 }).optional().meta({ description: 'lumped: impedance of the solved part of the port. coaxial, numeric: S of the first mode is stated for this impedance, converted from the waves of the line with its own impedance at each frequency (result Zline = V^2 / (2 P), voltage and power of the mode, complex with loss). Fields and powers stay those of a line that goes on without reflection. Without it S refers to the line itself' }),
      voltageFrom: vector('m', 3).optional().meta({ description: 'numeric: start of the voltage path, on one conductor. The path gives the line impedance and the sign of S: the field of the mode points from here to voltageTo. Without it the shortest way from the inner conductor to the one around it, or along + axis between two equal ones' }),
      voltageTo: vector('m', 3).optional().meta({ description: 'numeric: end of the voltage path, on another conductor' }),
    }) },
];

const S = ['re', 'im', 'abs', 'dB', 'phase'].flatMap((x) => [`S<i><j>_${x}`, `S<i><j>_<p><q>_${x}`]);
const SCALARS = ['freq', ...S, 'beta_<i>_<k>', 'neff_<i>_<k>', 'alpha_<i>_<k>', 'Z0_<i>', 'Zline_<i>_<k>_re', 'Zline_<i>_<k>_im', 'Zin_<i>_re', 'Zin_<i>_im', 'P_in', 'P_ports', 'P_accepted', 'P_rest_<i>', 'P_loss', 'P_wall', 'P_open', 'P_balance', 'P_rad',
  'D_max', 'D_max_dBi', 'G_max', 'G_max_dBi', 'Gr_max', 'Gr_max_dBi', 'theta_max', 'phi_max', 'rcs_back', 'rcs_fwd', 'sigma_sca', 'sigma_abs', 'sigma_ext'];
export const RESULT_NAMES_EM3D = { fields: ['E_re', 'E_im', 'normE', 'H_re', 'H_im', 'normH', 'E_sc_re', 'E_sc_im', 'normE_sc'], scalars: [...SCALARS, ...SCALARS.map((n) => `${n}_<s>`)] };
