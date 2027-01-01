// SPDX-License-Identifier: GPL-3.0-or-later
// Spec registrations and result names of wave2d (lane S1, DevLog-042): physics `emw-2d`, the frequency-domain conditions
// shared with `acoustics` (pml, plane-wave, port, scattering, impedance, normal-velocity) and pec / pmc for emw-2d;
// periodic (Bloch / Floquet) condition and the `bands` study (DevLog-050).

import * as z from 'zod';
import { field, quantity, vector, type Registration } from '@amp/spec';

const formula = (unit: string, what: string) => field(unit, { bounds: { gt: 0 }, vars: 'space' }).optional().meta({ description: `${what}: a formula in x, y and the parameters` });
/** Fluids whose density and speed of sound follow a formula (driven 2D study). */
export const GRADED_FLUID = z.array(z.strictObject({ select: z.array(z.string()).min(1), rho: formula('kg/m^3', 'Density'), c: formula('m/s', 'Speed of sound') })
  .refine((v) => v.rho !== undefined || v.c !== undefined, { message: 'graded: give rho, c or both' })).min(1).optional()
  .meta({ description: 'Fluids that change with the position, 2D frequency study: density and speed of sound as formulas in x and y, evaluated at the integration points. A property without a formula keeps the value of the material' });
const GRADED_INDEX = z.array(z.strictObject({ select: z.array(z.string()).min(1), n: field('1', { bounds: { gt: 0 }, vars: 'space' }).meta({ description: 'Refractive index: a formula in x, y and the parameters, e.g. "1 + x/(2 um)", "atan2(y, x)" for an angle' }) })).min(1).optional()
  .meta({ description: 'Media without loss that change with the position, frequency study: refractive index as a formula in x and y, evaluated at the integration points; it replaces the index of the material there' });

const own = { owner: '@amp/physics (wave2d)' } as const;
const BOTH = ['emw-2d', 'acoustics'] as const;

