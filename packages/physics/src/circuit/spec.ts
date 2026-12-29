// SPDX-License-Identifier: GPL-3.0-or-later
// Registrations of the circuit physics (C3): elements in the settings, the drawing in the conditions.

import * as z from 'zod';
import { quantity, type Registration } from '@amp/spec';

const own = { owner: '@amp/physics' } as const, POS = { gt: 0 } as const, NONNEG = { ge: 0 } as const;
const KINDS = ['R', 'L', 'C', 'V', 'I', 'line'] as const;
const NAME = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/, { message: 'name of a node: letters, digits, _ or -' });
const LINE = z.strictObject({ length: quantity('m', POS), L: quantity('H/m', POS), C: quantity('F/m', POS), R: quantity('ohm/m', NONNEG).optional(), G: quantity('S/m', NONNEG).optional() })
  .meta({ description: 'Uniform line, solved exactly at any length: inductance L, capacitance C, resistance R and leakage G per metre. Its return conductor is ground' });
const ELEMENT = z.strictObject({
  id: z.string().regex(/^[A-Za-z_][A-Za-z0-9_-]{0,63}$/, { message: 'id: a letter or underscore, then letters, digits, _ or -' }),
  between: z.tuple([NAME, NAME]).meta({ description: 'The two nodes it joins; gnd is ground' }),
  R: quantity('ohm', POS).optional(), L: quantity('H', POS).optional(), C: quantity('F', POS).optional(),
  V: quantity('V').optional().meta({ description: 'Ideal voltage source, peak value: voltage of the first node against the second' }),
  I: quantity('A').optional().meta({ description: 'Ideal current source, peak value: this current enters the circuit at the first node and leaves it at the second' }),
  phase: quantity('1').optional().meta({ description: 'Phase of a source (angle with unit); absent = 0' }),
  line: LINE.optional(),
}).superRefine((e, ctx) => {
  const n = KINDS.filter((k) => e[k] !== undefined);
  if (n.length !== 1) ctx.addIssue({ code: 'custom', message: `an element is exactly one of ${KINDS.join(', ')}${n.length ? ` (given: ${n.join(', ')})` : ''}` });
  if (e.phase !== undefined && e.V === undefined && e.I === undefined) ctx.addIssue({ code: 'custom', message: 'phase belongs to a source (V or I)', path: ['phase'] });
});

export const CIRCUIT_REGISTRATIONS: Registration[] = [
  { kind: 'physics', type: 'circuit', ...own, dims: ['2d'], description: 'Linear circuit over frequency: nodes joined by resistors, inductors, capacitors, sources and uniform lines. The geometry is a drawing only: each part shows the voltage of a node or along a line, and its size does not enter the result',
    settings: z.strictObject({ elements: z.array(ELEMENT).min(1).max(200) }) },
  { kind: 'bc', type: 'circuit-node', ...own, for: ['circuit'], select: ['dom'], description: 'Drawn parts that show the voltage of a node', settings: z.strictObject({ node: NAME }) },
  { kind: 'bc', type: 'circuit-line', ...own, for: ['circuit'], select: ['dom'], description: 'Drawn parts that show the voltage along a line element, from its first end to its second',
    settings: z.strictObject({ line: z.string().min(1).max(64), along: z.enum(['x', '-x', 'y', '-y']).optional().meta({ description: 'Direction of the drawing that runs from the first end to the second (default x)' }) }) },
];
export const RESULT_NAMES_CIRCUIT = {
  circuit: { fields: ['V_re', 'V_im', 'V_abs'], scalars: ['freq', ...['V_<node>', 'I_<element>'].flatMap((n) => ['re', 'im', 'abs', 'phase'].map((s) => `${n}_${s}`)), 'P_<element>', 'P_in', 'P_loss'] },
};
