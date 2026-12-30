// SPDX-License-Identifier: GPL-3.0-or-later
// Solids driven at given frequencies (lane transducer-cells, 2026-12-27): peak amplitudes of the time factor
// exp(+i omega t) under loads and given displacements. It is the driven piezoelectric solver without a potential
// (coupled/piezo-driven.ts), with periodic sides, absorbing layers, loss factors and complex stresses.

import { because } from '../common/missing.ts';
import type { RunContext, Solution } from '@amp/spec/types';
import { bcsOf, cellProps, eigenStudy, q } from '../common/ctx.ts';
import { nCells, selectEntities } from '../common/mesh.ts';
import { solvePiezoDriven } from '../coupled/piezo-driven.ts';
import { solidPortsOf } from '../coupled/section-modes.ts';
import { dampedOf } from '../coupled/damped.ts';
import { layersOf } from '../coupled/layer.ts';
import { solvePiezoWaves } from '../coupled/piezo-modes.ts';
import type { DrivenFluid } from '../coupled/fluid.ts';
import { isotropicStiffness, type Mat } from '../coupled/tensors.ts';
import type { PiezoCellMaterial, PiezoProblem } from '../coupled/piezo.ts';
import { crystalLaw } from './crystal.ts';
import { withNotes, type ElasticProblem } from './index.ts';
import type { SolidPeriodic } from './bloch.ts';

/** Stiffness of plane stress as a 6x6 matrix whose entries xx, yy, xy are those of the section; the stress across it is 0. */
function planeStress(C: Mat, name: string): Mat {
  const D = crystalLaw('plane-stress', C, name).D, I = [0, 1, 5], out: Mat = Array.from({ length: 6 }, () => new Array<number>(6).fill(0));
  I.forEach((r, i) => I.forEach((c, j) => { out[r]![c] = D[3 * i + j]!; }));
  return out;
}

/** The solid as a piezoelectric body without potential: what its frequency and complex eigen studies share. */
function asPiezo(ctx: RunContext, p: ElasticProblem, periodic: readonly SolidPeriodic[]): Omit<PiezoProblem, 'floating' | 'study' | 'strains'> {
  const spec = ctx.spec, m = ctx.mesh, nc = nCells(m), what = ctx.study.type === 'eigen' ? 'an eigen study with an absorber' : 'a frequency study';
  if (p.model === 'axisym') throw new Error(`elastic: ${what} of an axisymmetric solid is not solved; use a 3D model`);
  if (p.thermal || p.strains) throw new Error(`elastic: thermal and moisture strains are constant in time and have no part in ${what}`);
  if (p.reactions) throw new Error(`elastic: settings.reactions is not available in ${what}; remove it`);
  if (!p.mask) throw new Error('elastic: no domains');
  const rho = cellProps(ctx, ['rho']).values.rho!, owner = new Map<number, string>();
  for (const mt of spec.materials ?? []) for (const d of selectEntities(m.entities, 'domains', mt.select)) owner.set(d, mt.id);
  const mats: PiezoCellMaterial[] = [], index = new Map<string, number>(), matOf = new Int32Array(nc);
  for (let e = 0; e < nc; e++) {
    if (!p.mask[e]) continue;
    const id = owner.get(m.cells.domain[e]!)!;
    let i = index.get(id);
    if (i === undefined) {
      const c = p.crystal ? p.crystal.of[e]! : -1, C = c >= 0 ? p.crystal!.C[c]! : isotropicStiffness(p.E[e]!, p.nu[e]!), eta = ctx.materials[id]?.loss_factor;
      if (p.model === 'plane-strain' && c >= 0) crystalLaw('plane-strain', C, id);   // refuses a section that does not stay flat
      if (!(rho[e]! > 0)) throw new Error(`elastic: material '${id}' has no density rho${because(ctx, id, 'rho')}`);
      index.set(id, (i = mats.length));
      mats.push({ rho: rho[e]!, C: p.model === 'plane-stress' ? planeStress(C, id) : C, ...(typeof eta === 'number' ? { eta } : {}) });
    }
    matOf[e] = i;
  }
  const layers = layersOf(spec, ctx.physicsId, m), damped = dampedOf(spec, ctx.physicsId, m);
  return {
    mesh: m, model: p.model === '3d' ? '3d' : 'plane-strain', solid: Uint8Array.from(p.mask), dielectric: new Uint8Array(nc), matOf, mats, solidBcs: p.bcs as never,
    ground: [], potentials: [], spec, signal: ctx.signal, who: 'elastic', ...(periodic.length ? { periodic } : {}), ...(layers ? { layers } : {}), ...(damped ? { damped } : {}),
  };
}

/** Modes of a solid with an absorbing layer or a damped density, or beside a fluid that is open or repeats: complex frequencies, with or without a wavevector. */
export async function solveElasticAbsorbed(ctx: RunContext, p: ElasticProblem, periodic: readonly SolidPeriodic[], fluid?: DrivenFluid): Promise<Solution> {
  return withNotes(await solvePiezoWaves({ ...asPiezo(ctx, p, periodic), ...(fluid ? { fluid, tags: { u: ctx.physicsId, V: ctx.physicsId } } : {}), floating: [], study: { kind: 'eigen', ...eigenStudy(ctx) } }) as Solution, p.notes ?? []);
}

/** settings.stress of the solid: all components unless it says otherwise */
const keptStress = (ctx: RunContext): boolean | string[] => (ctx.spec.physics?.find((x) => x.id === ctx.physicsId)?.settings as { stress?: boolean | string[] } | undefined)?.stress ?? true;

export async function solveElasticDriven(ctx: RunContext, p: ElasticProblem, periodic: readonly SolidPeriodic[], fluid?: DrivenFluid): Promise<Solution> {
  const freqs = ((ctx.study.settings as { values?: unknown[] } | undefined)?.values ?? []).map((v, i) => q(ctx.spec, v, `${ctx.study.id}.values[${i}]`));
  const sol = await solvePiezoDriven({
    ...asPiezo(ctx, p, periodic), ports: solidPortsOf(ctx.spec, ctx.physicsId), terminals: [], freqs, stress: keptStress(ctx), progress: (...a) => ctx.progress?.(...a), ...(p.tension ? { tension: p.tension } : {}), ...(fluid ? { fluid, tags: { u: ctx.physicsId, V: ctx.physicsId } } : {}),
  });
  return withNotes(sol as Solution, p.notes ?? []);
}

/** Reasons why a frequency study of a solid cannot run. */
export function drivenReasons(spec: RunContext['spec'], physicsId: string, study: RunContext['study'], fluidId?: string): string[] {
  const out: string[] = [], values = (study.settings as { values?: unknown[] } | undefined)?.values;
  if (!values?.length) out.push(`study '${study.id}': the response of a solid needs frequencies (settings.values)`);
  else if (values.some((v, i) => !(q(spec, v, `${study.id}.values[${i}]`) > 0))) out.push(`study '${study.id}': the response of a solid needs frequencies above zero; use a stationary study for the static response`);
  const force = bcsOf(spec, physicsId).some((b) => ['boundary-load', 'pressure', 'displacement'].includes(b.type) || (b.type === 'port' && (b.settings as { mode?: unknown } | undefined)?.mode !== undefined)) || (fluidId !== undefined && bcsOf(spec, fluidId).some((b) => ['plane-wave', 'pressure'].includes(b.type)));
  if (!force) out.push(`'${physicsId}': nothing drives the solid in the frequency study '${study.id}'; give a load, a displacement or a port with a wave that comes in (mode)${fluidId !== undefined ? ', or a plane wave in the fluid' : ''}`);
  return out;
}