export const WAVE2D_REGISTRATIONS: Registration[] = [
  { kind: 'physics', type: 'emw-2d', ...own, dims: ['2d'], description: 'Electromagnetic waves in the plane, frequency domain: TM = out-of-plane E_z, TE = out-of-plane H_z; PML, plane-wave (scattered field), ports (S-parameters), absorbing, PEC / PMC, impedance',
    settings: z.strictObject({ polarization: z.enum(['TM', 'TE']).meta({ description: 'TM: E_z out of plane (E normal to the plane); TE: H_z out of plane' }), order: z.union([z.literal(1), z.literal(2)]).optional(), graded: GRADED_INDEX,
      permittivity: z.enum(['low-frequency']).optional().meta({ description: "'low-frequency': a library material gives its permittivity eps_r, also where the study names no frequency, as a bands study. Absent: the refractive index at the wavelength of the study where the library has one; a study without a frequency then takes no library material. An n or eps_r override always wins" }) }) },
  { kind: 'bc', type: 'pml', ...own, for: BOTH, select: ['dom'], description: 'Perfectly matched layer by complex coordinate stretching; Cartesian slabs and corners outside the box of the non-PML region; s = 1 - j f_max (d/L)^order with continuum reflection R0',
    settings: z.strictObject({ R0: quantity('1', { gt: 0, lt: 1 }).optional(), order: z.number().int().min(0).max(4).optional(), center: z.tuple([quantity('m'), quantity('m')]).optional().meta({ description: 'The layer is a ring around this point (x, y) and absorbs along the radius, 2D frequency study; its outer edge is a circle around the point, or part of one where a mirror line cuts the model. Absent: slabs and corners on the sides of a box' }) }) },
  { kind: 'bc', type: 'line-current', ...own, for: ['emw-2d'], select: ['dom'], description: 'Current along a line perpendicular to the plane, at one point (polarization TM). select = the domain that holds the point; no mesh node is needed there. The field grows without limit towards the line; the power it gives out, P_line_<i>, is finite',
    settings: z.strictObject({ at: z.tuple([quantity('m'), quantity('m')]).meta({ description: 'Position (x, y). On a mirror line of a half model: state half of the current' }), I: quantity('A').meta({ description: 'Current, peak amplitude' }), phase: quantity('1').optional().meta({ description: 'Phase, factor exp(j phase); absent = 0' }) }) },
  { kind: 'bc', type: 'plane-wave', ...own, for: BOTH, select: ['dom'], description: 'Background plane wave, scattered-field formulation; select = the background domains (one homogeneous medium; PML domains hold it too). direction = propagation angle from +x, or directions = a list of them, one solution step each; amplitude in V/m (TM), A/m (TE) or Pa',
    settings: z.strictObject({ direction: quantity('1').optional().meta({ description: 'Propagation angle from +x' }), directions: z.array(quantity('1')).min(1).max(181).optional().meta({ description: 'Several propagation angles, solved one after another with one factorisation; every scalar gets the step index, <name>_<s>' }), vector: vector('1', 3).optional().meta({ description: '3D (a fluid around a solid): direction of travel [x, y, z], of any length' }), amplitude: quantity('*') }),
    check: (n) => { const s = (n.settings ?? {}) as { direction?: unknown; directions?: unknown; vector?: unknown }; return [s.direction, s.directions, s.vector].filter((x) => x !== undefined).length !== 1 ? [{ path: ['settings'], message: 'plane-wave: give direction, or directions, or in 3D vector' }] : []; } },
  { kind: 'bc', type: 'port', ...own, for: BOTH, select: ['bnd'], description: 'Modal port on a straight exterior boundary: modes of the port cross-section (1D eigenproblem), exact discrete DtN; S-parameters of the first nModes modes, guided ones first when the port line ends in absorbing layers; P_out_<i> = power that leaves in the reported guided modes, P_rest = everything else (absorbed, radiated); excite = the ports whose fundamental modes drive the field output together, each with its power and phase (no port marked: the first one). In a cell with periodic sides (emw-2d) a port is an open end of the cell: a plane wave comes in at `angle` through the excited port, and reflectance and transmittance are given per diffraction order',
    settings: z.strictObject({ angle: quantity('1').optional().meta({ description: 'Periodic cells, excited port: angle of incidence from the port normal, in the medium at the port; positive = the wave runs towards +x (+y for a vertical period) along the period; absent = 0' }), excite: z.boolean().optional(), nModes: z.number().int().min(1).max(32).optional(), power: quantity('W/m', { gt: 0 }).optional().meta({ description: 'Excited port: power of the incoming wave per unit depth; absent = 1 W/m' }), phase: quantity('1').optional().meta({ description: 'Excited port: phase of the incoming wave at the port, factor exp(j phase); the mode profile is taken with a positive mean, so equal phases on two mirror-image ports give a field that is even about the mirror line' }) }) },
  { kind: 'bc', type: 'scattering', ...own, for: BOTH, select: ['bnd'], description: 'First-order absorbing (Sommerfeld) boundary: dn u = -j k u for plane waves; with a centre, dn u = -(j k + 1 / (2 r)) u for waves that spread from that point, r = distance from it (a circular boundary around the centre). Waves that cross at a slant are partly returned: around a cylinder half a wavelength in radius the total scattering width is off by up to 2.3 % and the backward one by up to 13 % on a circle 1.5 wavelengths from the axis, 0.9 % and 3 % at 3 wavelengths; with absorbing layers (pml) within 0.005 %',
    settings: z.strictObject({ center: z.union([z.tuple([quantity('m'), quantity('m')]), z.tuple([quantity('m'), quantity('m'), quantity('m')])]).optional().meta({ description: 'Centre of the outgoing cylindrical waves (x, y), inside the boundary; absent: plane waves, exact along the normal of the boundary (next to a solid in 2D and 3D; from a flat face a wave at the angle t comes back with the share (1 - cos t) / (1 + cos t) of its amplitude). Error of the scattering width of a cylinder with the circle 1.5 / 3 wavelengths from its axis: total up to 2.3 % / 0.9 %, backward up to 13 % / 3 %; with absorbing layers (pml) within 0.005 %. 3D (a fluid around a solid): centre (x, y, z) of the sphere on which the boundary lies; second order, dn p = -a p + (1 / (2 a)) surface Laplacian of p with a = j k + 1 / r' }), order: z.union([z.literal(1), z.literal(2)]).optional().meta({ description: 'Next to a solid only, on a flat face, without a centre: 1 (default) or 2, dn p = -j k p + (1 / (2 j k)) surface Laplacian of p; then a wave at the angle t from the normal comes back with the square of that share, 3 % instead of 17 % at 45 degrees. In modes the term is linearized about the search frequency' }),
      incoming: z.strictObject({ amplitude: quantity('*'), waist: quantity('m', { gt: 0 }), focus: z.tuple([quantity('m'), quantity('m')]), direction: quantity('1').optional() }).optional().meta({ description: 'A Gaussian beam that comes in through this side (2D frequency study): amplitude in the focus (V/m, A/m or Pa), waist = distance from the axis at which the field in the focus is 1/e, focus (x, y), direction = angle of travel from +x (absent = 0). Formula for beams much wider than a wavelength' }) }) },
  { kind: 'bc', type: 'pec', ...own, for: ['emw-2d'], select: ['bnd'], description: 'Perfect electric conductor (TM: E_z = 0; TE: dn H_z = 0)' },
  { kind: 'bc', type: 'pmc', ...own, for: ['emw-2d'], select: ['bnd'], description: 'Perfect magnetic conductor (TM: dn E_z = 0; TE: H_z = 0)' },
  { kind: 'bc', type: 'impedance', ...own, for: ['emw-2d'], select: ['bnd'], description: 'Leontovich surface impedance Zs = R + j X, or a good conductor of conductivity sigma (Zs = (1 + j) sqrt(omega mu0 / (2 sigma)))',
    settings: z.strictObject({ R: quantity('ohm').optional(), X: quantity('ohm').optional(), sigma: quantity('S/m', { gt: 0 }).optional() }),
    check: (n) => {
      const s = (n.settings ?? {}) as { R?: unknown; X?: unknown; sigma?: unknown };
      const zs = s.R !== undefined || s.X !== undefined;
      return zs === (s.sigma !== undefined) ? [{ path: ['settings'], message: 'impedance: give R (and optionally X), or sigma' }] : [];
    } },
  { kind: 'bc', type: 'impedance', ...own, for: ['acoustics'], select: ['bnd'], description: 'Specific acoustic impedance Z = p / v_n (v_n outward); Z = rho c absorbs normal incidence',
    settings: z.strictObject({ Z: quantity('Pa*s/m', { gt: 0 }) }) },
  { kind: 'bc', type: 'normal-velocity', ...own, for: ['acoustics'], select: ['bnd'], description: 'Normal velocity into the domain (frequency domain)',
    settings: z.strictObject({ v: quantity('m/s') }) },
  // periodic cells (DevLog-050)
  { kind: 'bc', type: 'periodic', ...own, for: ['acoustics'], select: ['bnd'], description: 'Repeating sides of a fluid beside a solid (coupling acoustic-structure): select two opposite, flat, parallel sides. They lie on the same two planes as a periodic condition of the solid, and the pressure takes the wavevector k given there. For frequency and eigen studies' },
  { kind: 'bc', type: 'periodic', ...own, for: ['emw-2d'], select: ['bnd'], description: 'Bloch (Floquet) periodicity between two opposite, straight, parallel cell sides (select both): u(x + a) = u(x) exp(-j k.a), a = the translation between the sides. The mesh puts the same nodes on both sides. k comes from the band path (bands study), from the plane wave or the excited port (frequency study), or from the setting k',
    settings: z.strictObject({ k: quantity('1').optional().meta({ description: 'Bloch wave-vector component along this pair, k.a / (2 pi) (0 = periodic, 0.5 = antiperiodic); used by eigen studies and by frequency studies without a plane wave' }) }) },
  { kind: 'study', type: 'bands', ...own, description: 'Band structure: eigenfrequencies of a periodic cell along a path of Bloch wave vectors (electromagnetic waves in 2D and 3D: lossless media with periodic, pec, pmc conditions; solids in 2D and 3D, also piezoelectric ones: periodic sides, the others free or held)',
    settings: z.strictObject({
      kPath: z.array(z.strictObject({ label: z.string().min(1).max(16), k: z.array(z.number()).min(1).max(3) })).min(1).meta({ description: 'Path points, k in units of the reciprocal lattice vectors of the periodic conditions in their listed order (b1, b2, in 3D also b3, with a_i . b_j = 2 pi delta_ij); e.g. Gamma [0, 0], X [0.5, 0], M [0.5, 0.5]' }),
      interpolate: z.number().int().min(0).max(64).optional().meta({ description: 'Points inserted between consecutive path points (default 4)' }),
      nBands: z.number().int().min(1).max(32).optional().meta({ description: 'Bands per k point (default 8)' }),
      precision: z.enum(['auto', 'double']).optional().meta({ description: 'arithmetic of the direct solver, as in the other studies' }),
    }) },
];

