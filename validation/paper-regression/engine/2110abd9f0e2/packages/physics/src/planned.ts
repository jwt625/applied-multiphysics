// SPDX-License-Identifier: GPL-3.0-or-later
// Names and settings agreed for the lanes of chunk 4 before their solvers exist (DevLog-083, step 0 C; contract text in
// CONTRACTS-v0.md C3, C4, C11). A model that uses one of them is valid, and every run of it stops with a plain sentence
// (plannedUse, read by planStudy): nothing here is ever ignored in silence. A lane that delivers a solver moves its
// registrations to its own module, drops `planned`, and deletes its line below.

import * as z from 'zod';
import { quantity, field, vector, type Registration } from '@amp/spec';
import type { Spec } from '@amp/spec/types';

const own = { owner: '@amp/physics', planned: true } as const;
const alternative = z.string().min(1).optional().meta({ description: 'id of an alternative coefficient set of the material; absent = its default set' });
const law = <K extends [string, ...string[]]>(...kinds: K) => z.strictObject({ kind: z.enum(kinds), alternative });

export const PLANNED_REGISTRATIONS: Registration[] = [
  // lane 1: silicon devices
  { kind: 'physics', type: 'semiconductor', ...own, dims: ['2d', '2d-axisym'], description: 'Potential, electrons and holes in a semiconductor (drift and diffusion)',
    settings: z.strictObject({
      doping: z.array(z.strictObject({ select: z.array(z.string()).min(1), type: z.enum(['donor', 'acceptor']), N: field('1/m^3', { bounds: { ge: 0 }, vars: 'space' }) })).optional().meta({ description: 'added up where entries overlap' }),
      ni: quantity('1/m^3', { gt: 0 }).optional().meta({ description: 'intrinsic density; absent = the law of the material at its temperature' }),
      mobility: law('constant', 'low-field', 'field').optional(),
      recombination: z.array(z.strictObject({ kind: z.enum(['srh', 'auger', 'radiative']), alternative, tau_n: quantity('s', { gt: 0 }).optional(), tau_p: quantity('s', { gt: 0 }).optional() })).optional().meta({ description: 'no default lifetime: tau_n and tau_p are stated or come from a named set' }),
      constants: z.strictObject({ q: quantity('C', { gt: 0 }).optional(), kB: quantity('J/K', { gt: 0 }).optional(), eps0: quantity('F/m', { gt: 0 }).optional() }).optional().meta({ description: 'only to repeat a published benchmark that states its own constants' }),
    }) },
  { kind: 'bc', type: 'contact', ...own, for: ['semiconductor'], select: ['bnd'], description: 'Ohmic contact at voltage V', settings: z.strictObject({ V: quantity('V') }) },
  { kind: 'bc', type: 'gate', ...own, for: ['semiconductor'], select: ['bnd'], description: 'Conductor on an insulator at voltage V', settings: z.strictObject({ V: quantity('V'), workFunctionShift: quantity('V').optional() }) },
  { kind: 'coupling', type: 'carriers-to-index', ...own, for: ['semiconductor', 'em-modes'], description: 'Change of index and absorption by carriers in the mode solver', settings: z.strictObject({ alternative }) },
  // lane 5: moisture
  { kind: 'physics', type: 'moisture', ...own, dims: ['2d', '2d-axisym', '3d'], description: 'Moisture diffusion; unknown w = C / C_sat, continuous across material interfaces',
    settings: z.strictObject({ w0: field('1', { bounds: { ge: 0 }, vars: 'space' }).optional().meta({ description: 'w at the start of a time study' }) }) },
  { kind: 'bc', type: 'saturation', ...own, for: ['moisture'], select: ['bnd'], description: 'Fixed w (humidity over the humidity at which C_sat holds)', settings: z.strictObject({ w: field('1', { bounds: { ge: 0 } }) }) },
  { kind: 'bc', type: 'sealed', ...own, for: ['moisture'], select: ['bnd'], description: 'No flux (the default, stated)' },
  { kind: 'bc', type: 'surface-transfer', ...own, for: ['moisture'], select: ['bnd'], description: 'Flux h C_sat (w_ext - w)', settings: z.strictObject({ h: quantity('m/s', { gt: 0 }), w_ext: field('1', { bounds: { ge: 0 } }) }) },
  { kind: 'coupling', type: 'moisture-swelling', ...own, for: ['moisture', 'elastic'], description: 'Swelling strain beta_moisture C_sat (w - w_ref) in the elastic physics (input kind stress-free-strain)', settings: z.strictObject({ w_ref: quantity('1', { ge: 0 }), time: quantity('s').optional() }) },
  { kind: 'property', type: 'D_moisture', ...own, unit: 'm^2/s', bounds: { gt: 0 }, description: 'Diffusivity of moisture' },
  { kind: 'property', type: 'C_sat', ...own, unit: 'kg/m^3', bounds: { ge: 0 }, description: 'Saturated moisture concentration at the stated humidity and temperature' },
  { kind: 'property', type: 'beta_moisture', ...own, unit: 'm^3/kg', description: 'Linear swelling strain per moisture concentration' },
];

