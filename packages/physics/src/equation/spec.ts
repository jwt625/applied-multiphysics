// SPDX-License-Identifier: GPL-3.0-or-later
// Registrations of the free equation in the plane (C3): complex coefficients per part, levels E of an eigen study.

import * as z from 'zod';
import { field, quantity, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics' } as const;
const complex = (unit: string, description: string) => z.strictObject({ re: field(unit, { vars: 'space' }).optional(), im: field(unit, { vars: 'space' }).optional() })
  .refine((v) => v.re !== undefined || v.im !== undefined, { message: 'give re, im or both' }).optional().meta({ description });

export const EQUATION_REGISTRATIONS: Registration[] = [
  { kind: 'physics', type: 'equation', ...own, dims: ['2d'], description: 'Free equation for one unknown u in the plane, with complex coefficients per part: -div(c grad u) + a u = E d u. An eigen study gives the levels E and u. Between two parts u and c du/dn are the same on both sides; an edge without a condition has c du/dn = 0',
    settings: z.strictObject({
      parts: z.array(z.strictObject({
        select: z.array(z.string().min(1)).min(1),
        c: complex('1', 'c, absent = 1'), a: complex('1/m^2', 'a, absent = 0'), d: complex('1', 'd, absent = 1'),
      })).min(1).max(200).meta({ description: 'Coefficients; every selected domain stands in exactly one part. Formulas in x, y and the parameters' }),
      near: quantity('1/m^2').optional().meta({ description: 'The levels nearest to this value are searched (absent = 0)' }),
    }) },
  { kind: 'bc', type: 'zero', ...own, for: ['equation'], select: ['bnd'], description: 'u = 0' },
];
export const RESULT_NAMES_EQUATION = { equation: { fields: ['u_re', 'u_im', 'u_abs'], scalars: ['E_re_<k>', 'E_im_<k>'] } };
