// SPDX-License-Identifier: GPL-3.0-or-later
// @amp/physics registrations that supersede the provisional wave-1 seed of @amp/spec (packages/spec/src/provisional/
// wave1.ts) where L4 needs settings, and add the types the seed lacks (electrostatics). Bounds follow DevLog-003 S4.
// Result expression names per physics are listed in RESULT_NAMES (fields and scalars of the C5 Solution).

import * as z from 'zod';
import { quantity, vector, field, type CheckContext, type CheckIssue, type Registration, type Registry } from '@amp/spec';
import { wave1Registry } from '@amp/spec/provisional';
import { registerGeomFeatures } from '@amp/geom/spec';
import { registerMaterialProperties } from '@amp/materials';
import { COUPLING_REGISTRATIONS } from './couplings/index.ts';
import { HEAT_CONDITIONS, HEAT_SCALARS, HEAT_SETTINGS } from './heat/spec.ts';
import { MOISTURE_REGISTRATIONS } from './moisture/spec.ts';
import { PLANNED_REGISTRATIONS } from './planned.ts';
import { EQUATION_REGISTRATIONS, RESULT_NAMES_EQUATION } from './equation/spec.ts';
import { CIRCUIT_REGISTRATIONS, RESULT_NAMES_CIRCUIT } from './circuit/spec.ts';
import { RESULT_NAMES_COUPLED, EM_MODES_SETTINGS, RESULT_NAMES_MODES2 } from './modes/coupled.ts';
import { SEMI_REGISTRATIONS, RESULT_NAMES_SEMI } from './semi/spec.ts';
import { FORCE_TEXT, MAGNETOSTATICS_REGISTRATIONS, RESULT_NAMES_EDDY } from './magnetostatics/spec.ts';
import { EM3D_REGISTRATIONS, RESULT_NAMES_EM3D } from './em3d/spec.ts';
import { GRADED_FLUID, WAVE2D_REGISTRATIONS, RESULT_NAMES_WAVE2D } from './wave2d/spec.ts';
import { RUBBER_REGISTRATIONS, RESULT_NAMES_RUBBER } from './rubber/spec.ts';
import { orientationIssues } from './elastic/crystal.ts';

const own = { owner: '@amp/physics' } as const;
/** Permittivity source of the 3D and axisymmetric wave eigen solvers (prepareRun binds it; absent = eps_r as stored). */
const PERMITTIVITY = z.enum(['low-frequency', 'optical']).optional().meta({ description: "Which value a library material gives: 'low-frequency' its permittivity eps_r, 'optical' the square of its refractive index at the wavelength of the search frequency. Default: 'optical' from 3 THz on, 'low-frequency' below. An eps_r override always wins" });

/** Lumped elements of a terminal (coupled/terminals.ts). */
const RLC = z.strictObject({ R: quantity('ohm', { gt: 0 }).optional(), L: quantity('H', { gt: 0 }).optional(), C: quantity('F', { gt: 0 }).optional() });

const DIR = z.tuple([z.number(), z.number(), z.number()]).optional(), AXIS = z.enum(['x', 'y', 'z', '+x', '+y', '+z', '-x', '-y', '-z']).optional();
/** Orientation of the stiffness tensor per material (elastic/crystal.ts). */
const ORIENTATIONS = z.array(z.strictObject({ material: z.string().min(1), x: DIR, y: DIR, z: DIR, cut: AXIS, propagation: AXIS, rotation: quantity('1').optional() })
  .superRefine((c, k) => { for (const message of orientationIssues(c)) k.addIssue({ code: 'custom', message }); })
  .meta({ description: 'Material solved with its stiffness tensor (C or compliance, from the library or the model) and its orientation: two of x, y, z = crystal direction along that model axis, e.g. x: [1, 1, 0], z: [0, 0, 1]; or cut (model y) and propagation (model z). rotation = counter-clockwise turn of the model axes about z (angle with unit)' })).min(1);