// S-parameters between higher port modes p, q (mode 0 is the bare S<i><j> form); a frequency study with several
// frequencies suffixes every scalar with the step index, '<name>_<s>' (DevLog-047 R3, DevLog-061)
const S_HIGHER = ['S<i><j>_<p><q>_re', 'S<i><j>_<p><q>_im', 'S<i><j>_<p><q>_abs', 'S<i><j>_<p><q>_dB', 'S<i><j>_<p><q>_phase'];
const stepped = (names: string[]) => names.map((n) => `${n}_<s>`);
const FREQ_EMW = ['S<i><j>_re', 'S<i><j>_im', 'S<i><j>_abs', 'S<i><j>_dB', 'S<i><j>_phase', 'beta_<i>_<k>', 'neff_<i>_<k>', 'P_in', 'P_out_<i>', 'P_rest', 'P_src_<i>', 'P_line_<i>', 'sigma2d_back', 'sigma2d_fwd', 'sigma2d_total', 'freq', 'direction',
  // periodic cell with ports: totals, per diffraction order m (0, p1, m1, ...), order-0 amplitudes, wavenumber along the period
  'R', 'T', 'A', 'R_<m>', 'T_<m>', 'r_re', 'r_im', 't_re', 't_im', 'kx'];
const FREQ_AC = ['S<i><j>_re', 'S<i><j>_im', 'S<i><j>_abs', 'S<i><j>_dB', 'S<i><j>_phase', 'beta_<i>_<k>', 'P_in', 'P_out_<i>', 'P_rest', 'P_src_<i>', 'sigma2d_back', 'sigma2d_fwd', 'sigma2d_total', 'freq', 'direction'];

