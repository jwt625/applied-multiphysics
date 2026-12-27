// SPDX-License-Identifier: GPL-3.0-or-later
// Registrations of the moisture physics (C3, DevLog-073): settings, conditions and material properties.

import * as z from 'zod';
import { quantity, field, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics' } as const;
export const MOISTURE_REGISTRATIONS: Registration[] = [
  { kind: 'physics', type: 'moisture', ...own, dims: ['2d', '2d-axisym', '3d'], description: 'Moisture diffusion, steady or in time; unknown w = C / C_sat, continuous across material interfaces, where the concentration C jumps. Domains that take no moisture (metal, silicon) are left out of the selection. Notes say when the mesh or the time steps do not resolve a step of a surface value. Not checked: a step that reaches a slow layer through a fast one (up to 58 % error of the uptake of the slow layer was measured), a surface value that ramps in steps below 5 % of the range of w on a coarse mesh (49 % measured) and a jump inside w0',
    settings: z.strictObject({
      w0: field('1', { bounds: { ge: 0 }, vars: 'space' }).optional().meta({ description: 'w at the start of a time study; 0 = dry. A jump inside w0 is smeared over one cell and not checked: the amount that passes it was 15 to 73 % too low at depths sqrt(D t) of 0.6 to 0.04 cells. Refine the mesh there' }),
      values: z.array(z.strictObject({ material: z.string().min(1), D_moisture: quantity('m^2/s', { gt: 0 }), C_sat: quantity('kg/m^3', { gt: 0 }) })).min(1).optional()
        .meta({ description: 'D_moisture and C_sat of every material of this physics in place of the material values. For uptake in two stages: a second moisture physics on the same domains with the values of the second stage; the concentrations add up' }),
    }) },
  { kind: 'bc', type: 'saturation', ...own, for: ['moisture'], select: ['bnd'], description: 'Fixed w (relative humidity over the humidity at which C_sat holds)', settings: z.strictObject({ w: field('1', { bounds: { ge: 0 } }) }) },
  { kind: 'bc', type: 'sealed', ...own, for: ['moisture'], select: ['bnd'], description: 'No flux (the default, stated)' },
  { kind: 'bc', type: 'surface-transfer', ...own, for: ['moisture'], select: ['bnd'], description: 'Flux h C_sat (w_ext - w), with C_sat of the material at the surface', settings: z.strictObject({ h: quantity('m/s', { gt: 0 }), w_ext: field('1', { bounds: { ge: 0 } }) }) },
  { kind: 'property', type: 'D_moisture', ...own, unit: 'm^2/s', bounds: { gt: 0 }, description: 'Diffusivity of moisture at the temperature of the run' },
  { kind: 'property', type: 'C_sat', ...own, unit: 'kg/m^3', bounds: { ge: 0 }, description: 'Saturated moisture concentration at the stated humidity and temperature' },
  { kind: 'property', type: 'beta_moisture', ...own, unit: 'm^3/kg', description: 'Linear swelling strain per moisture concentration' },
];