/** The power of a port of a solid is asked in the unit in which the powers are returned. */
function portPower(n: Record<string, unknown>, ctx: CheckContext): CheckIssue[] {
  const P = (n.settings as { P?: unknown } | undefined)?.P, r = P === undefined || !ctx.space ? null : ctx.resolve(P);
  if (!r) return [];
  const spec = ctx.spec as { physics?: Array<{ id: string; bcs?: Array<{ id?: string }> }>; couplings?: Array<{ type: string; from: string; settings?: { length?: unknown } }> };
  const own = spec.physics?.find((p) => p.bcs?.some((b) => b.id === n.id))?.id, length = !!spec.couplings?.some((c) => c.type === 'piezoelectric' && c.from === own && c.settings?.length !== undefined);
  const flat = ctx.space !== '3d', per = flat && !length, unit = per ? 'W/m' : 'W', same = (u: string): boolean => { const v = ctx.resolve(`1 ${u}`); return !!v && v.dim.every((x, i) => x === (r.dim[i] ?? 0)); };
  if (same(unit)) return [];
  const why = per ? 'a 2D model stands for one metre of depth, so its powers are in W/m' : flat ? 'the piezoelectric coupling gives the length of this 2D model, so its powers are in W' : 'the powers of a 3D model are in W';
  return [{ path: ['settings', 'P'], message: `P must be given in ${unit}: ${why}` }];
}