export const RESULT_NAMES_WAVE2D: Record<string, { fields: string[]; scalars: string[] }> = {
  'emw-2d': {
    fields: ['Ez_re', 'Ez_im', 'Ez_abs', 'Ez_sc_re', 'Ez_sc_im', 'Ez_sc_abs', 'H_re', 'H_im', 'normH', 'Hz_re', 'Hz_im', 'Hz_abs', 'Hz_sc_re', 'Hz_sc_im', 'Hz_sc_abs', 'E_re', 'E_im', 'normE', 'eps_r', 'eps_r_im'],
    scalars: [...FREQ_EMW,
      'f_<b>', 'fIm_<b>', 'Q_<b>', 'linewidth_<b>', 'QSpread_<b>', 'pmlFraction_<b>', 'fDispersive_<b>', 'QDispersive_<b>', 'f_<b>_<k>', 'fmax_<b>', 'fmin_<b>', 'kx_<k>', 'ky_<k>', ...S_HIGHER, ...stepped([...FREQ_EMW, ...S_HIGHER])],
  },
  'acoustics-frequency': {
    fields: ['p_re', 'p_im', 'p_abs', 'p_sc_re', 'p_sc_im', 'p_sc_abs', 'v_re', 'v_im', 'normV'],
    scalars: [...FREQ_AC, ...S_HIGHER, ...stepped([...FREQ_AC, ...S_HIGHER])],
  },
};

