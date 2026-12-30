// SPDX-License-Identifier: GPL-3.0-or-later
// Registrations and result names of the physics type `hyperelastic` (rubber at large deformation, contact with walls).

import * as z from 'zod';
import { field, quantity, selection, vector, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics' } as const, forRubber = ['hyperelastic'];

export const RUBBER_REGISTRATIONS: Registration[] = [
  { kind: 'physics', type: 'hyperelastic', ...own, dims: ['2d'], description: 'Rubber at large deformation in plane strain, between rigid walls. Law of Mooney and Rivlin, W = C10 (I1 - 3) + C01 (I2 - 3) + K/2 (J - 1)^2 with the invariants of the shape change alone; C01 = 0 is the neo-Hookean solid. Quadratic triangles with a pressure of their own, so nearly incompressible rubber does not lock. A stationary study takes the load in steps (path), each solved from the one before; friction remembers them. No viscosity, no inertia, no contact between two soft bodies',
    settings: z.strictObject({ model: z.enum(['plane-strain']), thickness: quantity('m', { gt: 0 }).optional().meta({ description: 'length of the body along the depth: forces are then in N; absent = per metre' }) }) },
  { kind: 'bc', type: 'contact', ...own, for: forRubber, select: ['bnd'], description: 'These sides of the rubber may touch a rigid wall: pressure where they touch, friction by Coulomb (stick, or slide at friction times pressure). The wall is a drawn body that is not part of the physics; its sides on arcs are taken as exact arcs. An inner corner of the wall needs a radius, or its two sides stand in two conditions',
    settings: z.strictObject({
      wall: selection(['bnd']).meta({ description: 'sides of the rigid body that can be touched' }),
      friction: quantity('1', { ge: 0 }).optional().meta({ description: 'coefficient of friction (absent = 0, no friction)' }),
      move: vector('m', 2).optional().meta({ description: 'movement of the wall from its place at the start, e.g. ["0 mm", "-travel"] with the parameter that the path of the study steps' }),
      start: vector('m', 2).optional().meta({ description: 'place of the wall at the start of the study, relative to the drawing. A round body that touches its wall in one point from the start cannot be meshed: draw a gap and close it here' }),
    }) },
  { kind: 'bc', type: 'fixed', ...own, for: forRubber, select: ['bnd', 'pnt'], description: 'Zero displacement' },
  { kind: 'bc', type: 'free', ...own, for: forRubber, select: ['bnd'], description: 'Zero traction (explicit)' },
  { kind: 'bc', type: 'roller', ...own, for: forRubber, select: ['bnd'], description: 'Zero displacement along the normal of a straight side along x or y (symmetry plane)' },
  { kind: 'bc', type: 'displacement', ...own, for: forRubber, select: ['bnd', 'pnt'], description: 'Prescribed displacement components ux, uy, constant or an expression of the position in the undeformed body and of the parameter that the study steps',
    settings: z.strictObject({ ux: field('m', { vars: 'space' }).optional(), uy: field('m', { vars: 'space' }).optional() }),
    check: (n) => { const s = (n.settings ?? {}) as Record<string, unknown>; return s.ux !== undefined || s.uy !== undefined ? [] : [{ path: ['settings'], message: 'give at least one of ux, uy' }]; } },
  { kind: 'property', type: 'C10', ...own, unit: 'Pa', bounds: { ge: 0 }, description: 'First constant of a Mooney-Rivlin rubber; the shear modulus at small strain is 2 (C10 + C01)' },
  { kind: 'property', type: 'C01', ...own, unit: 'Pa', bounds: { ge: 0 }, description: 'Second constant of a Mooney-Rivlin rubber (0 = neo-Hookean)' },
  { kind: 'property', type: 'bulk_modulus', ...own, unit: 'Pa', bounds: { gt: 0 }, description: 'Resistance to a change of volume; for rubber far above the shear modulus' },
];

export const RESULT_NAMES_RUBBER = {
  hyperelastic: { fields: ['u', 'normu', 'sxx', 'syy', 'szz', 'sxy', 'mises', 'pressure', 'contact_pressure', 'contact_friction'],
    scalars: ['F<x|y>_<contact>', 'width_<contact>', 'pmax_<contact>', 'R<x|y>_<support>', 'u_max', 'mises_max'] },
};