export const L4_REGISTRATIONS: Registration[] = [
  { kind: 'bc', type: 'roller', ...own, for: ['elastic'], select: ['bnd'], description: 'Zero displacement along the normal of a flat boundary (symmetry plane), or along a given direction',
    settings: z.strictObject({ normal: vector('1').optional().meta({ description: 'direction to hold, e.g. [1, 1, 0]; needed on a curved boundary, else the normal of the boundary' }) }) },
  { kind: 'bc', type: 'periodic', ...own, for: ['elastic'], select: ['bnd'], description: 'Bloch periodicity between two opposite, flat, parallel sides of the cell (select both): u(x + a) = u(x) exp(-j k.a), a = the translation between the sides. For eigen, bands and frequency studies; with a piezoelectric coupling the potential repeats too (select the sides of all domains, air included). The mesh puts the same nodes on both sides. With m: one sector of a ring, whose two sides are turned about an axis (along z in 3D) by a full turn divided by a whole number; the displacement turns with the sector (modes of a solid alone)',
    settings: z.strictObject({ k: quantity('1').optional().meta({ description: 'Wavevector component along this pair, k.a / (2 pi) (0 = every cell moves alike, 0.5 = neighbours move oppositely); for a wavelength w: a / w. Used by eigen and frequency studies; a bands study takes its own path' }), potential: z.enum(['repeats', 'open']).optional().meta({ description: 'With a piezoelectric coupling: repeats (default) = the electric potential goes on from cell to cell like the displacement; open = only the displacement repeats and the two sides carry no charge. A real chain of cells has a potential that repeats. For eigen and bands studies without floating electrodes' }), uniform: z.boolean().optional().meta({ description: 'true: nothing varies between the two sides, for a thin 3D slice of a long body. All nodes on a line between the sides move alike, so the slice has 4/3 of the unknowns of the 2D model and keeps the motion along the line. Needs an extruded mesh; not with k. Loads, supports and electrodes that change between the sides are refused' }),
      m: quantity('1').optional().meta({ description: 'Number of waves around the ring when the cell is one sector of it: a whole number from 0 (all sectors move alike) to half the number of sectors. From one sector to the next, counter-clockwise, the phase falls by 2 pi m / sectors. In place of k; for modes of a solid alone. Sweep m to see every mode of the ring. Two sides on one line through the axis, with a corner of the drawing in its middle, are half of a body that a half turn maps onto itself: m = 0 gives the motions that repeat after it, m = 1 those that change sign. This also works with a piezoelectric coupling, where the potential takes the sign that the crystal asks for' }) })
      .superRefine((s, c) => { if (s.k !== undefined && s.m !== undefined) c.addIssue({ code: 'custom', path: ['m'], message: 'give k (cells along a line) or m (sectors about an axis), not both' }); }) },
  { kind: 'bc', type: 'tension', ...own, for: ['elastic'], dims: ['2d', '3d'], select: ['bnd'], description: 'Surface held under a tension that is the same in every direction, as in a stretched film or a drum skin: it resists being tilted. Draw the film as a thin solid, which gives mass and bending, and put the tension on one of its faces. Frequency studies of a solid, alone or with a fluid; not next to periodic sides',
    settings: z.strictObject({ T: quantity('N/m', { ge: 0 }).meta({ description: 'force per length along any cut of the surface: stress of the film times its thickness' }) }) },
  { kind: 'bc', type: 'pml', ...own, for: ['elastic'], select: ['dom'], description: 'Absorbing layer: waves leave the solid without coming back. Slabs and corners outside the box of the other domains, about one wavelength thick; stretched coordinates for displacement and potential. Frequency and eigen studies, also of a periodic cell at a wavevector; an eigen study needs a search frequency (shift) and gives complex frequencies. The result P_<id> is the power into it. It does not absorb waves whose energy runs against their phase (some plate modes just below a cut-off, some crystal cuts) and weakens near a cut-off. Every frequency is checked: a note says when more than 1e-3 of the power runs back into the body, or when the displacement or the power would change by more than 0.2 % with a layer 10 % stronger; an eigen study is not checked. Keep electrodes away from it: the static field of a pair one wavelength wide, two wavelengths from the layer, gives a false conductance of 0.7 % of the susceptance, at nine wavelengths 0.05 %. The outer side takes no electrode, unless all electrodes have the same potential',
    settings: z.strictObject({ R0: quantity('1', { gt: 0, lt: 1 }).optional().meta({ description: 'amplitude with which the fastest wave comes back at normal incidence on a fine mesh (default 1e-6); smaller is stronger and needs a finer mesh in the layer' }), order: z.number().int().min(0).max(4).optional().meta({ description: 'growth of the absorption with depth (default 2)' }) }) },
  { kind: 'bc', type: 'damped-density', ...own, for: ['elastic'], select: ['dom'], description: 'Absorbing region of any shape: the density gets a damped part, rho (1 - i s) with the time factor exp(+i omega t), so that waves lose energy as they pass. Let s grow slowly from 0 at the inner edge, over a wavelength or more: a sudden start sends waves back. Frequency and eigen studies, also of a periodic cell at a wavevector. An eigen study gives complex frequencies: f_<k>, fIm_<k> above 0 for a wave that decays, Q_<k>, and layer_<k> = share of the kinetic energy where s > 0. It also absorbs waves whose energy runs against their phase, which a pml does not',
    settings: z.strictObject({ strength: field('1', { bounds: { ge: 0 }, vars: 'space' }).meta({ description: 's, a number or an expression of the position, e.g. max(0, (y - 1.5[um]) / 1.5[um])^2; never below 0' }) }) },
  { kind: 'bc', type: 'port', ...own, for: ['elastic'], select: ['bnd'], description: 'Flat end face of a guide that goes on behind it. The waves of the section are computed on the face, with the potential in a piezoelectric solid; every travelling one leaves without reflection, and one of them can come in (mode). Frequency studies; solids without loss at the face. Waves are numbered from 1 with rising propagation constant; one whose energy runs against its phase has a negative constant and comes first. Results: modes_<id> number of travelling waves, beta_<id>_<n> propagation constant along the outward normal, P_<id>_<n> power that leaves in wave n, P_ports the sum over all ports, S_<id>_<n> amplitude over that of the wave that comes in, waves of 1 W, phase at the face. What holds the sides of the guide at the port goes on behind it: a fixed face, a ground, a mirror plane (roller; the port then carries the power of the drawn half). An electric field in the air around the guide: name the end faces of the air here too. Place it where the guide has been even for about its own width',
    settings: z.strictObject({
      mode: z.number().int().min(1).optional().meta({ description: 'number of the wave that comes in here; absent: waves only leave' }),
      P: quantity('*', { gt: 0 }).optional().meta({ description: 'power of the wave that comes in, in the unit of the results: W in 3D, and in 2D with the length of a piezoelectric coupling; W/m in 2D without it. Default 1' }),
      phase: quantity('rad').optional().meta({ description: 'phase of the wave that comes in' }),
      decaying: z.number().int().min(0).max(40).optional().meta({ description: 'decaying waves of the section that take part beside the travelling ones (default 12); more allow a port closer to a step' }),
    }),
    check: portPower },
  { kind: 'physics', type: 'heat', ...own, dims: ['2d', '2d-axisym', '3d'], description: 'Heat transfer in solids: steady, or transient (bdf1, bdf2, crank-nicolson) from the initial field T0, or sinusoidal (frequency study: amplitude and phase about the mean state)',
    settings: z.strictObject({ T0: field('K', { bounds: { ge: 0 }, vars: 'space' }).optional(), ...HEAT_SETTINGS }) },
  { kind: 'physics', type: 'elastic', ...own, dims: ['2d', '2d-axisym', '3d'], description: 'Linear elasticity (small strain), P2 by default; stationary, or eigenfrequencies (eigen study), also of periodic cells at a wavevector or along a path (bands study), or driven by loads at given frequencies (frequency study: complex peak amplitudes u); axisym = axisymmetric (r, z), azimuthal order 0',
    settings: z.strictObject({ model: z.enum(['plane-stress', 'plane-strain', '3d', 'axisym']), thickness: quantity('m', { gt: 0 }).optional(), crystals: ORIENTATIONS.optional(),
      reactions: z.boolean().optional().meta({ description: 'also return the force of every support on the solid (R<x|y|z>_<condition>), their sum (R<x|y|z>_total) and the applied load (load_<x|y|z>); 2D: per metre, or in N when thickness is given; axisymmetric: axial force on the full circle. Where two supports hold the same node in the same direction, the force counts for the one listed first' }),
      stress: z.union([z.boolean(), z.array(z.enum(['sxx', 'syy', 'szz', 'syz', 'sxz', 'sxy'])).min(1)]).optional().meta({ description: 'frequency studies: which stress fields (complex: sxx, syy, ...) are kept. true (default): all six; false: none; a list such as [sxx, syy]: only these. Saves memory with many frequencies in 3D' }) }),
    check: (n, ctx) => {
      const model = (n.settings as { model?: string } | undefined)?.model;
      const want = ctx.space === '3d' ? ['3d'] : ctx.space === '2d-axisym' ? ['axisym'] : ['plane-stress', 'plane-strain'];
      return model && ctx.space && !want.includes(model) ? [{ path: ['settings', 'model'], message: `model '${model}' does not match geometry ${ctx.space} (use ${want.join(' or ')})` }] : [];
    } },
  { kind: 'physics', type: 'electrostatics', ...own, dims: ['2d', '2d-axisym', '3d'], description: 'Electrostatics; terminals give the Maxwell capacitance matrix',
    settings: z.strictObject({ crystals: ORIENTATIONS.optional().meta({ description: 'Orientation of materials with two permittivities, perp and par along the crystal axis z. 3D: two of x, y, z = crystal direction along that model axis, e.g. x: [1, 0, 0], z: [0, 0, 1]. 2D sections: cut (crystal axis along model y) and propagation (along the depth)' }) }) },
  ...MAGNETOSTATICS_REGISTRATIONS,
  { kind: 'physics', type: 'em-modes', ...own, dims: ['2d'], description: 'Full-vector waveguide modes (Nedelec + Lagrange); optional material loss, PML (leaky modes), bends, material dispersion in n_g',
    settings: EM_MODES_SETTINGS },
  { kind: 'physics', type: 'emw', ...own, dims: ['3d'], description: 'Electromagnetic waves in 3D, edge elements of order 1 or 2: closed cavities (eigen study), cells of a crystal (eigen and bands studies), or driven at a frequency by ports or a plane wave, with S parameters, open boundaries, far field and scattering cross-sections',
    settings: z.strictObject({ order: z.union([z.literal(1), z.literal(2)]).optional(), permittivity: PERMITTIVITY, crystals: ORIENTATIONS.optional().meta({ description: 'Orientation of materials with two permittivities or refractive indices: perp, and par along the crystal axis z. Two of x, y, z = crystal direction along that model axis, e.g. x: [1, 0, 0], z: [0, 0, 1]; or cut (model y) and propagation (model z). For eigen and bands studies' }), solver: z.enum(['auto', 'direct', 'iterative']).optional().meta({ description: 'Frequency study: direct factorisation, or iterative with a direct solve of order 1 as preconditioner; auto (default) takes the direct one while it fits in memory' }), sweep: z.enum(['each', 'reduced']).optional().meta({ description: 'Frequency study with a list of frequencies. each (default): every one is solved. reduced: a few are solved in full, S and fields at the others are combined from them; the choice goes on until two further full solutions agree with the combination. With lumped ports, walls and scattering faces' }), sweepTolerance: z.number().gt(0).max(0.1).optional().meta({ description: 'sweep: reduced: largest difference of an S parameter (a ratio of waves, 1 = all) in these two checks, default 1e-4' }), sweepFields: z.boolean().optional().meta({ description: 'Fields of a frequency study with more than one frequency. true: kept at every one. false: none, only S, powers and other single values. Not set: every one with sweep: each; with sweep: reduced as many as fit in 400 MB, always those that plots and evaluations name, and a note says which' }), farField: z.boolean().optional().meta({ description: 'false: leave out the far field of an open model (frequency study)' }) }) },
  { kind: 'physics', type: 'acoustics', ...own, dims: ['2d', '2d-axisym', '3d'], description: 'Pressure acoustics eigenfrequencies; order 2 (default) = quadratic elements, order 1 = linear elements',
    settings: z.strictObject({ order: z.union([z.literal(1), z.literal(2)]).optional(), graded: GRADED_FLUID }) },
  { kind: 'physics', type: 'emw-axisym', ...own, dims: ['2d-axisym'], description: 'Electromagnetic eigenmodes of a body of revolution, per azimuthal order m (meridional Nedelec + Lagrange); the 3D emw path stays available',
    settings: z.strictObject({ azimuthal: z.array(z.number().int().min(0).max(1000)).min(1), order: z.union([z.literal(1), z.literal(2)]).optional(), permittivity: PERMITTIVITY }) },
  { kind: 'bc', type: 'pec', ...own, for: ['emw-axisym'], select: ['bnd'], description: 'Perfect electric conductor, n x E = 0 (meridional boundary)' },
  { kind: 'bc', type: 'terminal', ...own, for: ['electrostatics'], select: ['bnd'],
    description: 'Conductor surface; one row/column of the capacitance matrix. The settings belong to an electrode of a piezoelectric body: a source (voltage V, charge Q or current I into the electrode, peak amplitudes; none = floating) and lumped elements, in series between the voltage source and the electrode, or in parallel from the electrode to ground',
    settings: z.strictObject({ V: quantity('V').optional(), Q: quantity('C').optional(), I: quantity('A').optional(), phase: quantity('1').optional().meta({ description: 'phase of the source, such as 90 deg (frequency study)' }), series: RLC.optional(), parallel: RLC.optional() }),
    check: (n) => {
      const s = (n.settings ?? {}) as Record<string, unknown>, out: Array<{ path: string[]; message: string }> = [];
      if (['V', 'Q', 'I'].filter((k) => s[k] !== undefined).length > 1) out.push({ path: ['settings'], message: 'terminal: give one of V, Q or I' });
      if (s.series !== undefined && s.V === undefined) out.push({ path: ['settings', 'series'], message: 'elements in series lie between a voltage source and the terminal: give V (0 V for a connection to ground)' });
      for (const k of ['series', 'parallel']) if (s[k] !== undefined && !Object.keys(s[k] as object).length) out.push({ path: ['settings', k], message: 'give at least one of R, L, C' });
      return out;
    } },
  { kind: 'bc', type: 'ground', ...own, for: ['electrostatics'], select: ['bnd'], description: 'V = 0' },
  { kind: 'bc', type: 'potential', ...own, for: ['electrostatics'], select: ['bnd'], settings: z.strictObject({ V: field('V', { vars: 'space' }) }) },
  { kind: 'bc', type: 'periodic', ...own, for: ['electrostatics'], select: ['bnd'], description: 'The potential repeats from cell to cell: V(x + a) = V(x) between two opposite, flat, parallel sides of the cell (select both). An electrode that reaches one side continues on the other. Capacitances are those of one cell' },
  { kind: 'bc', type: 'zero-charge', ...own, for: ['electrostatics'], select: ['bnd'], description: 'n . D = 0 (explicit)' },
  { kind: 'bc', type: 'force-calculation', ...own, for: ['electrostatics'], select: ['bnd', 'dom'], description: `${FORCE_TEXT}. With terminals: F_<id>_<x|y|z>_<terminal>, at 1 V on that terminal` },
  // DC currents (lane MC, DevLog-031); BC names scoped to 'currents'
  { kind: 'physics', type: 'currents', ...own, dims: ['2d', '2d-axisym', '3d'], description: 'Electric currents, DC conduction -div(sigma grad V) = 0; terminal currents, resistance, Joule heat density',
    settings: z.strictObject({
      thickness: quantity('m', { gt: 0 }).optional(),
      outOfPlane: z.strictObject({ Ez: quantity('V/m').optional(), V: quantity('V').optional(), length: quantity('m', { gt: 0 }).optional(), I: quantity('A').optional() }).optional()
        .meta({ description: '2D section of long conductors driven along the out-of-plane axis: uniform E_z = V / length, or I / int sigma dA, or Ez (no in-plane solve)' }),
    }) },
  { kind: 'bc', type: 'ground', ...own, for: ['currents'], select: ['bnd'], description: 'V = 0' },
  { kind: 'bc', type: 'potential', ...own, for: ['currents'], select: ['bnd'], settings: z.strictObject({ V: field('V', { vars: 'space' }) }) },
  { kind: 'bc', type: 'terminal', ...own, for: ['currents'], select: ['bnd'], description: 'Electrode at a terminal voltage V, or carrying a total current I into the domain (sets its voltage)',
    settings: z.strictObject({ V: quantity('V').optional(), I: quantity('A').optional() }),
    check: (n) => {
      const s = (n.settings ?? {}) as { V?: unknown; I?: unknown };
      return (s.V === undefined) === (s.I === undefined) ? [{ path: ['settings'], message: 'terminal: give exactly one of V or I' }] : [];
    } },
  { kind: 'bc', type: 'insulation', ...own, for: ['currents'], select: ['bnd'], description: 'Electric insulation, n . J = 0 (explicit)' },
  ...HEAT_CONDITIONS,
  ...COUPLING_REGISTRATIONS,
  ...WAVE2D_REGISTRATIONS,
  ...EM3D_REGISTRATIONS,
  ...SEMI_REGISTRATIONS,
  ...MOISTURE_REGISTRATIONS,
  ...CIRCUIT_REGISTRATIONS,
  ...EQUATION_REGISTRATIONS,
  ...RUBBER_REGISTRATIONS,
  ...PLANNED_REGISTRATIONS,
];

