// SPDX-License-Identifier: GPL-3.0-or-later
// Registrations and result names of the driven 3D waves (`emw` with a frequency study) and of periodic cells.

import * as z from 'zod';
import { quantity, vector, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics (em3d)', for: ['emw'] } as const;
const symmetry = z.strictObject({ symmetry: z.boolean().optional().meta({ description: 'true: this plane cuts a symmetric model in half (the far field, gain and cross-sections are those of the whole model; powers and S parameters those of the solved part). Without it a flat wall that reaches the open boundary is a real ground plane' }) });

export const EM3D_REGISTRATIONS: Registration[] = [
  { kind: 'bc', type: 'pec', ...own, select: ['bnd'], description: 'Perfect metal: no electric field along the face (n x E = 0). Also on a face inside the model, as a metal sheet without thickness', settings: symmetry },
  { kind: 'bc', type: 'pmc', ...own, select: ['bnd'], description: 'Wall without magnetic field along it (n x H = 0). Serves as a symmetry plane that the electric field runs along. An outer face without a condition behaves the same', settings: symmetry },
  { kind: 'bc', type: 'impedance', ...own, select: ['bnd'], description: 'Wall with losses: a metal of conductivity sigma, or a stated surface impedance Zs = R + j X. On outer faces of the solved domains, frequency study. A metal has Zs = (1 + j) sqrt(omega mu0 / (2 sigma))',
    settings: z.strictObject({ R: quantity('ohm').optional().meta({ description: 'Surface resistance per square; instead of sigma' }), X: quantity('ohm').optional().meta({ description: 'Surface reactance per square; default 0' }), sigma: quantity('S/m', { gt: 0 }).optional().meta({ description: 'Conductivity of the metal; instead of R and X' }) }),
    check: (n) => { const s = (n.settings ?? {}) as { R?: unknown; X?: unknown; sigma?: unknown }; return (s.R !== undefined || s.X !== undefined) === (s.sigma !== undefined) ? [{ path: ['settings'], message: 'impedance: give R (and optionally X), or sigma' }] : []; } },
  { kind: 'bc', type: 'scattering', ...own, select: ['bnd'], description: 'Open space, simple: a face that lets waves out. Waves that arrive straight at it leave, slanted ones are partly sent back, so keep it well away from the antenna. Frequency study. First order: n x curl E = j k E_t' },
  { kind: 'bc', type: 'pml', ...own, select: ['dom'], description: 'Open space, accurate: a layer around the model that absorbs waves from every direction. Draw it as domains around a box, a cylinder or a sphere, at least two cells thick. A dielectric may run into it. Frequency study. Matched layer by complex stretching',
    settings: z.strictObject({ shape: z.enum(['box', 'cylinder', 'sphere']).optional().meta({ description: 'box: layers outside a box, normal to x, y and z (default). cylinder: a ring around a vertical cylinder (axis z through the center) with floor and lid. sphere: a shell' }), center: vector('m', 3).optional().meta({ description: 'Centre of a spherical shell, or a point on the axis of a cylinder; default the origin' }), R0: quantity('1', { gt: 0, lt: 1 }).optional().meta({ description: 'Reflection of the layer at normal incidence without mesh error; default 1e-6. A layer of one or two cells may do better with 1e-3' }), order: z.number().int().min(0).max(4).optional().meta({ description: 'How the absorption rises with depth: 2 = quadratic' }) }) },
  { kind: 'bc', type: 'plane-wave', ...own, select: ['dom'], description: 'Plane wave that hits the model from outside, for scattering and radar cross-section. Select the space around the body: one medium without loss, up to the open boundary. Solved for the scattered field',
    settings: z.strictObject({ direction: vector('1', 3).meta({ description: 'Direction of travel: x, y, z' }), polarization: vector('1', 3).meta({ description: 'Direction of the incident electric field, normal to the direction of travel' }), amplitude: quantity('V/m', { gt: 0 }).meta({ description: 'Peak electric field' }) }) },
  { kind: 'bc', type: 'port', ...own, select: ['bnd'], description: 'Feed or outlet of the model, gives the S parameters. rectangular (default): modes of a rectangular guide, TE10 along the narrow side first; coaxial: TEM mode; numeric: modes computed on the section, such as a microstrip; lumped: voltage across a gap. The first listed port is port 1',
    settings: z.strictObject({
      mode: z.enum(['rectangular', 'coaxial', 'numeric', 'lumped']).optional().meta({ description: 'lumped: an even resistive sheet across the gap; S from its mean voltage' }),
      nModes: z.number().int().min(1).max(16).optional().meta({ description: 'Modes reported in S (those that propagate), default 1' }),
      excite: z.boolean().optional().meta({ description: 'Driven, together with others. None: the first port' }),
      excitedMode: z.number().int().min(0).optional().meta({ description: 'Which mode is driven, from 0' }),
      power: quantity('W', { gt: 0 }).optional().meta({ description: 'Power of the wave sent in, averaged over a period; default 1 W' }), phase: quantity('1').optional().meta({ description: 'Phase of that wave, rad or deg' }),
      shift: quantity('m').optional().meta({ description: 'Reference plane of S, moved into the model (not lumped)' }),
      neff: z.number().positive().optional().meta({ description: 'numeric: effective index near which modes are searched; absent = the modes of largest index' }),
      direction: z.enum(['x', 'y', 'z', 'radial']).optional().meta({ description: 'lumped: direction of the voltage across the gap' }),
      gaps: z.union([z.literal(1), z.literal(2)]).optional().meta({ description: 'lumped: 2 = the faces are the two gaps on both sides of one conductor, as in a coplanar line. One voltage, from that conductor outwards in both gaps, and the sum of the two currents; Z0 is that of both gaps together' }),
      outline: z.array(vector('m', 3)).min(3).optional().meta({ description: 'lumped: corners x, y, z of a flat convex sheet inside the selected faces, for a port with sloping sides between metals of different width; absent: the whole faces' }),
      Z0: quantity('ohm', { gt: 0 }).optional().meta({ description: 'lumped: impedance of the solved part. coaxial, numeric: S of the first mode is stated for this impedance; absent: for the line itself' }),
      voltagePath: vector('m', 6).optional().meta({ description: 'numeric: x, y, z of two points on two conductors; the field points from the first to the second' }),
    }) },
  { kind: 'bc', type: 'periodic', ...own, select: ['bnd'], description: 'The model is one cell of a crystal: select two opposite, flat, parallel sides. The wave on the second side is that on the first times a factor of size 1. For eigen and bands studies, up to three pairs. E(x + a) = E(x) exp(-j k.a), a = the translation between the sides. With m: half of a body that a half turn about an axis along z maps onto itself. Select the whole cut through the axis, which needs a corner of the drawing in its middle',
    settings: z.strictObject({ k: quantity('1').optional().meta({ description: 'Wavevector along this pair, k.a / (2 pi): 0 = equal on both sides, 0.5 = opposite sign. For eigen studies; a bands study takes it from its path' }), m: quantity('1').optional().meta({ description: 'Half a body: 0 = the field repeats after a half turn, 1 = it changes sign. Both together are all modes of the body. In place of k; for eigen studies' }) })
      .superRefine((s, c) => { if (s.k !== undefined && s.m !== undefined) c.addIssue({ code: 'custom', path: ['m'], message: 'give k (cells along a line) or m (half a body), not both' }); }) },
];

const S = ['re', 'im', 'abs', 'dB', 'phase'].flatMap((x) => [`S<i><j>_${x}`, `S<i><j>_<p><q>_${x}`]);
const SCALARS = ['freq', ...S, 'beta_<i>_<k>', 'neff_<i>_<k>', 'alpha_<i>_<k>', 'Z0_<i>', 'Zline_<i>_<k>_re', 'Zline_<i>_<k>_im', 'Zin_<i>_re', 'Zin_<i>_im', 'P_in', 'P_ports', 'P_accepted', 'P_rest_<i>', 'P_loss', 'P_wall', 'P_open', 'P_balance', 'P_rad',
  'D_max', 'D_max_dBi', 'G_max', 'G_max_dBi', 'Gr_max', 'Gr_max_dBi', 'theta_max', 'phi_max', 'rcs_back', 'rcs_fwd', 'sigma_sca', 'sigma_abs', 'sigma_ext'];
/** periodic cell: per band and wavevector, over the path, wavevector */
const CELL = ['f_<b>_<k>', 'fmax_<b>', 'fmin_<b>', 'kx', 'ky', 'kz', 'kx_<k>', 'ky_<k>', 'kz_<k>'];
export const RESULT_NAMES_EM3D = { fields: ['E_re', 'E_im', 'normE', 'H_re', 'H_im', 'normH', 'E_sc_re', 'E_sc_im', 'normE_sc', 'H_sc_re', 'H_sc_im', 'normH_sc', 'We', 'Wm', 'eps_r', 'eps_r_im'], scalars: [...SCALARS, ...SCALARS.map((n) => `${n}_<s>`), ...CELL] };