/** Optional settings that existing types accept from now on and that no solver reads yet. */
export const PLANNED_SETTINGS = {
  magnetostatics: { model: z.enum(['axisym', 'planar']).optional().meta({ description: 'planar: currents along z, A_z per unit length (planned)' }), netCurrent: z.boolean().optional().meta({ description: 'coil turns carry their stated net current in a frequency study (planned)' }) },
  heat: { conductivityOfT: z.boolean().optional().meta({ description: 'evaluate library k at the local temperature instead of one temperature per material (planned)' }) },
  thermoOptic: { section: z.strictObject({ point: vector('m', 3), x: vector('1', 3), y: vector('1', 3) }).optional().meta({ description: 'plane of the mode cross-section inside a 3D heat model: origin and directions of its x and y axes (planned)' }) },
} as const;

type Node = { id: string; type: string; settings?: Record<string, unknown>; physics?: string[]; from?: string; to?: string };
/** One sentence per planned entry that a study would need. Empty when the study can run as far as this list is concerned. */
export function plannedUse(spec: Spec, physics: readonly string[], study: { id: string; type: string; settings?: unknown } | null): string[] {
  const out: string[] = [], s = spec as unknown as { physics?: Node[]; couplings?: Node[]; geometry?: { dim?: number; axisym?: boolean } };
  const late = (what: string): void => { out.push(`${what} is planned; no solver reads it yet`); };
  const isPlanned = (kind: string, type: string): boolean => PLANNED_REGISTRATIONS.some((r) => r.kind === kind && r.type === type);
  for (const p of s.physics ?? []) if (physics.includes(p.id)) {
    if (isPlanned('physics', p.type)) late(`physics type '${p.type}' ('${p.id}')`);
    if (p.type === 'magnetostatics') {
      if (p.settings?.model === 'planar' || (s.geometry?.dim === 2 && !s.geometry.axisym)) late(`the planar form of magnetostatics ('${p.id}')`);
      if (study?.type === 'frequency' || p.settings?.netCurrent !== undefined) late(`eddy currents of magnetostatics in a frequency study ('${p.id}')`);
    }
    if (p.type === 'heat' && p.settings?.conductivityOfT) late(`conductivityOfT ('${p.id}')`);
  }
  for (const c of s.couplings ?? []) if (physics.includes(c.to!)) {
    if (isPlanned('coupling', c.type)) late(`coupling type '${c.type}' ('${c.id}')`);
    if (c.type === 'thermo-optic' && c.settings?.section !== undefined) late(`the section of a 3D temperature ('${c.id}')`);
  }
  if ((study?.settings as { complex?: unknown } | undefined)?.complex) late(`a complex eigenvalue search (study '${study!.id}')`);
  return out;
}