const STRESS_WAVES = ['sxx', 'syy', 'szz', 'syz', 'sxz', 'sxy'].flatMap((s) => [`${s}_re`, `${s}_im`]);
/** Field and scalar names of each module's Solution (C5), for results[].expr ('<physics id>.<name>'). */
export const RESULT_NAMES: Record<string, { fields: string[]; scalars: string[] }> = {
  heat: { fields: ['T', 'T_mean', 'T_re', 'T_im', 'T_abs'], scalars: ['T_max', 'T_min', 'Q_total', 'Q_boundary', ...HEAT_SCALARS] },
  moisture: { fields: ['w', 'C'], scalars: ['mass', 'mass_full', 'w_max', 'w_min'] },
  elastic: { fields: ['u', 'u_re', 'u_im', 'normU', 'normu', ...STRESS_WAVES, 'sxx', 'syy', 'sxy', 'szz', 'syz', 'sxz', 'srr', 'sphi', 'srz', 'mises', 's1', 's2', 's3'], scalars: ['mises_max', 'u_max', 'freq', 'P_in', 'P_loss', 'P_<layer>', 'f_<k>', 'fIm_<k>', 'Q_<k>', 'layer_<k>', 'f_<b>_<k>', 'fmax_<b>', 'fmin_<b>', 'follow_<b>_<k>', 'kx', 'ky', 'kz', 'kx_<k>', 'ky_<k>', 'kz_<k>', 'R<x|y|z>_<condition>', 'R<x|y|z>_total', 'load_<x|y|z>', 'modes_<id>', 'beta_<id>_<n>', 'P_<id>_<n>', 'P_ports', ...['re', 'im', 'abs', 'phase'].map((k) => `S_<id>_<n>_${k}`)] },
  electrostatics: { fields: ['V', 'V_applied', 'V_re', 'V_im', 'V_abs'], scalars: ['C_<i>_<j>', 'C_per_m', 'L_per_m', 'Z0', ...['x', 'y', 'z'].flatMap((a) => [`F_<id>_${a}`, `F_<id>_${a}_<terminal>`])] },
  magnetostatics: { fields: ['A_phi', 'Br', 'Bz', 'normB', ...RESULT_NAMES_EDDY.fields], scalars: [...new Set(['W_m', 'L_<i>_<j>', ...RESULT_NAMES_EDDY.scalars])] },
  'em-modes': { fields: ['Ex', 'Ey', 'Ez', 'Hx', 'Hy', 'Hz', 'normE', 'ExIm', 'EyIm', 'EzIm', 'HxIm', 'HyIm', 'HzIm', 'eps_r', 'eps_r_im', 'eps_xx', 'eps_yy', 'eps_zz'], scalars: ['neff_<k>', 'neff', 'teFraction_<k>', 'ng_<k>', 'powerW_<k>', 'lossDbPerM_<k>', ...RESULT_NAMES_MODES2, ...RESULT_NAMES_COUPLED.thermo, ...RESULT_NAMES_COUPLED.eo] },
  emw: { fields: ['E', 'E_nodal', ...RESULT_NAMES_EM3D.fields], scalars: ['f_<k>', 'Q_<k>', 'm', ...RESULT_NAMES_EM3D.scalars] },
  'emw-axisym': { fields: ['E_rphiz', 'eps_r'], scalars: ['f_<k>', 'm_<k>', 'm', 'ezFraction_<k>', 'Q_<k>'] },
  acoustics: { fields: ['p', ...RESULT_NAMES_WAVE2D['acoustics-frequency']!.fields], scalars: ['f_<k>', ...RESULT_NAMES_WAVE2D['acoustics-frequency']!.scalars] },
  'emw-2d': RESULT_NAMES_WAVE2D['emw-2d']!,
  ...RESULT_NAMES_SEMI,
  ...RESULT_NAMES_CIRCUIT,
  ...RESULT_NAMES_EQUATION,
  ...RESULT_NAMES_RUBBER,
  // monolithic couplings (lane MT): fields keep their physics tags (u: elastic, V: electrostatics, p: acoustics)
  piezoelectric: { fields: ['u', 'V', 'u_re', 'u_im', 'normu', 'V_re', 'V_im', 'V_abs', 'p_re', 'p_im', 'p_abs', ...STRESS_WAVES], scalars: ['f_<k>', 'fIm_<k>', 'Q_<k>', 'layer_<k>', 'solid_<k>', 'kx', 'ky', 'kz', 'P_in', 'P_loss', 'P_<layer>', 'V_<t>', 'Q_<t>', 'V_<t>_<k>', 'V_<t>_re_<k>', 'V_<t>_im_<k>', 'share_L_<t>_<k>', 'freq', 'u_max', ...['V_<t>', 'Q_<t>', 'I_<t>', 'Y_<t>', 'Y_<i>_<j>', 'Yin_<t>'].flatMap((x) => ['re', 'im', 'abs', 'phase'].map((k) => `${x}_${k}`))] },
  'acoustic-structure': { fields: ['u', 'p', 'u_re', 'u_im', 'normu', 'p_re', 'p_im', 'p_abs', 'p_sc_re', 'p_sc_im', 'p_sc_abs', ...STRESS_WAVES], scalars: ['f_<k>', 'fIm_<k>', 'Q_<k>', 'layer_<k>', 'solid_<k>', 'kx', 'ky', 'kz', 'P_in', 'P_loss', 'P_<condition>', 'freq', 'u_max'] },
  // optomechanical (lane MOM, DevLog-034): pair scalars per optical mode i and mechanical mode j, g/2pi in Hz and Hz/m;
  // merged keys <elastic id>.<name> plus the bare name; per-mode elastic f_/meff_/xzpf_<j>, emw-axisym f_/m_/ezFraction_<i>
  optomechanical: { fields: ['u', 'E_rphiz'], scalars: ['g0_<i>_<j>', 'g0MB_<i>_<j>', 'g0PE_<i>_<j>', 'gOM_<i>_<j>', 'gOMMB_<i>_<j>', 'gOMPE_<i>_<j>', 'f_<j>', 'meff_<j>', 'xzpf_<j>'] },
  currents: { fields: ['V', 'E', 'J', 'Q'], scalars: ['I_<t>', 'V_<t>', 'R_<t>', 'G_<i>_<j>', 'P', 'Ez', 'I', 'V', 'R', 'R_per_length'] },
};

export function registerPhysics(reg: Registry): Registry {
  for (const r of L4_REGISTRATIONS) reg.register(r, { replace: true });
  return reg;
}

/**
 * Registry with the spec seed (provisional wave 1) superseded by the material property types of @amp/materials
 * (tensor forms, dndT, r_eo, ...; DevLog-031 R0) and then by the L4 registrations. The seed's physical bounds of a
 * property (e.g. E > 0) are kept on the @amp/materials registration, which has none.
 */
export function physicsRegistry(): Registry {
  const reg = registerGeomFeatures(wave1Registry());
  const seedBounds = new Map(reg.list('property').filter((r) => r.bounds).map((r) => [r.type, r.bounds!]));
  for (const name of registerMaterialProperties(reg)) {
    const b = seedBounds.get(name), r = reg.get('property', name);
    if (b && r && !r.bounds) reg.register({ ...r, bounds: b }, { replace: true });
  }
  const mat = new Map(reg.list('property').map((r) => [r.type, r]));
  registerPhysics(reg);
  // a property that @amp/physics re-registers (e.g. the provisional piezo C, eps_r of lane MT) keeps the
  // @amp/materials forms as well: tensor symmetries are merged, a scalar form stays allowed when either allows it
  for (const [name, m] of mat) {
    const r = reg.get('property', name);
    if (!r || r === m) continue;
    // merged = settled (not provisional): a later registerMaterialProperties keeps it instead of re-imposing its own forms
    reg.register({ ...r, provisional: false, owner: '@amp/physics + @amp/materials', tensor: { ...(m.tensor ?? {}), ...(r.tensor ?? {}) }, scalar: r.scalar !== false || m.scalar !== false, ...(r.bounds ?? m.bounds ? { bounds: r.bounds ?? m.bounds } : {}) }, { replace: true });
  }
  return reg;
}

void vector;
